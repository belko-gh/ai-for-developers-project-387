import type { BookingStart } from './booking-instant.ts'

export const calendarTimeZone = 'Europe/Moscow'

const minute = 60_000
const day = 24 * 60 * minute
const slotStep = 5 * minute
export const bookingWindowDays = 14

export type Interval = { startAt: number; endAt: number }

const localDate = new Intl.DateTimeFormat('sv-SE', {
  timeZone: calendarTimeZone,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
})
const localOffset = new Intl.DateTimeFormat('en', {
  timeZone: calendarTimeZone,
  timeZoneName: 'longOffset',
})

type BookingDay = {
  date: string
  workingHours?: Interval
}

function moscowWorkTime(date: string, time: string) {
  const local = `${date}T${time}:00`
  const offset = localOffset.formatToParts(Date.parse(`${local}Z`))
    .find(({ type }) => type === 'timeZoneName')!.value
  return Date.parse(`${local}${offset.slice(3)}`)
}

function bookingWindow(now: number): BookingDay[] {
  const firstDate = Date.parse(`${localDate.format(now)}T00:00:00Z`)

  return Array.from({ length: bookingWindowDays }, (_, index) => {
    // Use UTC for arithmetic on calendar dates, independently of local offsets.
    const calendarDate = new Date(firstDate + index * day)
    const date = calendarDate.toISOString().slice(0, 10)
    const weekday = calendarDate.getUTCDay()
    if (weekday === 0 || weekday === 6) return { date }

    return {
      date,
      workingHours: {
        startAt: moscowWorkTime(date, '09:00'),
        endAt: moscowWorkTime(date, '18:00'),
      },
    }
  })
}

function getSlotEnd({ workingHours }: BookingDay, startAt: number, durationMinutes: number, now: number) {
  if (!workingHours || startAt <= now || startAt < workingHours.startAt) return undefined

  const endAt = startAt + durationMinutes * minute
  if ((startAt - workingHours.startAt) % slotStep !== 0 || endAt > workingHours.endAt) return undefined

  return endAt
}

export function getBookingInterval(startAt: BookingStart, durationMinutes: number, now: number): Interval | undefined {
  if (typeof startAt !== 'number') return undefined // A leap second is never a five-minute grid start.

  const date = localDate.format(startAt)
  const bookingDay = bookingWindow(now).find((day) => day.date === date)
  const endAt = bookingDay && getSlotEnd(bookingDay, startAt, durationMinutes, now)
  return endAt === undefined ? undefined : { startAt, endAt }
}

export function getAvailableDays(durationMinutes: number, now: number, isOccupied: (interval: Interval) => boolean) {
  return bookingWindow(now).map((bookingDay) => {
    const { date, workingHours } = bookingDay
    const slots = []
    if (workingHours) {
      for (let startAt = workingHours.startAt; startAt < workingHours.endAt; startAt += slotStep) {
        const endAt = getSlotEnd(bookingDay, startAt, durationMinutes, now)
        if (endAt !== undefined && !isOccupied({ startAt, endAt })) {
          slots.push({ startAt: formatUtcInstant(startAt), endAt: formatUtcInstant(endAt) })
        }
      }
    }
    return { date, isWorkingDay: workingHours !== undefined, slots }
  })
}

export function formatUtcInstant(instant: number) {
  return new Date(instant).toISOString().replace(/\.\d{3}Z$/, 'Z')
}
