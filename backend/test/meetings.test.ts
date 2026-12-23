import { randomUUID } from 'node:crypto'
import { afterEach, beforeEach, expect, test } from 'vitest'
import { buildApp } from '../src/app.ts'
import type { Availability, BookingConfirmation, ErrorCode } from '../src/generated/types.gen.ts'

let app: ReturnType<typeof buildApp>
let now: number

beforeEach(() => {
  now = Date.parse('2026-12-22T06:00:00Z')
  app = buildApp({ now: () => now })
})

afterEach(async () => {
  await app.close()
})

async function createMeetingType(name: string, durationMinutes: number) {
  const response = await app.inject({
    method: 'POST',
    url: '/api/meeting-types',
    payload: { name, durationMinutes },
  })
  expect(response.statusCode).toBe(201)
  return response.json<{ id: string }>().id
}

function book(meetingTypeId: string, startAt: string, attemptId: string = randomUUID()) {
  return app.inject({ method: 'POST', url: '/api/meetings', payload: { meetingTypeId, startAt, attemptId } })
}

function expectError(response: Awaited<ReturnType<typeof book>>, status: number, code: ErrorCode) {
  expect(response.statusCode).toBe(status)
  expect(response.json()).toMatchObject({ code, message: expect.any(String) })
}

test('returns an empty upcoming list with caching disabled', async () => {
  const response = await app.inject({ method: 'GET', url: '/api/meetings/upcoming' })

  expect(response.statusCode).toBe(200)
  expect(response.headers['cache-control']).toBe('no-store')
  expect(response.json()).toEqual([])
})

test('lists newly confirmed meetings of all meeting types in start order', async () => {
  const consultation = await createMeetingType('Консультация', 30)
  const introduction = await createMeetingType('Знакомство', 15)
  const later = { meetingTypeName: 'Консультация', startAt: '2026-12-22T09:00:00Z', endAt: '2026-12-22T09:30:00Z' }
  const earlier = { meetingTypeName: 'Знакомство', startAt: '2026-12-22T07:00:00Z', endAt: '2026-12-22T07:15:00Z' }

  expect((await book(consultation, later.startAt)).statusCode).toBe(201)
  const afterFirst = await app.inject({ method: 'GET', url: '/api/meetings/upcoming' })
  expect(afterFirst.statusCode).toBe(200)
  expect(afterFirst.json()).toEqual([later])

  expect((await book(introduction, earlier.startAt)).statusCode).toBe(201)
  const afterSecond = await app.inject({ method: 'GET', url: '/api/meetings/upcoming' })
  expect(afterSecond.statusCode).toBe(200)
  expect(afterSecond.json()).toEqual([earlier, later])
})

test('lists a meeting beyond the booking window and excludes it exactly when it starts', async () => {
  const consultation = await createMeetingType('Консультация', 30)
  const meeting = {
    meetingTypeName: 'Консультация',
    startAt: '2027-01-04T07:00:00Z',
    endAt: '2027-01-04T07:30:00Z',
  }
  expect((await book(consultation, meeting.startAt)).statusCode).toBe(201)

  // Move the clock back one day so the saved 4 January meeting is outside the booking window.
  now = Date.parse('2026-12-21T06:00:00Z')
  const outsideWindow = await app.inject({ method: 'GET', url: '/api/meetings/upcoming' })
  expect(outsideWindow.statusCode).toBe(200)
  expect(outsideWindow.json()).toEqual([meeting])

  now = Date.parse('2027-01-04T06:59:00Z')
  const beforeStart = await app.inject({ method: 'GET', url: '/api/meetings/upcoming' })
  expect(beforeStart.statusCode).toBe(200)
  expect(beforeStart.json()).toEqual([meeting])

  now = Date.parse(meeting.startAt)
  const atStart = await app.inject({ method: 'GET', url: '/api/meetings/upcoming' })
  expect(atStart.statusCode).toBe(200)
  expect(atStart.json()).toEqual([])
})

test('confirms a booking with its normalized meeting type ID and a server-calculated UTC interval', async () => {
  const meetingTypeId = await createMeetingType('Консультация', 30)
  const response = await book(meetingTypeId.toUpperCase(), '2026-12-22t10:00:00.0+03:00', randomUUID().toUpperCase())

  expect(response.statusCode).toBe(201)
  expect(response.json()).toEqual({
    meetingTypeId,
    meetingTypeName: 'Консультация',
    startAt: '2026-12-22T07:00:00Z',
    endAt: '2026-12-22T07:30:00Z',
  })
})

