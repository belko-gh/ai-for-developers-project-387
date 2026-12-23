# Календарь звонков

## Структура и команды

- `backend/` — Fastify и HTTP-тесты; `frontend/` — React/Vite;
  `api/` — контракт TypeSpec. Пакет npm общий, в корне.
- Команды установки, запуска, сборки и проверок описаны в README.md.
- Команды выполняй из корня репозитория.
- Линтер: `mise run lint`.
- Отдельный тест: `mise exec -- npm test -- backend/test/health.test.ts`.
- После изменений обязательно выполняй `mise run check`.

## Контракт API

- Изменяй `api/main.tsp`, затем выполняй `mise run generate`.
- Не редактируй вручную `api/openapi.yaml`, `backend/src/generated/`
  и `frontend/src/api/generated/`.
- Fastify регистрирует маршруты из OpenAPI через fastify-openapi-glue.
  Имена обработчиков соответствуют operationId.
- Hey API 0.99.0 несовместим с TypeScript 7.1.2.
  При обновлении проверяй генерацию, а не только компиляцию.

## Правила проекта

- Используй расширение `.ts` в относительных импортах backend.
- Dev-порты оставляй на loopback. Удалённый доступ — через SSH-туннель.
- Не изменяй, не удаляй и не переименовывай `.github/workflows/hexlet-check.yml`.
- Используй Conventional Commits: `type(scope): description`, где scope необязателен.
- В теле каждого коммита реализации указывай связанные тикеты GitHub:
  `Refs: #14` или `Refs: #14, #16`.

## Agent skills

### Issue tracker

Задачи ведём в GitHub Issues. Перед работой с ними прочитай `docs/agents/issue-tracker.md`.

### Triage labels

Для triage используем стандартные метки. Перед назначением меток прочитай `docs/agents/triage-labels.md`.

### Domain docs

Один доменный контекст (`single-context`). Перед работой с доменом прочитай `docs/agents/domain.md`.
