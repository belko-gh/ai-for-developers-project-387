import { fileURLToPath } from 'node:url'
import type { FastifyInstance, FastifyRequest } from 'fastify'
import openapiGlue from 'fastify-openapi-glue'
import type { RouteHandlers } from './generated/fastify.gen.ts'
import type { ApiError } from './generated/types.gen.ts'

const invalidRequest = { code: 'INVALID_REQUEST', message: 'Некорректный запрос.' } satisfies ApiError
const meetingTypeFieldMessages: ReadonlyMap<string, string> = new Map([
  ['name', 'Введите название длиной от 1 до 100 символов.'],
  ['durationMinutes', 'Введите целое число от 5 до 120, кратное 5.'],
  ['description', 'Введите описание длиной до 500 символов.'],
])
const readFailureMessages: ReadonlyMap<string, string> = new Map([
  ['listMeetingTypes', 'Не удалось загрузить каталог типов встреч.'],
  ['getAvailability', 'Не удалось загрузить свободные слоты.'],
  ['listUpcomingMeetings', 'Не удалось загрузить список встреч.'],
])

function meetingTypeFieldErrors({ validationError }: FastifyRequest) {
  const invalidFields = new Set<string>()
  for (const { instancePath, params } of validationError?.validation ?? []) {
    const field = params.missingProperty ?? params.additionalProperty ?? instancePath.slice(1)
    if (typeof field === 'string') invalidFields.add(field)
  }

  invalidFields.delete('')

  return [...invalidFields].map((field) => ({
    field,
    message: meetingTypeFieldMessages.get(field) ?? 'Недопустимое поле.',
  }))
}

export function registerCalendarApi(app: FastifyInstance, serviceHandlers: RouteHandlers) {
  app.addHook('onRoute', (route) => {
    const { schema } = route
    if (!schema || !('operationId' in schema) || typeof schema.operationId !== 'string') return

    const failureMessage = readFailureMessages.get(schema.operationId)
    if (failureMessage) {
      route.onRequest = async (_request, reply) => {
        reply.header('Cache-Control', 'no-store')
      }
      route.errorHandler = (error, request, reply) => {
        if (error.validation) return reply.code(400).send(invalidRequest)

        request.log.error({ err: error }, failureMessage)
        return reply.code(500).send({
          code: 'INTERNAL_ERROR',
          message: failureMessage,
        } satisfies ApiError)
      }
      return
    }

    const isMeetingType = schema.operationId === 'createMeetingType'
    if (!isMeetingType && schema.operationId !== 'createMeeting') return

    // For these flat objects, translate TypeSpec's OpenAPI 3.1 keyword to JSON Schema draft-07.
    const body = schema.body as {
      content: { 'application/json': { schema: Record<string, unknown> } }
    }
    const jsonSchema = body.content['application/json'].schema
    const { unevaluatedProperties, ...properties } = jsonSchema
    body.content['application/json'].schema = { ...properties, additionalProperties: unevaluatedProperties }

    route.onRequest = async (request, reply) => {
      if (request.mediaType !== 'application/json') {
        return reply.code(415).send({
          code: 'UNSUPPORTED_MEDIA_TYPE',
          message: 'Отправьте запрос в формате application/json.',
        } satisfies ApiError)
      }
    }

    if (isMeetingType) {
      route.attachValidation = true
      route.preHandler = async (request, reply) => {
        if (request.validationError) {
          const fieldErrors = meetingTypeFieldErrors(request)
          return reply.code(400).send(fieldErrors.length > 0 ? { ...invalidRequest, fieldErrors } : invalidRequest)
        }
      }
    }

    route.errorHandler = (error, request, reply) => {
      if (error.statusCode && error.statusCode < 500) return reply.code(400).send(invalidRequest)

      const message = isMeetingType ? 'Не удалось создать тип встречи.' : 'Не удалось создать встречу.'
      request.log.error({ err: error }, message)
      return reply.code(500).send({ code: 'INTERNAL_ERROR', message } satisfies ApiError)
    }
  })

  app.register(openapiGlue, {
    specification: fileURLToPath(new URL('../../api/openapi.yaml', import.meta.url)),
    serviceHandlers,
  })
}
