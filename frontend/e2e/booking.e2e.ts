import { expect, test } from '@playwright/test'
import { fixedNow } from './fixed-time.ts'

test.use({ timezoneId: 'America/Los_Angeles' })
test.describe.configure({ retries: 0 })

test('гость бронирует встречу, владелец видит её после обновления списка', async ({ page, context }) => {
  await page.clock.setFixedTime(fixedNow)

  await page.goto('/')
  await page.getByRole('link', { name: 'Записаться на звонок' }).click()
  await expect(page).toHaveURL('/booking')
  await expect(page.getByText('Пока нет доступных типов встреч')).toBeVisible()

  const ownerPage = await context.newPage()
  await ownerPage.goto('/')
  await ownerPage.getByRole('link', { name: 'Управление календарём' }).click()
  await expect(ownerPage).toHaveURL('/owner')

  const upcoming = ownerPage.getByRole('region', { name: 'Предстоящие встречи' })
  const emptyList = upcoming.getByText('Предстоящих встреч нет')
  await expect(emptyList).toBeVisible()

  const name = ownerPage.getByLabel('Название')
  const duration = ownerPage.getByLabel('Длительность, минуты')
  const description = ownerPage.getByLabel('Описание')
  const createMeetingType = ownerPage.getByRole('button', { name: 'Создать тип встречи' })
  const longDescription = 'я'.repeat(501)
  await name.fill('   ')
  await duration.fill('31')
  await description.fill(longDescription)
  await createMeetingType.click()
  await expect(name).toHaveAccessibleDescription('Введите название длиной от 1 до 100 символов.')
  await expect(duration).toHaveAccessibleDescription('Введите целое число от 5 до 120, кратное 5.')
  await expect(description).toHaveAccessibleDescription(/Введите описание длиной до 500 символов/)
  await expect(name).toHaveValue('   ')
  await expect(duration).toHaveValue('31')
  await expect(description).toHaveValue(longDescription)

  await name.fill('Консультация')
  await duration.fill('30')
  await description.fill('Вводный звонок')
  await createMeetingType.click()

  await expect(ownerPage.getByRole('status').filter({ hasText: 'Тип встречи создан' })).toBeVisible()
  await expect(name).toHaveValue('')
  await expect(duration).toHaveValue('')
  await expect(description).toHaveValue('')

  await page.reload()
  const card = page.getByRole('article').filter({ has: page.getByRole('heading', { name: 'Консультация' }) })
  await expect(card).toBeVisible()
  await expect(card.getByText('Длительность: 30 мин.')).toBeVisible()
  await expect(card.getByText('Вводный звонок')).toBeVisible()
  await card.getByRole('button', { name: 'Выбрать' }).click()
  await expect(page).toHaveURL('/booking')

  const dates = page.getByRole('group', { name: 'Дата' })
  await expect(dates.getByRole('radio')).toHaveCount(14)
  await expect(dates.getByRole('radio').first()).toHaveAccessibleName('22 декабря 2026 г.')
  await expect(dates.getByRole('radio').last()).toHaveAccessibleName('4 января 2027 г.')
  await expect(dates.getByText('Нерабочий день')).toHaveCount(4)
  await expect(page.getByText('Время московское')).toBeVisible()
  await dates.getByRole('radio', { name: '22 декабря 2026 г.' }).check()
  const slot = page.getByRole('radio', { name: '10:00–10:30' })
  await slot.check()
  await expect(slot).toBeChecked()

  await page.getByRole('button', { name: 'Перейти к подтверждению' }).click()
  await expect(page).toHaveURL('/booking')
  await expect(page.getByRole('heading', { name: 'Подтверждение бронирования' })).toBeVisible()
  await expect(page.getByText('Консультация', { exact: true })).toBeVisible()
  await expect(page.getByText('22 декабря 2026 г.', { exact: true })).toBeVisible()
  await expect(page.getByText('10:00–10:30', { exact: true })).toBeVisible()

  const request = page.waitForRequest((request) => new URL(request.url()).pathname === '/api/meetings' && request.method() === 'POST')
  await page.getByRole('button', { name: 'Подтвердить бронирование' }).click()
  const uuidV4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/
  expect((await request).postDataJSON()).toEqual({
    meetingTypeId: expect.stringMatching(uuidV4),
    startAt: '2026-12-22T07:00:00Z',
    attemptId: expect.stringMatching(uuidV4),
  })
  await expect(page.getByRole('heading', { name: 'Встреча забронирована' })).toBeVisible()
  await expect(page).toHaveURL('/booking')
  await expect(page.getByText('Консультация', { exact: true })).toBeVisible()
  await expect(page.getByText('22 декабря 2026 г.', { exact: true })).toBeVisible()
  await expect(page.getByText('10:00–10:30', { exact: true })).toBeVisible()
  await expect(page.getByText('Время московское')).toBeVisible()

  await expect(emptyList).toBeVisible()
  await upcoming.getByRole('button', { name: 'Обновить' }).click()
  await expect(upcoming.getByText('Время московское')).toBeVisible()
  await expect(upcoming.getByRole('listitem')).toHaveCount(1)
  const meeting = upcoming.getByRole('listitem')
  await expect(meeting.getByText('Консультация', { exact: true })).toBeVisible()
  await expect(meeting.getByText('22 декабря 2026 г.', { exact: true })).toBeVisible()
  await expect(meeting.getByText('10:00–10:30', { exact: true })).toBeVisible()

  await page.getByRole('button', { name: 'К каталогу' }).click()
  await expect(card).toBeVisible()
  await card.getByRole('button', { name: 'Выбрать' }).click()
  await dates.getByRole('radio', { name: '22 декабря 2026 г.' }).check()
  await expect(slot).toHaveCount(0)
  await page.reload()
  await expect(card).toBeVisible()
  await expect(dates).not.toBeVisible()
})

