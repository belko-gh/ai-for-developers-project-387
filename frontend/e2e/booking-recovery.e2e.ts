/// <reference lib="es2024.promise" />

import { expect, test, type Page } from '@playwright/test'
import type { ApiError, BookingConfirmation } from '../src/api/generated/types.gen.ts'
import { availability, meetingType } from './calendar-fixtures.ts'
import { fixedNow } from './fixed-time.ts'

const otherMeetingType = { ...meetingType, id: '236c3068-ef01-42fe-a186-5f45d30778ad', name: 'Знакомство' }
const catalogUrl = '**/api/meeting-types'
const availabilityUrl = `**/api/meeting-types/${meetingType.id}/availability`
const meetingsUrl = '**/api/meetings'
const selectedSlot = { startAt: '2026-12-22T07:00:00Z', endAt: '2026-12-22T07:30:00Z' }
const nextSlot = { startAt: '2026-12-22T07:30:00Z', endAt: '2026-12-22T08:00:00Z' }
const selectedDateLabel = '22 декабря 2026 г.'
const selectedSlotLabel = '10:00–10:30'
const retryButtonLabel = 'Повторить подтверждение'
const unknownResultMessage = 'Не удалось проверить, создана ли встреча'
const initialAvailability = availability('2026-12-22', { '2026-12-22': [selectedSlot] })

test.beforeEach(({ page }) => page.clock.setFixedTime(fixedNow))

function apiError(status: number, code: ApiError['code']) {
  return { status, json: { code, message: 'Сообщение API' } satisfies ApiError }
}

async function openConfirmation(page: Page) {
  await page.goto('/booking')
  await page.getByRole('article').filter({ has: page.getByRole('heading', { name: meetingType.name }) })
    .getByRole('button', { name: 'Выбрать' }).click()
  await page.getByRole('radio', { name: selectedDateLabel }).check()
  await page.getByRole('radio', { name: selectedSlotLabel }).check()
  await page.getByRole('button', { name: 'Перейти к подтверждению' }).click()
}

test('после конфликта слоты обновляются, дата остаётся, новый слот гость выбирает сам', async ({ page }) => {
  let slots = [selectedSlot, nextSlot]
  await page.route(catalogUrl, (route) => route.fulfill({ json: [meetingType] }))
  await page.route(availabilityUrl, (route) => route.fulfill({ json: availability('2026-12-22', { '2026-12-22': slots }) }))
  await page.route(meetingsUrl, (route) => {
    slots = [nextSlot]
    return route.fulfill(apiError(409, 'SLOT_TAKEN'))
  })

  await openConfirmation(page)
  await page.getByRole('button', { name: 'Подтвердить бронирование' }).click()

  await expect(page.getByRole('alert')).toHaveText('Выбранный слот уже занят')
  await expect(page.getByRole('radio', { name: selectedDateLabel })).toBeChecked()
  await expect(page.getByRole('radio', { name: selectedSlotLabel })).toHaveCount(0)
  const replacement = page.getByRole('radio', { name: '10:30–11:00' })
  await expect(replacement).not.toBeChecked()
  const continueButton = page.getByRole('button', { name: 'Перейти к подтверждению' })
  await expect(continueButton).toHaveCount(0)
  await replacement.check()
  await continueButton.click()
  await expect(page.getByRole('heading', { name: 'Подтверждение бронирования' })).toBeVisible()
  await expect(page.getByText('10:30–11:00', { exact: true })).toBeVisible()
})