test('replays a successful attempt at equivalent instants without saving a second meeting, even after it starts', async () => {
  const meetingTypeId = await createMeetingType('Консультация', 30)
  const attemptId = randomUUID()
  const startAt = '2026-12-22T07:00:00Z'
  const booking = await book(meetingTypeId, startAt, attemptId)
  expect(booking.statusCode).toBe(201)

  for (const equivalentStart of [
    '2026-12-22t07:00:00z',
    '2026-12-22T10:00:00+03:00',
    '2026-12-22T02:00:00.00-05:00',
    '2026-12-21T07:01:00-23:59',
  ]) {
    const equivalent = await book(meetingTypeId.toUpperCase(), equivalentStart, attemptId.toUpperCase())
    expect(equivalent.statusCode).toBe(201)
    expect(equivalent.json()).toEqual(booking.json())
  }

  const beforeStart = now
  now = Date.parse('2026-12-22T07:01:00Z')
  const afterStart = await book(meetingTypeId, '2026-12-22T07:00:00.000Z', attemptId)
  expect(afterStart.statusCode).toBe(201)
  expect(afterStart.json()).toEqual(booking.json())

  // The upcoming list only exposes saved meetings while their start is in the future.
  now = beforeStart
  const upcoming = await app.inject({ method: 'GET', url: '/api/meetings/upcoming' })
  expect(upcoming.statusCode).toBe(200)
  expect(upcoming.json()).toEqual([{
    meetingTypeName: 'Консультация',
    startAt,
    endAt: '2026-12-22T07:30:00Z',
  }])
})

test('rejects a reused attempt ID for a different meeting type or start without saving another meeting', async () => {
  const consultation = await createMeetingType('Консультация', 30)
  const introduction = await createMeetingType('Знакомство', 15)
  const attemptId = randomUUID()
  const startAt = '2026-12-22T07:00:00Z'
  const laterStart = '2026-12-22T08:00:00Z'
  expect((await book(consultation, startAt, attemptId)).statusCode).toBe(201)

  expectError(await book(introduction, startAt, attemptId), 409, 'ATTEMPT_MISMATCH')
  expectError(await book(randomUUID(), startAt, attemptId), 409, 'ATTEMPT_MISMATCH')
  expectError(await book(consultation, '2026-12-22T07:00:00.001Z', attemptId), 409, 'ATTEMPT_MISMATCH')
  expectError(await book(consultation, laterStart, attemptId), 409, 'ATTEMPT_MISMATCH')

  const upcoming = await app.inject({ method: 'GET', url: '/api/meetings/upcoming' })
  expect(upcoming.statusCode).toBe(200)
  expect(upcoming.json()).toEqual([{
    meetingTypeName: 'Консультация',
    startAt,
    endAt: '2026-12-22T07:30:00Z',
  }])
  expect((await book(consultation, laterStart)).statusCode).toBe(201)
})

test('allows only one of two concurrent overlapping bookings for different meeting types', async () => {
  const consultation = await createMeetingType('Консультация', 30)
  const introduction = await createMeetingType('Знакомство', 15)

  const responses = await Promise.all([
    book(consultation, '2026-12-22T07:00:00Z'),
    book(introduction, '2026-12-22T07:20:00Z'),
  ])
  responses.sort((left, right) => left.statusCode - right.statusCode)
  expect(responses.map(({ statusCode }) => statusCode)).toEqual([201, 409])
  const [accepted, rejected] = responses
  expectError(rejected, 409, 'SLOT_TAKEN')

  const { meetingTypeName, startAt, endAt } = accepted.json<BookingConfirmation>()
  const upcoming = await app.inject({ method: 'GET', url: '/api/meetings/upcoming' })
  expect(upcoming.statusCode).toBe(200)
  expect(upcoming.json()).toEqual([{ meetingTypeName, startAt, endAt }])
})

