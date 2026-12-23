import { randomUUID } from 'node:crypto'
import { afterEach, beforeEach, expect, test } from 'vitest'
import { buildApp } from '../src/app.ts'
import type { Availability, ErrorCode } from '../src/generated/types.gen.ts'

let app: ReturnType<typeof buildApp>
let now: number

beforeEach(() => {
  now = Date.parse('2026-12-22T06:00:00Z')
  app = buildApp({ now: () => now })
})

afterEach(async () => {
  await app.close()
})

async function createMeetingType(name: string, durationMinutes: number, description?: string) {
  const response = await app.inject({
    method: 'POST',
    url: '/api/meeting-types',
    payload: { name, durationMinutes, ...(description ? { description } : {}) },
  })
  expect(response.statusCode).toBe(201)
  return response.json<{ id: string }>().id
}

function book(meetingTypeId: string, startAt: string, attemptId: string = randomUUID(), note?: unknown) {
  return app.inject({
    method: 'POST',
    url: '/api/meetings',
    payload: { meetingTypeId, startAt, attemptId, ...(note === undefined ? {} : { note }) },
  })
}

function expectError(response: Awaited<ReturnType<typeof book>>, status: number, code: ErrorCode) {
  expect(response.statusCode).toBe(status)
  expect(response.json()).toMatchObject({ code, message: expect.any(String) })
}

async function upcoming() {
  const response = await app.inject({ method: 'GET', url: '/api/meetings/upcoming' })
  expect(response.statusCode).toBe(200)
  return response.json<Record<string, unknown>[]>()
}

test('saves a trimmed multiline note, shows it only in the owner upcoming list and omits it in confirmation', async () => {
  const meetingTypeId = await createMeetingType('Консультация', 30, 'Описание типа встречи')
  const attemptId = randomUUID()
  const startAt = '2026-12-22T07:00:00Z'
  const response = await book(meetingTypeId, startAt, attemptId, '  Первый вопрос\n\tВторой вопрос  \n')

  expect(response.statusCode).toBe(201)
  expect(response.json()).toEqual({
    meetingTypeId,
    meetingTypeName: 'Консультация',
    startAt,
    endAt: '2026-12-22T07:30:00Z',
  })
  expect(response.json()).not.toHaveProperty('note')

  expect(await upcoming()).toEqual([{
    meetingTypeName: 'Консультация',
    startAt,
    endAt: '2026-12-22T07:30:00Z',
    note: 'Первый вопрос\n\tВторой вопрос',
  }])

  const replay = await book(meetingTypeId, startAt, attemptId, 'Первый вопрос\n\tВторой вопрос')
  expect(replay.statusCode).toBe(201)
  expect(replay.json()).toEqual(response.json())
  expect(await upcoming()).toHaveLength(1)
})

test('accepts bookings without a note and omits the note key from upcoming meetings', async () => {
  const meetingTypeId = await createMeetingType('Консультация', 30, 'Описание типа встречи')

  let startAt = '2026-12-22T07:00:00Z'
  const nextStart = () => {
    const current = startAt
    startAt = new Date(Date.parse(startAt) + 30 * 60 * 1000).toISOString().replace('.000', '')
    return current
  }
  for (const note of [undefined, '', '   \t\n  ']) {
    const response = await book(meetingTypeId, nextStart(), randomUUID(), note)
    expect(response.statusCode).toBe(201)
  }

  const list = await upcoming()
  expect(list).toHaveLength(3)
  for (const item of list) expect(item).not.toHaveProperty('note')
  expect(JSON.stringify(list)).not.toContain('Описание типа встречи')
})

test('rejects invalid note values at the contract boundary without saving a meeting', async () => {
  const meetingTypeId = await createMeetingType('Консультация', 30)
  const startAt = '2026-12-22T07:00:00Z'

  for (const note of [
    'я'.repeat(501),
    123,
    true,
    [1],
    { text: 'Тема' },
    null,
  ]) {
    expectError(await book(meetingTypeId, startAt, randomUUID(), note), 400, 'INVALID_REQUEST')
  }

  expectError(await book(randomUUID(), startAt, randomUUID(), 'я'.repeat(501)), 400, 'INVALID_REQUEST')
  expect(await upcoming()).toEqual([])
})