test('гость оставляет заметку, владелец видит её обрезанной и многострочной, а гость не видит после брони', async ({ page, context }) => {
  await page.clock.setFixedTime(fixedNow)
  await page.goto('/booking')

  const ownerPage = await context.newPage()
  await ownerPage.goto('/owner')
  await ownerPage.getByLabel('Название').fill('Созвон с заметкой')
  await ownerPage.getByLabel('Длительность, минуты').fill('30')
  await ownerPage.getByRole('button', { name: 'Создать тип встречи' }).click()
  await expect(ownerPage.getByRole('status').filter({ hasText: 'Тип встречи создан' })).toBeVisible()

  await page.reload()
  const card = page.getByRole('article').filter({ has: page.getByRole('heading', { name: 'Созвон с заметкой' }) })
  await card.getByRole('button', { name: 'Выбрать' }).click()
  await page.getByRole('radio', { name: '22 декабря 2026 г.' }).check()
  await page.getByRole('radio', { name: '11:00–11:30' }).check()
  await page.getByRole('button', { name: 'Перейти к подтверждению' }).click()

  const noteField = page.getByLabel('Заметка к встрече')
  await expect(noteField).toBeVisible()
  const note = '  Тема разговора\nВопросы по плану  '
  await noteField.fill(note)
  const request = page.waitForRequest((request) => new URL(request.url()).pathname === '/api/meetings' && request.method() === 'POST')
  await page.getByRole('button', { name: 'Подтвердить бронирование' }).click()
  expect((await request).postDataJSON()).toMatchObject({ note })
  await expect(page.getByRole('heading', { name: 'Встреча забронирована' })).toBeVisible()
  await expect(page.getByText('Тема разговора', { exact: false })).toHaveCount(0)

  const upcoming = ownerPage.getByRole('region', { name: 'Предстоящие встречи' })
  await upcoming.getByRole('button', { name: 'Обновить' }).click()
  const meeting = upcoming.getByRole('listitem').filter({ hasText: '11:00–11:30' })
  await expect(meeting.getByText('Созвон с заметкой', { exact: true })).toBeVisible()
  const savedNote = meeting.getByText('Тема разговора', { exact: false })
  await expect(savedNote).toBeVisible()
  expect(await savedNote.textContent()).toBe('Тема разговора\nВопросы по плану')
})
