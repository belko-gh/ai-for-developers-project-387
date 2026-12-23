import { Alert, Button, Group, List, Stack, Text, Title } from '@mantine/core'
import { listUpcomingMeetings } from './api/generated'
import { formatMoscowDate, formatMoscowInterval } from './moscow-time.ts'
import { useLoadedData } from './useLoadedData.ts'

export default function UpcomingMeetings() {
  const { state: list, reload } = useLoadedData(listUpcomingMeetings)

  return (
    <Stack component="section" aria-labelledby="upcoming-meetings-heading">
      <Group justify="space-between">
        <Title order={2} id="upcoming-meetings-heading">Предстоящие встречи</Title>
        <Button type="button" loading={list.status === 'loading'} onClick={reload}>
          Обновить
        </Button>
      </Group>
      <Text>Время московское</Text>
      {list.status === 'loading' && <Text role="status">Загружаем список встреч…</Text>}
      {list.status === 'failed' && <Alert color="red" role="alert">Не удалось загрузить список встреч</Alert>}
      {list.status === 'loaded' && (
        list.data.length === 0 ? <Text role="status">Предстоящих встреч нет</Text> : (
          <List spacing="xs">
            {list.data.map(({ meetingTypeName, startAt, endAt, note }) => (
              <List.Item key={startAt} style={{ overflowWrap: 'anywhere' }}>
                <Text fw={600}>{meetingTypeName}</Text>
                <Text>{formatMoscowDate(startAt)}</Text>
                <Text>{formatMoscowInterval(startAt, endAt)}</Text>
                {note && (
                  <Text style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{note}</Text>
                )}
              </List.Item>
            ))}
          </List>
        )
      )}
    </Stack>
  )
}