test('checks note length before trimming and counts Unicode characters', async () => {
  const meetingTypeId = await createMeetingType('Консультация', 30)
  let offsetMinutes = 0
  const nextStart = () => new Date(now + 60 * 60 * 1000 + offsetMinutes * 60 * 1000)
    .toISOString().replace('.000', '')
  const takeSlot = () => {
    const startAt = nextStart()
    offsetMinutes += 30
    return startAt
  }

  expect((await book(meetingTypeId, takeSlot(), randomUUID(), 'Я')).statusCode).toBe(201)
  expect((await book(meetingTypeId, takeSlot(), randomUUID(), 'я'.repeat(500))).statusCode).toBe(201)
  expect((await book(meetingTypeId, takeSlot(), randomUUID(), '🙂'.repeat(500))).statusCode).toBe(201)
  expect((await book(meetingTypeId, takeSlot(), randomUUID(), ` ${'a'.repeat(498)} `)).statusCode).toBe(201)

  expectError(await book(meetingTypeId, '2026-12-22T15:00:00Z', randomUUID(), 'я'.repeat(501)), 400, 'INVALID_REQUEST')
  expectError(await book(meetingTypeId, '2026-12-22T15:00:00Z', randomUUID(), '🙂'.repeat(501)), 400, 'INVALID_REQUEST')
  expectError(await book(meetingTypeId, '2026-12-22T15:00:00Z', randomUUID(), ` ${'a'.repeat(500)}`), 400, 'INVALID_REQUEST')
  expect(await upcoming()).toHaveLength(4)
})

test('normalizes only edge whitespace and keeps internal whitespace, line breaks and case', async () => {
  const meetingTypeId = await createMeetingType('Консультация', 30)
  expect((await book(
    meetingTypeId,
    '2026-12-22T07:00:00Z',
    randomUUID(),
    ' \t\nТема:  Разговор\nО плане\r\n  ',
  )).statusCode).toBe(201)

  expect(await upcoming()).toEqual([expect.objectContaining({ note: 'Тема:  Разговор\nО плане' })])
})

test('returns the same confirmation for an attempt with an equivalently normalized note, even after it starts', async () => {
  const meetingTypeId = await createMeetingType('Консультация', 30)
  const attemptId = randomUUID()
  const startAt = '2026-12-22T07:00:00Z'
  const booking = await book(meetingTypeId, startAt, attemptId, '  Тема разговора  ')
  expect(booking.statusCode).toBe(201)

  for (const note of ['Тема разговора', '\tТема разговора\n']) {
    const replay = await book(meetingTypeId, startAt, attemptId, note)
    expect(replay.statusCode).toBe(201)
    expect(replay.json()).toEqual(booking.json())
  }

  now = Date.parse('2026-12-22T08:00:00Z')
  const afterStart = await book(meetingTypeId, startAt, attemptId, 'Тема разговора')
  expect(afterStart.statusCode).toBe(201)
  expect(afterStart.json()).toEqual(booking.json())
  expect(await upcoming()).toEqual([])
})

test('treats missing, empty and whitespace-only notes as equivalent for a new or replayed attempt', async () => {
  const meetingTypeId = await createMeetingType('Консультация', 30)
  const firstAttempt = randomUUID()
  const first = await book(meetingTypeId, '2026-12-22T07:00:00Z', firstAttempt, '  \n\t ')
  expect(first.statusCode).toBe(201)
  expect(first.json()).not.toHaveProperty('note')

  for (const note of [undefined, '', '   ']) {
    const replay = await book(meetingTypeId, '2026-12-22T07:00:00Z', firstAttempt, note)
    expect(replay.statusCode).toBe(201)
    expect(replay.json()).toEqual(first.json())
  }

  const secondAttempt = randomUUID()
  const second = await book(meetingTypeId, '2026-12-22T08:00:00Z', secondAttempt)
  expect(second.statusCode).toBe(201)
  for (const note of ['', ' \t\n ']) {
    const replay = await book(meetingTypeId, '2026-12-22T08:00:00Z', secondAttempt, note)
    expect(replay.statusCode).toBe(201)
    expect(replay.json()).toEqual(second.json())
  }

  const list = await upcoming()
  expect(list[0]).not.toHaveProperty('note')
  expect(list[1]).not.toHaveProperty('note')
})

