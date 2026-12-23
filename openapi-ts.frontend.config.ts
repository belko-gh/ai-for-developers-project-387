import { defineConfig } from '@hey-api/openapi-ts'
import { resolve } from 'node:path'

export default defineConfig({
  input: resolve(process.env.OPENAPI_INPUT ?? 'api/openapi.yaml'),
  output: process.env.FRONTEND_SDK_OUTPUT ?? 'frontend/src/api/generated',
  plugins: ['@hey-api/typescript', '@hey-api/client-fetch', '@hey-api/sdk'],
})
