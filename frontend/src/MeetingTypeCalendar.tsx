import { Alert, Button, Fieldset, Radio, ScrollArea, SimpleGrid, Stack, Text, Textarea, Title } from '@mantine/core'
import { useCallback, useEffect, useRef, useState } from 'react'
import {
  createMeeting,
  type BookingConfirmation,
  type ErrorCode,
  type MeetingType,
  type Slot,
} from './api/generated'
import { formatCalendarDate, formatMoscowDate, formatMoscowInterval } from './moscow-time.ts'
import { useAvailability } from './useAvailability.ts'

export type CatalogReturnReason = 'back' | 'meeting-type-unavailable'

type Booking =
  | { status: 'ready' | 'pending' | 'unknown' | 'retrying'; slot: Slot; attemptId: string }
  | { status: 'confirmed'; confirmation: BookingConfirmation }

function getSelectionErrorMessage(code: ErrorCode | undefined) {
  switch (code) {
    case 'SLOT_TAKEN':
      return 'Выбранный слот уже занят'
    case 'SLOT_UNAVAILABLE':
      return 'Выбранное время больше недоступно'
    case 'INVALID_REQUEST':
    case 'UNSUPPORTED_MEDIA_TYPE':
    case 'ATTEMPT_MISMATCH':
      return 'Не удалось отправить выбранное время'
    default:
      return undefined
  }
}

export default function MeetingTypeCalendar({ meetingType, onReturnToCatalog }: {
  meetingType: MeetingType
  onReturnToCatalog: (reason: CatalogReturnReason) => void
}) {
  const [booking, setBooking] = useState<Booking>()
  const [selectionError, setSelectionError] = useState<string>()
  const [note, setNote] = useState('')
  const [noteError, setNoteError] = useState<string>()
  const bookingRequest = useRef<AbortController | null>(null)
  const onMeetingTypeUnavailable = useCallback(() => {
    onReturnToCatalog('meeting-type-unavailable')
  }, [onReturnToCatalog])
  const { status, days, selectedDay, selectedSlot, selection, setSelection, refresh } = useAvailability({
    meetingTypeId: meetingType.id,
    enabled: booking === undefined,
    onMeetingTypeUnavailable,
  })

  useEffect(() => () => bookingRequest.current?.abort(), [])

  async function confirmBooking() {
    if (bookingRequest.current || !booking || (booking.status !== 'ready' && booking.status !== 'unknown')) return
    if (booking.status === 'ready' && [...note].length > 500) {
      setNoteError('Введите заметку длиной до 500 символов.')
      return
    }

    const controller = new AbortController()
    const { signal } = controller
    bookingRequest.current = controller
    setNoteError(undefined)
    setBooking({ ...booking, status: booking.status === 'ready' ? 'pending' : 'retrying' })
    try {
      const { data, error, response } = await createMeeting({
        body: {
          meetingTypeId: meetingType.id,
          startAt: booking.slot.startAt,
          attemptId: booking.attemptId,
          ...(note ? { note } : {}),
        },
        signal,
      })
      if (signal.aborted) return
      if (response?.status === 201 && data) {
        setBooking({ status: 'confirmed', confirmation: data })
        return
      }
      if (error?.code === 'MEETING_TYPE_NOT_FOUND') {
        onMeetingTypeUnavailable()
        return
      }
      const message = getSelectionErrorMessage(error?.code)
      if (message) {
        setSelectionError(message)
        setSelection(({ date }) => ({ date }))
        setNote('')
        setNoteError(undefined)
        setBooking(undefined)
        refresh()
        return
      }
    } catch {
      // Without a response, the result of the same attempt is still unknown.
    } finally {
      bookingRequest.current = null
    }
    if (!signal.aborted) setBooking({ ...booking, status: 'unknown' })
  }

  if (booking) {
    const confirmed = booking.status === 'confirmed'
    const { startAt, endAt } = confirmed ? booking.confirmation : booking.slot
    const pending = booking.status === 'pending' || booking.status === 'retrying'
    const retry = booking.status === 'unknown' || booking.status === 'retrying'

    return (
      <>
        <Title>{confirmed ? 'Встреча забронирована' : 'Подтверждение бронирования'}</Title>
        <Text fw={600}>{confirmed ? booking.confirmation.meetingTypeName : meetingType.name}</Text>
        <Text>{formatMoscowDate(startAt)}</Text>
        <Text>{formatMoscowInterval(startAt, endAt)}</Text>
        <Text>Время московское</Text>
        {!confirmed && (
          <>
            {retry && <Alert color="red" role="alert">Не удалось проверить, создана ли встреча</Alert>}
            <Textarea
              name="note"
              label="Заметка к встрече"
              description="Необязательно, до 500 символов"
              disabled={booking.status !== 'ready'}
              value={note}
              error={noteError}
              onChange={(event) => {
                setNote(event.currentTarget.value)
                setNoteError(undefined)
              }}
            />
            <Button loading={pending} onClick={confirmBooking}>
              {retry ? 'Повторить подтверждение' : 'Подтвердить бронирование'}
            </Button>
            {!retry && (
              <Button variant="default" disabled={pending} onClick={() => {
                setNote('')
                setNoteError(undefined)
                setBooking(undefined)
                refresh()
              }}>
                К выбору времени
              </Button>
            )}
          </>
        )}
        <Button variant="default" onClick={() => onReturnToCatalog('back')}>К каталогу</Button>
      </>
    )
  }

  return (
    <>
      <Title>{meetingType.name}</Title>
      <Button variant="default" onClick={() => onReturnToCatalog('back')}>К каталогу</Button>
      <Text>Время московское</Text>
      {selectionError && <Alert color="red" role="alert">{selectionError}</Alert>}
      {status === 'loading' && <Text role="status">Загружаем свободные слоты…</Text>}
      {status === 'failed' && (
        <Stack gap="xs" align="start">
          <Alert color="red" role="alert">Не удалось загрузить свободные слоты</Alert>
          <Button onClick={refresh}>Повторить</Button>
        </Stack>
      )}
      {days && (
        <>
          {days.every(({ slots }) => slots.length === 0) && (
            <Text role="status">На ближайшие {days.length} дней свободных слотов нет</Text>
          )}
          <Fieldset legend="Дата">
            <SimpleGrid cols={2}>
              {days.map(({ date, isWorkingDay, slots }) => (
                <Radio
                  key={date}
                  name="date"
                  label={formatCalendarDate(date)}
                  description={!isWorkingDay ? 'Нерабочий день' : slots.length === 0 ? 'Нет свободных слотов' : undefined}
                  checked={date === selection.date}
                  onChange={() => setSelection({ date })}
                />
              ))}
            </SimpleGrid>
          </Fieldset>
        </>
      )}
      {selectedDay && selectedDay.slots.length > 0 && (
        <Fieldset legend="Свободные слоты">
          <ScrollArea.Autosize mah={280} type="auto">
            <SimpleGrid cols={2} p={4}>
              {selectedDay.slots.map(({ startAt, endAt }) => (
                <Radio
                  key={startAt}
                  name="slot"
                  label={formatMoscowInterval(startAt, endAt)}
                  checked={startAt === selection.startAt}
                  onChange={() => setSelection({ date: selectedDay.date, startAt })}
                />
              ))}
            </SimpleGrid>
          </ScrollArea.Autosize>
        </Fieldset>
      )}
      {selectedSlot && (
        <Button onClick={() => {
          setSelectionError(undefined)
          setBooking({ status: 'ready', slot: selectedSlot, attemptId: crypto.randomUUID() })
        }}>
          Перейти к подтверждению
        </Button>
      )}
    </>
  )
}
