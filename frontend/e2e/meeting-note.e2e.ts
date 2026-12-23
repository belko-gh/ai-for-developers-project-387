/// <reference lib="es2024.promise" />

import { expect, test, type Page } from '@playwright/test'
import type { BookingConfirmation, UpcomingMeeting } from '../src/api/generated/types.gen.ts'
import { availability, meetingType } from './calendar-fixtures.ts'
import { fixedNow } from './fixed-time.ts'

const catalogUrl = '**/api/meeting-types'
const availabilityUrl = `**/api/meeting-types/${meetingType.id}/availability`
const meetingsUrl = '**/api/meetings'
const upcomingUrl = '**/api/meetings/upcoming'
const selectedSlot = { startAt: '2026-12-22T07:00:00Z', endAt: '2026-12-22T07:30:00Z' }
const selectedDateLabel = '22 декабря 2026 г.'
const selectedSlotLabel = '10:00–10:30'
const noteLabel = 'Заметка к встрече'
const retryButtonLabel = 'Повторить подтверждение'
const unknownResultMessage = 'Не удалось проверить, создана ли встреча'
const initialAvailability = availability('2026-12-22', { '2026-12-22': [selectedSlot] })

test.beforeEach(({ page }) => page.clock.setFixedTime(fixedNow))

async function openConfirmation(page: Page) {
  await page.goto('/booking')
  await page.getByRole('article').filter({ has: page.getByRole('heading', { name: meetingType.name }) })
    .getByRole('button', { name: 'Выбрать' }).click()
  await page.getByRole('radio', { name: selectedDateLabel }).check()
  await page.getByRole('radio', { name: selectedSlotLabel }).check()
  await page.getByRole('button', { name: 'Перейти к подтверждению' }).click()
}

async function mockBookingRoutes(page: Page, onMeetingRequest?: (body: unknown) => void) {
  await page.route(catalogUrl, (route) => route.fulfill({ json: [meetingType] }))
  await page.route(availabilityUrl, (route) => route.fulfill({ json: initialAvailability }))
  const confirmedBooking: BookingConfirmation = {
    meetingTypeId: meetingType.id,
    meetingTypeName: meetingType.name,
    ...selectedSlot,
  }
  await page.route(meetingsUrl, (route) => {
    onMeetingRequest?.(route.request().postDataJSON())
    return route.fulfill({ status: 201, json: confirmedBooking })
  })
}

test('гость видит необязательное многострочное поле заметки с подсказкой и отправляет его, но не видит после успеха', async ({ page }) => {
  let requestBody: unknown
  await mockBookingRoutes(page, (body) => {
    requestBody = body
  })
  await openConfirmation(page)

  const note = page.getByLabel(noteLabel)
  await expect(note).toBeVisible()
  await expect(page.getByText(/до 500 символов/i)).toBeVisible()
  await expect(note).toHaveJSProperty('tagName', 'TEXTAREA')

  const enteredNote = '  Тема разговора\nВопросы  '
  await note.fill(enteredNote)
  await page.getByRole('button', { name: 'Подтвердить бронирование' }).click()

  await expect(page.getByRole('heading', { name: 'Встреча забронирована' })).toBeVisible()
  expect(requestBody).toMatchObject({
    meetingTypeId: meetingType.id,
    startAt: selectedSlot.startAt,
    attemptId: expect.any(String),
    note: enteredNote,
  })
  await expect(page.getByText('Тема разговора', { exact: false })).toHaveCount(0)
  await expect(page.getByLabel(noteLabel)).toHaveCount(0)
})

test('заметка длиннее 500 символов не отправляется из формы', async ({ page }) => {
  let requests = 0
  await mockBookingRoutes(page, () => {
    requests++
  })
  await openConfirmation(page)

  await page.getByLabel(noteLabel).fill('я'.repeat(501))
  await page.getByRole('button', { name: 'Подтвердить бронирование' }).click()

  await expect(page.getByText('Введите заметку длиной до 500 символов.')).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Подтверждение бронирования' })).toBeVisible()
  expect(requests).toBe(0)
})

test('форма отклоняет заметку из 501 эмодзи и отправляет заметку из 500 эмодзи целиком', async ({ page }) => {
  const requests: unknown[] = []
  await mockBookingRoutes(page, (body) => {
    requests.push(body)
  })
  await openConfirmation(page)

  const note = page.getByLabel(noteLabel)
  const confirm = page.getByRole('button', { name: 'Подтвердить бронирование' })
  await note.fill('🙂'.repeat(501))
  await confirm.click()

  await expect(page.getByText('Введите заметку длиной до 500 символов.')).toBeVisible()
  expect(requests).toHaveLength(0)

  const validNote = '🙂'.repeat(500)
  await note.fill(validNote)
  await confirm.click()

  await expect(page.getByRole('heading', { name: 'Встреча забронирована' })).toBeVisible()
  expect(requests).toEqual([expect.objectContaining({ note: validNote })])
})

