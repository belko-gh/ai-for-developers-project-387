import { buildApp } from './app.ts'

const serveFrontend = process.argv.includes('--serve-frontend')
const app = buildApp({ logger: true, serveFrontend })
const host = serveFrontend ? (process.env.HOST ?? '127.0.0.1') : '127.0.0.1'
const port = Number(process.env.PORT ?? 3000)

try {
  await app.listen({ host, port })
} catch (error) {
  app.log.error(error)
  process.exitCode = 1
}

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, () => {
    app.close().catch((error: unknown) => {
      app.log.error(error)
      process.exitCode = 1
    })
  })
}
