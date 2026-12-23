import { defineConfig } from '@hey-api/openapi-ts'
import { resolve } from 'node:path'

export default defineConfig({
  input: resolve(process.env.OPENAPI_INPUT ?? 'api/openapi.yaml'),
  output: {
    path: process.env.BACKEND_API_OUTPUT ?? 'backend/src/generated',
    module: { extension: '.ts' },
  },
  plugins: ['@hey-api/typescript', 'fastify'],
})
