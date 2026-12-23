import { Alert, Anchor, Button, Container, Stack, Text, Textarea, TextInput, Title } from '@mantine/core'
import { useRef, useState, type SubmitEvent } from 'react'
import { createMeetingType } from './api/generated'
import UpcomingMeetings from './UpcomingMeetings.tsx'

type Submission =
  | { status: 'pending' | 'created' | 'failed' }
  | { status: 'invalid'; fieldErrors: ReadonlyMap<string, string> }

export default function OwnerPage() {
  const [submission, setSubmission] = useState<Submission>()
  const submitting = useRef(false)
  const pending = submission?.status === 'pending'
  const fieldErrors = submission?.status === 'invalid' ? submission.fieldErrors : undefined

  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    if (submitting.current) return

    const form = event.currentTarget
    const values = new FormData(form)
    const description = String(values.get('description') ?? '')
    submitting.current = true
    setSubmission({ status: 'pending' })

    try {
      const { data, error, response } = await createMeetingType({
        body: {
          name: String(values.get('name') ?? ''),
          durationMinutes: Number(values.get('durationMinutes')),
          ...(description ? { description } : {}),
        },
      })

      if (response?.status === 201 && data) {
        form.reset()
        setSubmission({ status: 'created' })
      } else if (
        (error?.code === 'INVALID_REQUEST' || error?.code === 'MEETING_TYPE_NAME_TAKEN')
        && error.fieldErrors?.length
      ) {
        setSubmission({
          status: 'invalid',
          fieldErrors: new Map(error.fieldErrors.map(({ field, message }) => [field, message])),
        })
      } else {
        setSubmission({ status: 'failed' })
      }
    } catch {
      setSubmission({ status: 'failed' })
    } finally {
      submitting.current = false
    }
  }

  return (
    <Container component="main" size="xs" py="xl">
      <Stack>
        <Title>Управление календарём</Title>
        <Text>Открытый учебный режим: любой посетитель может создавать типы встреч и просматривать предстоящие встречи.</Text>
        <Anchor href="/">На главную</Anchor>
        <form onSubmit={submit} noValidate aria-busy={pending}>
          <Stack>
            <Title order={2}>Создание типа встречи</Title>
            <TextInput
              name="name"
              label="Название"
              required
              disabled={pending}
              error={fieldErrors?.get('name')}
            />
            <TextInput
              name="durationMinutes"
              label="Длительность, минуты"
              type="number"
              min={5}
              max={120}
              step={5}
              required
              disabled={pending}
              error={fieldErrors?.get('durationMinutes')}
            />
            <Textarea
              name="description"
              label="Описание"
              description="Необязательно"
              disabled={pending}
              error={fieldErrors?.get('description')}
            />
            {submission?.status === 'failed' && (
              <Alert color="red" role="alert">
                Не удалось создать тип встречи. Повторите отправку.
              </Alert>
            )}
            {submission?.status === 'created' && <Text role="status">Тип встречи создан</Text>}
            <Button type="submit" loading={pending}>Создать тип встречи</Button>
          </Stack>
        </form>
        <UpcomingMeetings />
      </Stack>
    </Container>
  )
}