test('hides overlapping slots and rejects full, nested and partial overlaps across meeting types while allowing adjacent intervals', async () => {
  const consultation = await createMeetingType('Консультация', 30)
  const introduction = await createMeetingType('Знакомство', 30)
  const followUp = await createMeetingType('Уточнение', 15)
  const getAvailableStarts = async (meetingTypeId: string) => {
    const response = await app.inject({ method: 'GET', url: `/api/meeting-types/${meetingTypeId}/availability` })
    expect(response.statusCode).toBe(200)
    return response.json<Availability>().days[0].slots.map(({ startAt }) => startAt)
  }
  const occupied = '2026-12-22T07:00:00Z'
  const nested = '2026-12-22T07:05:00Z'
  const partialBefore = '2026-12-22T06:50:00Z'
  const partialAfter = '2026-12-22T07:20:00Z'
  const before = '2026-12-22T06:45:00Z'
  const after = '2026-12-22T07:30:00Z'

  expect(await getAvailableStarts(introduction)).toContain(occupied)
  expect(await getAvailableStarts(followUp)).toEqual(expect.arrayContaining([before, partialBefore, nested, partialAfter, after]))
  expect((await book(consultation, occupied)).statusCode).toBe(201)

  expect(await getAvailableStarts(introduction)).not.toContain(occupied)
  const available = await getAvailableStarts(followUp)
  expect(available).not.toContain(nested)
  expect(available).not.toContain(partialBefore)
  expect(available).not.toContain(partialAfter)
  expect(available).toEqual(expect.arrayContaining([before, after]))

  expectError(await book(introduction, occupied), 409, 'SLOT_TAKEN')
  expectError(await book(followUp, nested), 409, 'SLOT_TAKEN')
  expectError(await book(followUp, partialBefore), 409, 'SLOT_TAKEN')
  const attemptId = randomUUID()
  expectError(await book(followUp, partialAfter, attemptId), 409, 'SLOT_TAKEN')

  const adjacent = await Promise.all([book(followUp, before, attemptId), book(followUp, after)])
  expect(adjacent.map(({ statusCode }) => statusCode)).toEqual([201, 201])
})

test('rejects invalid Gregorian dates before checking the meeting type or a successful attempt', async () => {
  const unknownType = randomUUID()
  expectError(await book(unknownType, '2026-02-29T10:00:00+03:00'), 400, 'INVALID_REQUEST')
  expectError(await book(unknownType, '1900-02-29T10:00:00Z'), 400, 'INVALID_REQUEST')
  expectError(await book(unknownType, '2026-11-31T10:00:00.001-05:00'), 400, 'INVALID_REQUEST')
  expectError(await book(unknownType, '2000-02-29T10:00:00Z'), 404, 'MEETING_TYPE_NOT_FOUND')

  const meetingTypeId = await createMeetingType('Консультация', 30)
  const attemptId = randomUUID()
  expect((await book(meetingTypeId, '2026-12-22T07:00:00Z', attemptId)).statusCode).toBe(201)
  expectError(await book(meetingTypeId, '2026-11-31T10:00:00Z', attemptId), 400, 'INVALID_REQUEST')
})

test('validates leap seconds before checking the attempt, meeting type and slot', async () => {
  const meetingTypeId = await createMeetingType('Консультация', 30)
  const attemptId = randomUUID()
  expect((await book(meetingTypeId, '2026-12-22T07:00:00Z', attemptId)).statusCode).toBe(201)

  const leapSecond = '2016-12-31T23:59:60Z'
  expectError(await book(meetingTypeId, leapSecond), 422, 'SLOT_UNAVAILABLE')
  expectError(await book(meetingTypeId, '2017-01-01t00:29:60.123+00:30'), 422, 'SLOT_UNAVAILABLE')
  expectError(await book(randomUUID(), leapSecond), 404, 'MEETING_TYPE_NOT_FOUND')
  expectError(await book(meetingTypeId, leapSecond, attemptId), 409, 'ATTEMPT_MISMATCH')
  expectError(await book(meetingTypeId, '2026-12-22T23:59:60Z', attemptId), 400, 'INVALID_REQUEST')
  expectError(await book(meetingTypeId, '2016-02-30T23:59:60Z', attemptId), 400, 'INVALID_REQUEST')
})