test('после московской полуночи недоступное время сбрасывается вместе с датой вне окна', async ({ page }) => {
  let currentAvailability = initialAvailability
  await page.route(catalogUrl, (route) => route.fulfill({ json: [meetingType] }))
  await page.route(availabilityUrl, (route) => route.fulfill({ json: currentAvailability }))
  await page.route(meetingsUrl, (route) => {
    currentAvailability = availability('2026-12-23', {
      '2026-12-23': [{ startAt: '2026-12-23T06:00:00Z', endAt: '2026-12-23T06:30:00Z' }],
    })
    return route.fulfill(apiError(422, 'SLOT_UNAVAILABLE'))
  })

  await openConfirmation(page)
  await page.clock.setFixedTime(new Date('2026-12-22T21:00:00Z'))
  await page.getByRole('button', { name: 'Подтвердить бронирование' }).click()

  await expect(page.getByRole('alert')).toHaveText('Выбранное время больше недоступно')
  const dates = page.getByRole('group', { name: 'Дата' })
  await expect(dates.getByRole('radio').first()).toHaveAccessibleName('23 декабря 2026 г.')
  await expect(dates.getByRole('radio').last()).toHaveAccessibleName('5 января 2027 г.')
  await expect(dates.getByRole('radio', { name: selectedDateLabel })).toHaveCount(0)
  await expect(dates.getByRole('radio', { checked: true })).toHaveCount(0)
  await expect(page.getByRole('group', { name: 'Свободные слоты' })).toHaveCount(0)
})

for (const error of [
  apiError(400, 'INVALID_REQUEST'),
  apiError(409, 'ATTEMPT_MISMATCH'),
  apiError(415, 'UNSUPPORTED_MEDIA_TYPE'),
]) {
  test(`при ${error.json.code} гость выбирает время заново без автоматической отправки`, async ({ page }) => {
    let slots = [selectedSlot]
    let requests = 0
    await page.route(catalogUrl, (route) => route.fulfill({ json: [meetingType] }))
    await page.route(availabilityUrl, (route) => route.fulfill({ json: availability('2026-12-22', { '2026-12-22': slots }) }))
    await page.route(meetingsUrl, (route) => {
      requests++
      slots = [selectedSlot, nextSlot]
      return route.fulfill(error)
    })

    await openConfirmation(page)
    await page.getByRole('button', { name: 'Подтвердить бронирование' }).click()

    await expect(page.getByRole('alert')).toHaveText('Не удалось отправить выбранное время')
    await expect(page.getByRole('radio', { name: selectedDateLabel })).toBeChecked()
    await expect(page.getByRole('radio', { name: '10:30–11:00' })).toBeVisible()
    const availableSlot = page.getByRole('radio', { name: selectedSlotLabel })
    await expect(availableSlot).not.toBeChecked()
    const continueButton = page.getByRole('button', { name: 'Перейти к подтверждению' })
    await expect(continueButton).toHaveCount(0)
    await availableSlot.check()
    await continueButton.click()
    await expect(page.getByRole('button', { name: 'Подтвердить бронирование' })).toBeEnabled()
    expect(requests).toBe(1)
  })
}

for (const missingDuring of ['подтверждении', 'обновлении слотов']) {
  test(`если тип встречи стал недоступен при ${missingDuring}, гость видит обновлённый каталог`, async ({ page }) => {
    let catalog = [meetingType, otherMeetingType]
    const meetingTypeNotFound = apiError(404, 'MEETING_TYPE_NOT_FOUND')
    await page.route(catalogUrl, (route) => route.fulfill({ json: catalog }))
    await page.route(availabilityUrl, (route) => route.fulfill(
      catalog.includes(meetingType) ? { json: initialAvailability } : meetingTypeNotFound,
    ))
    await page.route(meetingsUrl, (route) => {
      catalog = [otherMeetingType]
      return route.fulfill(missingDuring === 'подтверждении' ? meetingTypeNotFound : apiError(400, 'INVALID_REQUEST'))
    })

    await openConfirmation(page)
    await page.getByRole('button', { name: 'Подтвердить бронирование' }).click()

    await expect(page.getByRole('heading', { name: 'Каталог типов встреч' })).toBeVisible()
    await expect(page.getByRole('alert')).toHaveText('Этот тип встречи больше недоступен')
    await expect(page.getByRole('article')).toHaveCount(1)
    await expect(page.getByRole('heading', { name: otherMeetingType.name })).toBeVisible()
  })
}