for (const failure of ['потери ответа', 'ошибки 500']) {
  test(`во время отправки и повтора после ${failure} поле заметки недоступно, а заметка отправляется без изменений`, async ({ page }) => {
    await page.route(catalogUrl, (route) => route.fulfill({ json: [meetingType] }))
    await page.route(availabilityUrl, (route) => route.fulfill({ json: initialAvailability }))
    const confirmedBooking: BookingConfirmation = {
      meetingTypeId: meetingType.id,
      meetingTypeName: meetingType.name,
      ...selectedSlot,
    }
    const allowRetryResponse = Promise.withResolvers<void>()
    await page.route(meetingsUrl, async (route) => {
      await allowRetryResponse.promise
      await route.fulfill({ status: 201, json: confirmedBooking })
    })
    const allowFirstResponse = Promise.withResolvers<void>()
    await page.route(meetingsUrl, async (route) => {
      await allowFirstResponse.promise
      return failure === 'потери ответа'
        ? route.abort('connectionreset')
        : route.fulfill({ status: 500, json: { code: 'INTERNAL_ERROR', message: 'Сообщение API' } })
    }, { times: 1 })

    await openConfirmation(page)
    const note = page.getByLabel(noteLabel)
    await note.fill('  Первый вопрос\nВторой  ')
    const firstRequest = page.waitForRequest(meetingsUrl)
    let firstBody: unknown
    try {
      await page.getByRole('button', { name: 'Подтвердить бронирование' }).click()
      firstBody = (await firstRequest).postDataJSON()
      expect(firstBody).toMatchObject({ note: '  Первый вопрос\nВторой  ' })
      await expect(note).toBeDisabled()
    } finally {
      allowFirstResponse.resolve()
    }

    await expect(page.getByRole('alert')).toHaveText(unknownResultMessage)
    await expect(note).toBeDisabled()
    await expect(note).toHaveValue('  Первый вопрос\nВторой  ')

    const retry = page.getByRole('button', { name: retryButtonLabel })
    const retryRequest = page.waitForRequest(meetingsUrl)
    try {
      await retry.click()
      expect((await retryRequest).postDataJSON()).toEqual(firstBody)
      await expect(note).toBeDisabled()
    } finally {
      allowRetryResponse.resolve()
    }

    await expect(page.getByRole('heading', { name: 'Встреча забронирована' })).toBeVisible()
    await expect(page.getByText('Первый вопрос', { exact: false })).toHaveCount(0)
  })
}

for (const { after, leave } of [
  {
    after: 'возврата к выбору времени',
    leave: async (page: Page) => {
      await page.getByRole('button', { name: 'К выбору времени' }).click()
      await page.getByRole('radio', { name: selectedDateLabel }).check()
      await page.getByRole('radio', { name: selectedSlotLabel }).check()
      await page.getByRole('button', { name: 'Перейти к подтверждению' }).click()
    },
  },
  {
    after: 'возврата к каталогу',
    leave: async (page: Page) => {
      await page.getByRole('button', { name: 'К каталогу' }).click()
      await page.getByRole('button', { name: 'Выбрать' }).click()
      await page.getByRole('radio', { name: selectedDateLabel }).check()
      await page.getByRole('radio', { name: selectedSlotLabel }).check()
      await page.getByRole('button', { name: 'Перейти к подтверждению' }).click()
    },
  },
  {
    after: 'перезагрузки страницы',
    leave: async (page: Page) => {
      await page.reload()
      await page.getByRole('button', { name: 'Выбрать' }).click()
      await page.getByRole('radio', { name: selectedDateLabel }).check()
      await page.getByRole('radio', { name: selectedSlotLabel }).check()
      await page.getByRole('button', { name: 'Перейти к подтверждению' }).click()
    },
  },
]) {
  test(`после ${after} незавершённая заметка сбрасывается`, async ({ page }) => {
    await mockBookingRoutes(page)
    await openConfirmation(page)
    await page.getByLabel(noteLabel).fill('Незавершённая заметка')
    await leave(page)
    await expect(page.getByLabel(noteLabel)).toHaveValue('')
  })
}

test('владелец видит многострочные заметки как текст, без исполнения HTML и без пустого поля у встреч без заметки', async ({ page }) => {
  const meetings: UpcomingMeeting[] = [
    {
      meetingTypeName: 'Консультация',
      startAt: '2026-12-22T07:00:00Z',
      endAt: '2026-12-22T07:30:00Z',
      note: 'Обычная заметка\n со второй строкой',
    },
    {
      meetingTypeName: 'Знакомство',
      startAt: '2026-12-22T08:00:00Z',
      endAt: '2026-12-22T08:15:00Z',
    },
    {
      meetingTypeName: 'Уточнение',
      startAt: '2026-12-22T09:00:00Z',
      endAt: '2026-12-22T09:30:00Z',
      note: '<img src=x onerror="window.__xss=1">\n<script>window.__xss=2</script> ' + 'длинноеслово'.repeat(20),
    },
  ]
  await page.route(upcomingUrl, (route) => route.fulfill({ json: meetings }))
  await page.goto('/owner')

  const upcoming = page.getByRole('region', { name: 'Предстоящие встречи' })
  const items = upcoming.getByRole('listitem')
  await expect(items).toHaveCount(3)
  await expect(items.nth(0)).toContainText('Консультация')
  await expect(items.nth(1)).toContainText('Знакомство')
  await expect(items.nth(2)).toContainText('Уточнение')

  const firstNote = items.nth(0).getByText('Обычная заметка', { exact: false })
  await expect(firstNote).toBeVisible()
  expect(await firstNote.textContent()).toBe('Обычная заметка\n со второй строкой')
  await expect(firstNote).toHaveCSS('white-space', 'pre-wrap')
  await expect(firstNote).toHaveCSS('overflow-wrap', 'anywhere')

  await expect(items.nth(1).locator('p')).toHaveCount(3)
  await expect(items.nth(1)).not.toContainText('Обычная заметка')

  const htmlNote = items.nth(2).getByText('<img src=x', { exact: false })
  await expect(htmlNote).toBeVisible()
  await expect(htmlNote).toHaveCSS('white-space', 'pre-wrap')
  expect(await htmlNote.textContent()).toContain('<script>window.__xss=2</script>')
  await expect(items.nth(2).locator('img, script')).toHaveCount(0)
  expect(await page.evaluate(() => (window as { __xss?: number }).__xss)).toBeUndefined()
})
