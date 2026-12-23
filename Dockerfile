FROM node:24.24.0-bookworm-slim@sha256:57701ab7c5e907b8a28c043c4ae5dad66156fc2016bc05602f07d688cf2c0202 AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY backend/ backend/
COPY frontend/ frontend/
RUN npm run build

FROM node:24.24.0-bookworm-slim@sha256:57701ab7c5e907b8a28c043c4ae5dad66156fc2016bc05602f07d688cf2c0202
WORKDIR /app
ENV NODE_ENV=production HOST=0.0.0.0
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY --from=build /app/backend/dist/ backend/dist/
COPY --from=build /app/frontend/dist/ frontend/dist/
COPY api/openapi.yaml api/openapi.yaml
USER node
EXPOSE 3000
CMD ["node", "backend/dist/server.js", "--serve-frontend"]
