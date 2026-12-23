import { buildApp } from '../../backend/dist/app.js'
import { fixedNow } from './fixed-time.ts'

const app = buildApp({ serveFrontend: true, now: () => fixedNow })
await app.listen({ host: '127.0.0.1', port: 3000 })
