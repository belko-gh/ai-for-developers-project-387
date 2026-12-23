/// <reference lib="dom" />

import { expect, test, type Page } from '@playwright/test'
import { availability, meetingType } from './calendar-fixtures.ts'

const slotsByDate = {
  '2026-12-23': [{ startAt: '2026-12-23T06:00:00Z', endAt: '2026-12-23T06:30:00Z' }],
}

async function returnToTab(page: Page) {
  // Headless Chromium can keep all its pages visible, even when another page is opened.
  await page.evaluate(() => {
    for (const visibilityState of ['hidden', 'visible']) {
      Object.defineProperty(document, 'visibilityState', { configurable: true, value: visibilityState })
      document.dispatchEvent(new Event('visibilitychange'))
    }
  })
}

test('календарь обновляется в полночь и при возврате на вкладку', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-12-22T20:59:00Z') })
  await page.clock.pauseAt(new Date('2026-12-22T20:59:59Z'))

  let catalog = [meetingType]
  let currentAvailability = availability('2026-12-22', slotsByDate)
  await page.route('**/api/meeting-types', (route) => route.fulfill({ json: catalog }))
  await page.route(`**/api/meeting-types/${meetingType.id}/availability`, (route) => (
    catalog.length > 0
      ? route.fulfill({ json: currentAvailability })
      : route.fulfill({ status: 404, json: { code: 'MEETING_TYPE_NOT_FOUND', message: 'Тип встречи не найден.' } })
  ))

  await page.goto('/booking')
  await page.getByRole('button', { name: 'Выбрать' }).click()
  const date = page.getByRole('radio', { name: '23 декабря 2026 г.' })
  const slot = page.getByRole('radio', { name: '09:00–09:30' })
  await expect(page.getByRole('radio', { name: '22 декабря 2026 г.' })).toHaveAccessibleDescription('Нет свободных слотов')
  await date.check()
  await slot.check()

  currentAvailability = availability('2026-12-23', slotsByDate)
  await page.clock.runFor(1000)
  await expect(page.getByRole('radio', { name: '5 января 2027 г.' })).toBeVisible()
  await expect(page.getByRole('radio', { name: '22 декабря 2026 г.' })).not.toBeVisible()
  await expect(date).toBeChecked()
  await expect(slot).toBeChecked()

  currentAvailability = availability('2026-12-23', {})
  await returnToTab(page)
  await expect(page.getByText('На ближайшие 14 дней свободных слотов нет')).toBeVisible()
  await expect(date).toBeChecked()
  await expect(slot).not.toBeVisible()

  catalog = []
  await returnToTab(page)
  await expect(page.getByRole('heading', { name: 'Каталог типов встреч' })).toBeVisible()
  await expect(page.getByText('Этот тип встречи больше недоступен')).toBeVisible()
  await expect(page.getByText('Пока нет доступных типов встреч')).toBeVisible()
})