test('rejects a reused attempt with a different normalized note without changing the saved meeting', async () => {
  const meetingTypeId = await createMeetingType('Консультация', 30)
  const attemptId = randomUUID()
  const startAt = '2026-12-22T07:00:00Z'
  const withNote = await book(meetingTypeId, startAt, attemptId, 'Тема разговора')
  expect(withNote.statusCode).toBe(201)

  for (const note of ['тема разговора', 'Тема  разговора', 'Тема\nразговора', 'Другая тема', undefined, '', '   ']) {
    expectError(await book(meetingTypeId, startAt, attemptId, note), 409, 'ATTEMPT_MISMATCH')
  }
  expect(await upcoming()).toEqual([expect.objectContaining({ note: 'Тема разговора' })])

  const noNoteAttempt = randomUUID()
  expect((await book(meetingTypeId, '2026-12-22T08:00:00Z', noNoteAttempt)).statusCode).toBe(201)
  expectError(await book(meetingTypeId, '2026-12-22T08:00:00Z', noNoteAttempt, 'Новая заметка'), 409, 'ATTEMPT_MISMATCH')
  expect(await upcoming()).toHaveLength(2)
})

test('validates an invalid note before checking an already used attempt', async () => {
  const meetingTypeId = await createMeetingType('Консультация', 30)
  const attemptId = randomUUID()
  const startAt = '2026-12-22T07:00:00Z'
  expect((await book(meetingTypeId, startAt, attemptId, 'Тема')).statusCode).toBe(201)

  expectError(await book(meetingTypeId, startAt, attemptId, 'я'.repeat(501)), 400, 'INVALID_REQUEST')
  expectError(await book(meetingTypeId, startAt, attemptId, 42), 400, 'INVALID_REQUEST')
  expect(await upcoming()).toEqual([expect.objectContaining({ note: 'Тема' })])
})

test('keeps slot availability, overlaps, sorting and filtering independent from notes', async () => {
  const meetingTypeId = await createMeetingType('Консультация', 30)
  const firstStart = '2026-12-22T07:00:00Z'
  const secondStart = '2026-12-22T07:30:00Z'
  const thirdStart = '2026-12-22T09:00:00Z'

  expect((await book(meetingTypeId, thirdStart, randomUUID(), '  Третья  ')).statusCode).toBe(201)
  expect((await book(meetingTypeId, firstStart, randomUUID())).statusCode).toBe(201)
  expect((await book(meetingTypeId, secondStart, randomUUID(), '  Вторая  ')).statusCode).toBe(201)

  expect(await upcoming()).toEqual([
    { meetingTypeName: 'Консультация', startAt: firstStart, endAt: secondStart },
    { meetingTypeName: 'Консультация', startAt: secondStart, endAt: '2026-12-22T08:00:00Z', note: 'Вторая' },
    { meetingTypeName: 'Консультация', startAt: thirdStart, endAt: '2026-12-22T09:30:00Z', note: 'Третья' },
  ])
  expectError(await book(meetingTypeId, '2026-12-22T07:15:00Z', randomUUID(), 'Пересечение'), 409, 'SLOT_TAKEN')

  const availability = await app.inject({
    method: 'GET',
    url: `/api/meeting-types/${meetingTypeId}/availability`,
  })
  expect(availability.statusCode).toBe(200)
  const starts = availability.json<Availability>().days[0].slots.map(({ startAt }) => startAt)
  expect(starts).not.toContain(firstStart)
  expect(starts).not.toContain(secondStart)
  expect(starts).not.toContain(thirdStart)
  expect(starts).toContain('2026-12-22T08:00:00Z')

  now = Date.parse(firstStart)
  expect(await upcoming()).toEqual([
    { meetingTypeName: 'Консультация', startAt: secondStart, endAt: '2026-12-22T08:00:00Z', note: 'Вторая' },
    { meetingTypeName: 'Консультация', startAt: thirdStart, endAt: '2026-12-22T09:30:00Z', note: 'Третья' },
  ])
})

test('clears notes and meetings together when the in-memory process restarts', async () => {
  const meetingTypeId = await createMeetingType('Консультация', 30)
  expect((await book(meetingTypeId, '2026-12-22T07:00:00Z', randomUUID(), '  Будет потеряна  ')).statusCode).toBe(201)
  expect(await upcoming()).toHaveLength(1)
  await app.close()

  app = buildApp({ now: () => now })
  expect(await upcoming()).toEqual([])
})