for (const failure of ['потери ответа', 'ошибки 500']) {
  test(`после ${failure} гость повторяет ту же попытку подтверждения`, async ({ page }) => {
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
    await page.route(meetingsUrl, (route) => failure === 'потери ответа'
      ? route.abort('connectionreset')
      : route.fulfill(apiError(500, 'INTERNAL_ERROR')), { times: 1 })

    await openConfirmation(page)
    const backToTimeSelection = page.getByRole('button', { name: 'К выбору времени' })
    await expect(backToTimeSelection).toBeEnabled()
    const firstRequest = page.waitForRequest(meetingsUrl)
    await page.getByRole('button', { name: 'Подтвердить бронирование' }).click()
    const firstBody = (await firstRequest).postDataJSON()
    expect(firstBody).toMatchObject({
      meetingTypeId: meetingType.id,
      startAt: selectedSlot.startAt,
      attemptId: expect.any(String),
    })

    await expect(page.getByRole('alert')).toHaveText(unknownResultMessage)
    await expect(page.getByRole('heading', { name: 'Подтверждение бронирования' })).toBeVisible()
    await expect(page.getByText(meetingType.name, { exact: true })).toBeVisible()
    await expect(page.getByText(selectedDateLabel, { exact: true })).toBeVisible()
    await expect(page.getByText(selectedSlotLabel, { exact: true })).toBeVisible()
    await expect(backToTimeSelection).toHaveCount(0)

    const retry = page.getByRole('button', { name: retryButtonLabel })
    const retryRequest = page.waitForRequest(meetingsUrl)
    try {
      await retry.click()
      expect((await retryRequest).postDataJSON()).toEqual(firstBody)
      await expect(retry).toBeDisabled()
    } finally {
      allowRetryResponse.resolve()
    }

    await expect(page.getByRole('heading', { name: 'Встреча забронирована' })).toBeVisible()
    await expect(page.getByText(selectedSlotLabel, { exact: true })).toBeVisible()
  })
}

for (const { after, leave } of [
  { after: 'возврата к каталогу', leave: (page: Page) => page.getByRole('button', { name: 'К каталогу' }).click() },
  { after: 'перезагрузки страницы', leave: (page: Page) => page.reload() },
]) {
  test(`после ${after} неопределённую попытку нельзя повторить из интерфейса`, async ({ page }) => {
    await page.route(catalogUrl, (route) => route.fulfill({ json: [meetingType] }))
    await page.route(availabilityUrl, (route) => route.fulfill({ json: initialAvailability }))
    await page.route(meetingsUrl, (route) => route.abort('connectionreset'))

    await openConfirmation(page)
    await page.getByRole('button', { name: 'Подтвердить бронирование' }).click()
    const retry = page.getByRole('button', { name: retryButtonLabel })
    await expect(retry).toBeEnabled()

    await leave(page)
    await expect(page.getByRole('heading', { name: 'Каталог типов встреч' })).toBeVisible()
    await page.getByRole('button', { name: 'Выбрать' }).click()
    await expect(page.getByRole('radio', { name: selectedDateLabel })).not.toBeChecked()
    await expect(retry).toHaveCount(0)
    await expect(page.getByRole('alert')).toHaveCount(0)
  })
}

test('запоздавший ответ после возврата к каталогу не прерывает выбор другого типа встречи', async ({ page }) => {
  let catalog = [meetingType, otherMeetingType]
  await page.route(catalogUrl, (route) => route.fulfill({ json: catalog }))
  await page.route('**/api/meeting-types/*/availability', (route) => route.fulfill({ json: initialAvailability }))
  const allowResponse = Promise.withResolvers<void>()
  await page.route(meetingsUrl, async (route) => {
    await allowResponse.promise
    catalog = [otherMeetingType]
    await route.fulfill(apiError(404, 'MEETING_TYPE_NOT_FOUND'))
  })

  await openConfirmation(page)
  const request = page.waitForRequest(meetingsUrl)
  try {
    await page.getByRole('button', { name: 'Подтвердить бронирование' }).click()
    await page.getByRole('button', { name: 'К каталогу' }).click()
    await page.getByRole('article').filter({ has: page.getByRole('heading', { name: otherMeetingType.name }) })
      .getByRole('button', { name: 'Выбрать' }).click()
    await expect(page.getByRole('heading', { name: otherMeetingType.name })).toBeVisible()
  } finally {
    allowResponse.resolve()
  }
  await (await request).response()

  await page.getByRole('radio', { name: selectedDateLabel }).check()
  await page.getByRole('radio', { name: selectedSlotLabel }).check()
  await expect(page.getByRole('button', { name: 'Перейти к подтверждению' })).toBeVisible()
})
