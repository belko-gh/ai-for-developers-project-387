import { fileURLToPath } from 'node:url'
import fastifyStatic from '@fastify/static'
import Fastify from 'fastify'
import { normalizeBookingStart } from './booking-instant.ts'
import { registerCalendarApi } from './calendar-api.ts'
import { createCalendarStore } from './calendar-store.ts'
import { bookingWindowDays, calendarTimeZone, getAvailableDays, getBookingInterval } from './calendar-time.ts'
import type { RouteHandlers } from './generated/fastify.gen.ts'
import type { Availability, AvailabilityDay } from './generated/types.gen.ts'

function hasExpectedWindowLength(days: AvailabilityDay[]): days is Availability['days'] {
  const expectedDays: Availability['days']['length'] = bookingWindowDays
  return days.length === expectedDays
}

export function buildApp({ logger = false, serveFrontend = false, now = Date.now } = {}) {
  const app = Fastify({ logger, ajv: { customOptions: { coerceTypes: false, removeAdditional: false, allErrors: true } } })
  const calendar = createCalendarStore()

  const serviceHandlers: RouteHandlers = {
    getHealth(_request, reply) {
      reply.code(200).send({ status: 'ok' })
    },
    createMeetingType(request, reply) {
      const { name, durationMinutes, description } = request.body
      const meetingType = calendar.createMeetingType({
        name: name.trim(),
        durationMinutes,
        ...(description?.trim() ? { description } : {}),
      })
      if (!meetingType) {
        reply.code(409).send({
          code: 'MEETING_TYPE_NAME_TAKEN',
          message: 'Тип встречи с таким названием уже существует.',
          fieldErrors: [{ field: 'name', message: 'Выберите другое название.' }],
        })
        return
      }

      reply.code(201).send(meetingType)
    },
    listMeetingTypes(_request, reply) {
      reply.code(200).send(calendar.listMeetingTypes())
    },
    getAvailability(request, reply) {
      const meetingType = calendar.findMeetingType(request.params.meetingTypeId.toLowerCase())
      if (!meetingType) {
        reply.code(404).send({
          code: 'MEETING_TYPE_NOT_FOUND',
          message: 'Тип встречи не найден.',
        })
        return
      }

      const days = getAvailableDays(meetingType.durationMinutes, now(), calendar.isOccupied)
      if (!hasExpectedWindowLength(days)) throw new Error('Unexpected booking window length')
      reply.code(200).send({ timeZone: calendarTimeZone, days })
    },
    createMeeting(request, reply) {
      const meetingTypeId = request.body.meetingTypeId.toLowerCase()
      const attemptId = request.body.attemptId.toLowerCase()
      const startAt = normalizeBookingStart(request.body.startAt)
      if (startAt === undefined) {
        reply.code(400).send({ code: 'INVALID_REQUEST', message: 'Некорректный запрос.' })
        return
      }
      const note = request.body.note?.trim() || undefined

      const attempt = calendar.matchAttempt(attemptId, meetingTypeId, startAt, note)
      if (attempt.status === 'replay') {
        reply.code(201).send(attempt.confirmation)
        return
      }
      if (attempt.status === 'mismatch') {
        reply.code(409).send({
          code: 'ATTEMPT_MISMATCH',
          message: 'Эта попытка уже использована для другого бронирования.',
        })
        return
      }

      const meetingType = calendar.findMeetingType(meetingTypeId)
      if (!meetingType) {
        reply.code(404).send({
          code: 'MEETING_TYPE_NOT_FOUND',
          message: 'Тип встречи не найден.',
        })
        return
      }

      const interval = getBookingInterval(startAt, meetingType.durationMinutes, now())
      if (!interval) {
        reply.code(422).send({
          code: 'SLOT_UNAVAILABLE',
          message: 'Выбранное время больше недоступно.',
        })
        return
      }

      const confirmation = calendar.bookMeeting(attemptId, meetingType, interval, note)
      if (!confirmation) {
        reply.code(409).send({ code: 'SLOT_TAKEN', message: 'Выбранный слот уже занят.' })
        return
      }

      reply.code(201).send(confirmation)
    },
    listUpcomingMeetings(_request, reply) {
      reply.code(200).send(calendar.listUpcomingMeetings(now()))
    },
  }

  registerCalendarApi(app, serviceHandlers)

  if (serveFrontend) {
    app.register(fastifyStatic, {
      root: fileURLToPath(new URL('../../frontend/dist/', import.meta.url)),
    })
    app.get('/booking', (_request, reply) => reply.sendFile('index.html'))
    app.get('/owner', (_request, reply) => reply.sendFile('index.html'))
  }

  return app
}