test('requires application/json and a strict object with both UUIDv4 IDs', async () => {
  const meetingTypeId = randomUUID()
  const attemptId = randomUUID()
  const startAt = '2026-12-22T07:00:00Z'
  const valid = { meetingTypeId, startAt, attemptId }
  const invalidVariant = '06b71695-e0bc-4376-10c9-22b67d391a56'
  const invalidVersion = '06b71695-e0bc-3376-90c9-22b67d391a56'

  for (const payload of [
    '{',
    'null',
    '[]',
    '"booking"',
    { meetingTypeId, startAt },
    { meetingTypeId, attemptId },
    { startAt, attemptId },
    { ...valid, endAt: '2026-12-22T07:30:00Z' },
    { ...valid, meetingTypeId: null },
    { ...valid, startAt: null },
    { ...valid, attemptId: null },
    { ...valid, startAt: 1797922800000 },
    { ...valid, meetingTypeId: invalidVariant },
    { ...valid, attemptId: invalidVersion },
    { ...valid, meetingTypeId: [meetingTypeId] },
    { ...valid, attemptId: 123 },
  ]) {
    const response = await app.inject({
      method: 'POST',
      url: '/api/meetings',
      headers: { 'content-type': 'application/json; charset=utf-8' },
      payload,
    })
    expectError(response, 400, 'INVALID_REQUEST')
  }

  const text = await app.inject({
    method: 'POST',
    url: '/api/meetings',
    headers: { 'content-type': 'text/plain' },
    payload: JSON.stringify(valid),
  })
  expectError(text, 415, 'UNSUPPORTED_MEDIA_TYPE')
  expectError(await app.inject({ method: 'POST', url: '/api/meetings' }), 415, 'UNSUPPORTED_MEDIA_TYPE')
  expectError(await book(meetingTypeId, startAt, attemptId), 404, 'MEETING_TYPE_NOT_FOUND')
})

test('requires seconds and an explicit offset, with one to three digits for fractional seconds', async () => {
  const meetingTypeId = await createMeetingType('Консультация', 30)

  for (const startAt of [
    '2026-12-22',
    '2026-12-22T10:00:00',
    '2026-12-22T10:00+03:00',
    '2026-12-22T10:00:00+0300',
    '2026-12-22T10:00:00+03',
    '2026-12-22T10:00:00+24:00',
    '2026-12-22T10:00:00+03:60',
    '2026-12-22T24:00:00Z',
    '2026-12-22T07:00:00.Z',
    '2026-12-22T07:00:00.0000Z',
  ]) {
    expectError(await book(meetingTypeId, startAt), 400, 'INVALID_REQUEST')
  }

  expectError(await book(meetingTypeId, '2026-12-22T10:00:00.001+03:00'), 422, 'SLOT_UNAVAILABLE')
})

test('applies Moscow booking rules before occupancy: window, future start, workday, working hours and grid', async () => {
  const meetingTypeId = await createMeetingType('Консультация', 30)
  const lastSlot = await book(meetingTypeId, '2027-01-04T17:30:00+03:00')
  expect(lastSlot.statusCode).toBe(201)
  expect(lastSlot.json()).toMatchObject({ startAt: '2027-01-04T14:30:00Z', endAt: '2027-01-04T15:00:00Z' })

  for (const startAt of [
    '2027-01-04T17:35:00+03:00',
    '2027-01-05T10:00:00+03:00',
    '2026-12-21T17:30:00+03:00',
    '2026-12-22T09:00:00+03:00',
    '2026-12-26T10:00:00+03:00',
    '2026-12-23T08:55:00+03:00',
    '2026-12-22T10:01:00+03:00',
    '2026-12-22T10:00:01+03:00',
  ]) {
    expectError(await book(meetingTypeId, startAt), 422, 'SLOT_UNAVAILABLE')
  }

  const startAt = '2026-12-22T10:00:00+03:00'
  expect((await book(meetingTypeId, startAt)).statusCode).toBe(201)
  now = Date.parse(startAt)
  expectError(await book(meetingTypeId, startAt), 422, 'SLOT_UNAVAILABLE')

  now = Date.parse('2026-12-22T10:35:00+03:00')
  expectError(await book(meetingTypeId, '2026-12-22T10:30:00+03:00'), 422, 'SLOT_UNAVAILABLE')
})

test('returns a consistent error response when the server cannot check time', async () => {
  const meetingTypeId = await createMeetingType('Консультация', 30)
  now = Number.NaN
  expectError(await book(meetingTypeId, '2026-12-22T07:00:00Z'), 500, 'INTERNAL_ERROR')
})
