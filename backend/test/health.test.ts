import { expect, test } from 'vitest'
import { buildApp } from '../src/app.ts'

test('GET /api/health returns the API health response', async () => {
  const app = buildApp({ now: () => Date.parse('2026-12-22T06:00:00Z') })
  try {
    const response = await app.inject({ method: 'GET', url: '/api/health' })

    expect(response.statusCode).toBe(200)
    expect(response.headers['content-type']).toMatch(/^application\/json\b/)
    expect(response.json()).toEqual({ status: 'ok' })
  } finally {
    await app.close()
  }
})
