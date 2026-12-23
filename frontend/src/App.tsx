import { Anchor, Button, Container, Stack, Text, Title } from '@mantine/core'
import BookingPage from './BookingPage.tsx'
import OwnerPage from './OwnerPage.tsx'

export default function App({ pathname }: { pathname: string }) {
  if (pathname === '/owner') {
    return <OwnerPage />
  }

  if (pathname === '/booking') {
    return <BookingPage />
  }

  return (
    <Container
      component="main"
      size="xs"
      py="xl"
      mih="100dvh"
      display="grid"
      style={{ placeItems: 'center' }}
    >
      <Stack align="center" ta="center">
        <Title>Запись на звонок</Title>
        <Text>Сервис для записи на звонок с владельцем календаря</Text>
        <Button component="a" href="/booking">Записаться на звонок</Button>
        <Anchor href="/owner">Управление календарём</Anchor>
      </Stack>
    </Container>
  )
}
