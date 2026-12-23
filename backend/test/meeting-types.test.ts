import { afterEach, beforeEach, expect, test } from 'vitest'
import { buildApp } from '../src/app.ts'

let app: ReturnType<typeof buildApp>

beforeEach(() => {
  app = buildApp({ now: () => Date.parse('2026-12-22T06:00:00Z') })
})

afterEach(async () => {
  await app.close()
})

function createMeetingType(payload: object | string) {
  return app.inject({ method: 'POST', url: '/api/meeting-types', payload })
}

test('creates a meeting type with a server-generated UUID and a trimmed name', async () => {
  const response = await createMeetingType({
    name: ' \tКонсультация\n',
    durationMinutes: 5,
    description: '  Вводный звонок\n',
  })

  expect(response.statusCode).toBe(201)
  expect(response.json()).toEqual({
    id: expect.stringMatching(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/),
    name: 'Консультация',
    durationMinutes: 5,
    description: '  Вводный звонок\n',
  })
})

test.each([
  ['1 character', 'Я'],
  ['100 Unicode characters', '🙂'.repeat(100)],
])('accepts a name with %s after trimming', async (_label, name) => {
  const response = await createMeetingType({ name: `\u00a0${name}\t`, durationMinutes: 30 })

  expect(response.statusCode).toBe(201)
  expect(response.json()).toMatchObject({ name })
})

test.each([
  ['whitespace-only name', { name: ' \t ' }, 'name'],
  ['overlong name', { name: 'я'.repeat(101) }, 'name'],
  ['non-string name', { name: 123 }, 'name'],
  ['null name', { name: null }, 'name'],
  ['duration as a numeric string', { durationMinutes: '30' }, 'durationMinutes'],
  ['non-integer duration', { durationMinutes: 5.5 }, 'durationMinutes'],
  ['duration below 5', { durationMinutes: 0 }, 'durationMinutes'],
  ['duration above 120', { durationMinutes: 125 }, 'durationMinutes'],
  ['duration not divisible by 5', { durationMinutes: 31 }, 'durationMinutes'],
  ['null duration', { durationMinutes: null }, 'durationMinutes'],
  ['overlong description', { description: 'я'.repeat(501) }, 'description'],
  ['non-string description', { description: false }, 'description'],
  ['null description', { description: null }, 'description'],
  ['extra field', { extra: 'unexpected' }, 'extra'],
])('rejects %s with a field error', async (_label, fields, field) => {
  const response = await createMeetingType({ name: 'Консультация', durationMinutes: 30, ...fields })

  expect(response.statusCode).toBe(400)
  expect(response.json()).toMatchObject({
    code: 'INVALID_REQUEST',
    fieldErrors: [{ field, message: expect.any(String) }],
  })
})

test('returns one error for each invalid field in a single submission', async () => {
  const response = await createMeetingType({ name: ' \t ', durationMinutes: 3, description: 'я'.repeat(501) })

  expect(response.statusCode).toBe(400)
  expect(response.json()).toMatchObject({
    code: 'INVALID_REQUEST',
    fieldErrors: expect.arrayContaining([
      { field: 'name', message: expect.any(String) },
      { field: 'durationMinutes', message: expect.any(String) },
      { field: 'description', message: expect.any(String) },
    ]),
  })
  expect(response.json().fieldErrors).toHaveLength(3)
})

test.each([
  ['name', { durationMinutes: 30 }],
  ['durationMinutes', { name: 'Консультация' }],
] as const)('rejects a request without the required field %s', async (field, payload) => {
  const response = await createMeetingType(payload)

  expect(response.statusCode).toBe(400)
  expect(response.json()).toMatchObject({
    code: 'INVALID_REQUEST',
    fieldErrors: [{ field, message: expect.any(String) }],
  })
})

test.each(['{', 'null', '[]', ''])('rejects the invalid request body %j', async (payload) => {
  const response = await app.inject({
    method: 'POST',
    url: '/api/meeting-types',
    headers: { 'content-type': 'application/json' },
    payload,
  })

  expect(response.statusCode).toBe(400)
  expect(response.json()).toMatchObject({ code: 'INVALID_REQUEST', message: expect.any(String) })
})

test.each(['text/plain', 'application/xml', undefined])('rejects Content-Type %s', async (contentType) => {
  const response = await app.inject({
    method: 'POST',
    url: '/api/meeting-types',
    headers: contentType ? { 'content-type': contentType } : {},
    payload: '{"name":"Консультация","durationMinutes":30}',
  })

  expect(response.statusCode).toBe(415)
  expect(response.json()).toMatchObject({ code: 'UNSUPPORTED_MEDIA_TYPE', message: expect.any(String) })
})

test('rejects a name already saved in the same calendar after trimming and ignoring case', async () => {
  const first = await createMeetingType({ name: 'Консультация', durationMinutes: 30 })
  expect(first.statusCode).toBe(201)

  const duplicate = await createMeetingType({ name: ' консультация ', durationMinutes: 45 })

  expect(duplicate.statusCode).toBe(409)
  expect(duplicate.json()).toMatchObject({
    code: 'MEETING_TYPE_NAME_TAKEN',
    fieldErrors: [{ field: 'name', message: expect.any(String) }],
  })
})

test.each([
  ['omitted', {}],
  ['blank', { description: ' \t \n' }],
])('excludes the %s description at the 120-minute limit', async (_label, optionalFields) => {
  const response = await createMeetingType({
    name: 'Планирование',
    durationMinutes: 120,
    ...optionalFields,
  })

  expect(response.statusCode).toBe(201)
  expect(response.json()).toEqual({
    id: expect.any(String),
    name: 'Планирование',
    durationMinutes: 120,
  })
})

test('lists saved meeting types in creation order and disables caching', async () => {
  const empty = await app.inject({ method: 'GET', url: '/api/meeting-types' })

  expect(empty.statusCode).toBe(200)
  expect(empty.headers['cache-control']).toBe('no-store')
  expect(empty.json()).toEqual([])

  const first = await createMeetingType({
    name: 'Планирование',
    durationMinutes: 30,
    description: 'Обсудить план работы',
  })
  const second = await createMeetingType({ name: 'Консультация', durationMinutes: 15 })
  expect(first.statusCode).toBe(201)
  expect(second.statusCode).toBe(201)

  const catalog = await app.inject({ method: 'GET', url: '/api/meeting-types' })

  expect(catalog.statusCode).toBe(200)
  expect(catalog.headers['cache-control']).toBe('no-store')
  expect(catalog.json()).toEqual([first.json(), second.json()])
})
