import { Alert, Anchor, Button, Card, Container, Stack, Text, Title } from '@mantine/core'
import { useCallback, useState } from 'react'
import { listMeetingTypes, type MeetingType } from './api/generated'
import MeetingTypeCalendar, { type CatalogReturnReason } from './MeetingTypeCalendar.tsx'
import { useLoadedData } from './useLoadedData.ts'

export default function BookingPage() {
  const { state: catalog, reload: reloadCatalog } = useLoadedData(listMeetingTypes)
  const [meetingType, setMeetingType] = useState<MeetingType>()
  const [meetingTypeMissing, setMeetingTypeMissing] = useState(false)

  const returnToCatalog = useCallback((reason: CatalogReturnReason) => {
    const missing = reason === 'meeting-type-unavailable'
    setMeetingType(undefined)
    setMeetingTypeMissing(missing)
    if (missing) reloadCatalog()
  }, [reloadCatalog])

  if (meetingType) {
    return (
      <Container component="main" size="xs" py="xl">
        <Stack>
          <Anchor href="/">На главную</Anchor>
          <MeetingTypeCalendar meetingType={meetingType} onReturnToCatalog={returnToCatalog} />
        </Stack>
      </Container>
    )
  }

  return (
    <Container component="main" size="xs" py="xl">
      <Stack>
        <Title>Каталог типов встреч</Title>
        <Anchor href="/">На главную</Anchor>
        {meetingTypeMissing && <Alert role="alert">Этот тип встречи больше недоступен</Alert>}
        {catalog.status === 'loading' && <Text role="status">Загружаем каталог типов встреч…</Text>}
        {catalog.status === 'failed' && (
          <Stack gap="xs" align="start">
            <Alert color="red" role="alert">Не удалось загрузить каталог типов встреч</Alert>
            <Button onClick={reloadCatalog}>Повторить</Button>
          </Stack>
        )}
        {catalog.status === 'loaded' && catalog.data.length === 0 && (
          <Text role="status">Пока нет доступных типов встреч</Text>
        )}
        {catalog.status === 'loaded' && catalog.data.map((meetingType) => (
          <Card key={meetingType.id} component="article" withBorder style={{ overflowWrap: 'anywhere' }}>
            <Stack gap="xs">
              <Title order={2}>{meetingType.name}</Title>
              <Text>Длительность: {meetingType.durationMinutes} мин.</Text>
              {meetingType.description && (
                <Text style={{ whiteSpace: 'pre-wrap' }}>{meetingType.description}</Text>
              )}
              <Button onClick={() => {
                setMeetingTypeMissing(false)
                setMeetingType(meetingType)
              }}>
                Выбрать
              </Button>
            </Stack>
          </Card>
        ))}
      </Stack>
    </Container>
  )
}
