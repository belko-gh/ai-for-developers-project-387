# Календарь звонков (продолжение)

[![hexlet-check](https://github.com/belko-gh/ai-for-developers-project-387/actions/workflows/hexlet-check.yml/badge.svg)](https://github.com/belko-gh/ai-for-developers-project-387/actions)

Интегрируйте работу агентов в GitHub проект

Учебный проект Хекслета: https://ru.hexlet.io/programs/ai-for-developers

Как это должно работать: https://files.hexlet.app/a/2ipc5m

## О приложении

«Календарь звонков» — упрощённый сервис бронирования встреч по мотивам
[cal.com](https://cal.com), разработанный совместно с ИИ в учебном проекте
№386. В этот репозиторий перенесена версия
[`v0.1.0`](https://github.com/belko-gh/ai-for-developers-project-386/releases/tag/v0.1.0)
в состоянии на коммит
[`bc7ad13`](https://github.com/belko-gh/ai-for-developers-project-386/commit/bc7ad13).

Публичное демо проекта №386 на Render:
<https://ai-for-developers-project-386-jdhq.onrender.com>.

### Пользовательский сценарий

1. Владелец календаря создаёт тип встречи: задаёт название, продолжительность
   и, при необходимости, описание.
2. Гость открывает каталог и выбирает тип встречи.
3. Гость выбирает дату и свободный слот в календаре на ближайшие 14 дней.
4. Гость подтверждает бронирование без имени и контактов, и сервис сохраняет
   встречу.
5. Владелец видит запись в едином списке предстоящих встреч всех типов.

В сервисе один заранее заданный владелец календаря. Рабочие часы —
с понедельника по пятницу, с 09:00 до 18:00 по Москве. Окно бронирования
начинается сегодня, старты слотов идут с шагом в 5 минут, а длительность
слота равна длительности выбранного типа встречи. Встречи могут примыкать
друг к другу, но не могут пересекаться, в том числе при конкурентных запросах
и при бронировании встреч разных типов.

### Ограничения

- Нет авторизации, регистрации, личных кабинетов, интеграций с внешними
  календарями и уведомлений.
- Типы встреч, подтверждённые встречи и результаты успешных попыток
  бронирования хранятся в памяти одного процесса Fastify и теряются при
  перезапуске. 14-дневное окно ограничивает выбор даты; сохранённые встречи
  автоматически не удаляются.

## Задачи и решения

Задачи продолжения ведутся в
[GitHub Issues проекта №387](https://github.com/belko-gh/ai-for-developers-project-387/issues).

Материалы исходного проекта №386:

- [Спецификация бронирования #13](https://github.com/belko-gh/ai-for-developers-project-386/issues/13)
  и [карта решений #1](https://github.com/belko-gh/ai-for-developers-project-386/issues/1).
- Пользовательские сценарии: [страницы и роли #2](https://github.com/belko-gh/ai-for-developers-project-386/issues/2#issuecomment-7894364182),
  [типы встреч и каталог #3](https://github.com/belko-gh/ai-for-developers-project-386/issues/3#issuecomment-7894442477),
  [свободные слоты #4](https://github.com/belko-gh/ai-for-developers-project-386/issues/4#issuecomment-7943599455),
  [хранение и пересечения #5](https://github.com/belko-gh/ai-for-developers-project-386/issues/5#issuecomment-7944265538),
  [подтверждение #6](https://github.com/belko-gh/ai-for-developers-project-386/issues/6#issuecomment-7950838066),
  [предстоящие встречи #7](https://github.com/belko-gh/ai-for-developers-project-386/issues/7#issuecomment-7951479681).
- Контракт и поставка: [API #8](https://github.com/belko-gh/ai-for-developers-project-386/issues/8#issuecomment-7952509933),
  [проверки #9](https://github.com/belko-gh/ai-for-developers-project-386/issues/9#issuecomment-7953755397),
  [первая функция #10](https://github.com/belko-gh/ai-for-developers-project-386/issues/10#issuecomment-7953941664),
  [настройка release-please #11](https://github.com/belko-gh/ai-for-developers-project-386/issues/11#issuecomment-7894259217),
  [приёмка первого выпуска #12](https://github.com/belko-gh/ai-for-developers-project-386/issues/12#issuecomment-7954181788).
- Перенесённые [архитектурные решения](docs/adr/) и [журнал изменений](CHANGELOG.md).

## Стек

- Node.js 24 LTS, npm, TypeScript, Fastify.
- React, Vite и Mantine.
- TypeSpec → OpenAPI → Hey API: клиентский Fetch SDK и типы обработчиков.
  Fastify регистрирует маршруты из OpenAPI через `fastify-openapi-glue`.
- Vitest, Playwright, Oxlint, mise, hk, Pitchfork и GitHub Actions.

## Установка

Установите [mise](https://mise.jdx.dev/installing-mise.html) версии `2026.12.13`
или новее. Для локального запуска переменные окружения не нужны.

```bash
git clone https://github.com/belko-gh/ai-for-developers-project-387.git
cd ai-for-developers-project-387
mise trust
mise install --locked
mise run setup:browser
mise exec -- hk install --mise
```

`mise run setup:browser` устанавливает npm-зависимости из `package-lock.json`,
совместимый с этой версией Playwright Chromium и его системные библиотеки.
На Linux для установки системных пакетов нужны права `sudo`. Запускайте задачу
от своего пользователя, чтобы Chromium установился в его кеш Playwright.

## Использование

<!-- Добавьте примеры запуска и запись asciinema — именно это смотрит работодатель -->

### Разработка

```bash
mise run dev
mise daemons status
curl -fsS http://127.0.0.1:5173/api/health
```

Pitchfork запускает Vite на `127.0.0.1:5173` и Fastify на `127.0.0.1:3000`.
Откройте `http://127.0.0.1:5173`. Ссылка «Управление календарём» ведёт на
`/owner`, где в открытом учебном режиме любой посетитель может создать тип
встречи и посмотреть список предстоящих встреч. Ссылка «Записаться на звонок»
ведёт в каталог типов встреч `/booking`.

Запросы к `/api` Vite передаёт Fastify. Логи доступны через
`mise daemons logs backend` и `mise daemons logs frontend`. Для остановки
серверов разработки выполните `mise daemons stop`.

Если приложение запущено на удалённой машине, выполните на своей машине
`ssh -N -L 127.0.0.1:5173:127.0.0.1:5173 user@host` и откройте тот же URL.

### Контракт и проверки

После правки `api/main.tsp` выполните `mise run generate`. Генерация обновляет
`api/openapi.yaml`, `frontend/src/api/generated/` и `backend/src/generated/`.
Эти файлы хранятся в репозитории и обновляются только генератором.

```bash
mise run check
```

Команда проверяет актуальность сгенерированных файлов и запускает линтер,
проверку типов, сборку, HTTP-тесты и браузерные тесты Playwright. Освободите
порты `5173` и `3000`: браузерные тесты сами запускают Vite и собранный Fastify.
При обновлении Playwright или ошибке `Executable doesn't exist` повторите
`mise run setup:browser`. GitHub Actions использует ту же задачу установки.

Для отдельных прогонов используйте `mise run test` (HTTP-тесты) и
`mise run test:e2e` (браузерные тесты). `pre-commit` проверяет подготовленные
файлы, `pre-push` и workflow [`check`](.github/workflows/check.yml) запускают
полную проверку.

В PR независимо от OpenCode запускается
[`browser-check`](.github/workflows/browser-check.yml). Он делает checkout
точного head SHA из события PR и запускает существующие тесты Playwright.
В артефакте `browser-check-<sha>-attempt-<n>` доступны `result.json`
с ожидаемым и фактическим SHA и итогом проверки, JSON-отчёт Playwright
и trace-файлы, если Playwright успел их записать. Trace можно открыть
командой `mise exec -- playwright show-trace <путь-к-trace.zip>`.

### Сборка и запуск

```bash
mise run build
mise run start
```

Fastify отдаёт страницу и API на `http://127.0.0.1:3000`. Остановите
серверы разработки перед запуском: Fastify использует тот же порт.

Для запуска в Docker:

```bash
docker build -t call-calendar .
docker run --rm -p 127.0.0.1:3000:3000 call-calendar
```

При удалённом запуске пробросьте порт `3000` через SSH по тому же принципу,
что и порт `5173`.

### Агент OpenCode в GitHub

Workflow [`opencode.yml`](.github/workflows/opencode.yml) запускает агента с
моделью `openai/gpt-6.2-sol`. Агент читает обсуждение, отвечает
на вопросы по проекту и по запросу вносит изменения: открывает PR из issue
или обновляет ветку существующего PR.

Чтобы вызвать агента, оставьте новый комментарий с командой `/oc` или
`/opencode` и текстом задачи, например: `/oc Проверь, почему упали тесты`.
GitHub запускает workflow по двум событиям с типом `created`:

- `issue_comment` — комментарий в issue или в общем обсуждении PR.
- `pull_request_review_comment` — комментарий к строке кода в PR.

Вызвать агента может только владелец репозитория `belko-gh`. Комментарии
ботов игнорируются, а PR из форков отсекаются до checkout. Агенту отводится
7 минут; запуски по одному issue или PR не выполняются одновременно.

На каждый PR доступно два интерактивных запуска OpenCode за всё время PR,
включая новые коммиты и повторные запуски Actions (`run_attempt`). История
Actions учитывает попытки, в которых начался шаг агента, в том числе
отменённые и завершившиеся по тайм-ауту. После исчерпания лимита модель
не вызывается. Отдельное авторевью и команды в issue в этот лимит не входят.

Все workflow OpenCode используют `openai/gpt-6.2-sol` через ChatGPT Plus.
В **Settings → Secrets and variables → Actions** секрет
`OPENCODE_OPENAI_AUTH_B64` содержит результат `opencode auth export openai`,
закодированный в base64. После установки CLI каждый workflow декодирует
секрет во временный файл, импортирует его через `opencode auth import`
и удаляет файл. `AGENT_GITHUB_TOKEN` используется для push и создания PR.
Автоматический `GITHUB_TOKEN` используется для комментариев, работы с issue
и чтения истории Actions.

Ответ агента появляется в общем обсуждении того же issue или PR, даже если
команда была оставлена у строки кода. Для PR workflow публикует статус
«нужен человек», причину (`limit_exhausted`, `timeout`, `infra` или
`agent_failed`), последний доступный SHA и ссылку на логи конкретной попытки.
Запуски доступны в [Actions → opencode](https://github.com/belko-gh/ai-for-developers-project-387/actions/workflows/opencode.yml).

#### Восстановление авторизации OpenAI

Если в логах OpenCode виден отказ в обновлении OAuth-токена после истечения
срока действия или ротации, обновите `OPENCODE_OPENAI_AUTH_B64`. Каждый запуск
заново импортирует содержимое секрета: токены, обновлённые на временном runner,
не сохраняются в GitHub.

1. На своей машине выполните `opencode auth login openai`, выберите вход через
   ChatGPT и завершите авторизацию в браузере.
2. Из Bash, где `gh` авторизован с правом записи секретов репозитория,
   экспортируйте свежую авторизацию и замените общий секрет workflow OpenCode:

   ```bash
   (
     set -euo pipefail
     auth_b64=$(opencode auth export openai | base64 | tr -d '\n')
     test -n "$auth_b64"
     printf '%s' "$auth_b64" | gh secret set OPENCODE_OPENAI_AUTH_B64 \
       --repo belko-gh/ai-for-developers-project-387
   )
   ```

   Base64 не скрывает токены: не публикуйте экспорт или его кодированное
   значение в логах, коммитах и комментариях.
3. Оставьте новый комментарий `/oc` с простым вопросом о проекте в issue
   и убедитесь, что агент ответил и соответствующий запуск в Actions
   завершился успешно.

### Авторевью PR

При открытии PR и при новых коммитах
[`opencode-review`](.github/workflows/opencode-review.yml) сверяет diff со
спецификацией бронирования, связанными тикетами, согласованными решениями и
проверками CI по [критериям ревью](REVIEW.md). В
[шаблоне PR](.github/pull_request_template.md) укажите ссылки на эти материалы,
результаты проверок, риск и способ отката. Для коммитов реализации действует
правило [Conventional Commits и `Refs:`](AGENTS.md).

Авторевью работает для веток этого репозитория, если автор и инициатор
события доверенные. По умолчанию это `belko-gh`; список задаётся переменной
Actions `AGENT_USERS` как JSON-массив логинов. Ревьюер получает
собранные материалы без доступа к shell и токену GitHub; отдельный шаг
публикует комментарий с `GITHUB_TOKEN`. При обновлении PR устаревший запуск
отменяется.

### Автотриаж новых issue

Workflow [`opencode-triage.yml`](.github/workflows/opencode-triage.yml)
автоматически разбирает новые issue от `belko-gh` при открытии. Issue от ботов,
других авторов и с метками [`ready-for-agent` или `ready-for-human`](docs/agents/triage-labels.md)
пропускаются. На разбор отводится до 10 минут; запуски по одному issue
не выполняются одновременно.

Агент сверяет обращение с текущим поведением приложения и готовит
комментарий: краткое резюме, предлагаемая метка, следующий шаг и уточняющие
вопросы. Workflow публикует его от имени GitHub Actions с помощью
`GITHUB_TOKEN`. Агент работает в режиме чтения; код и метки не меняются.
Логи доступны в [Actions → opencode-triage](https://github.com/belko-gh/ai-for-developers-project-387/actions/workflows/opencode-triage.yml).

### Шаг 05. Регулярный аудит зависимостей

Workflow [`opencode-audit`](.github/workflows/opencode-audit.yml) запускается
ежедневно в 03:17 UTC. Он проверяет общий `package-lock.json` через
`npm audit --json`, включая зависимости разработки, и передаёт отчёт OpenCode.
Одновременно выполняется не больше одного аудита; лимит прогона — 10 минут.

Чтобы запустить проверку вручную, откройте
[Actions → opencode-audit](https://github.com/belko-gh/ai-for-developers-project-387/actions/workflows/opencode-audit.yml)
и нажмите **Run workflow**. По умолчанию запускается реальный аудит.
Для демонстрации включите `demo`: вместо `npm audit` workflow подставит
синтетический отчёт с одной фиксированной находкой. Анализ OpenCode и
публикация проходят тем же путём; учебный issue помечается `[УЧЕБНОЕ]`.

На странице прогона в **Summary** доступна сводка OpenCode, даже если находок
нет. В **Artifacts** на 7 дней сохраняются исходный отчёт `npm-audit.json`,
stderr и код выхода (`npm-audit-…`), а также вывод OpenCode (`opencode-audit-…`).
Артефакт с исходным отчётом загружается до анализа; отчёты не коммитятся.

Для каждой новой находки workflow создаёт отдельный issue с описанием проблемы,
предлагаемым действием и ссылкой на прогон. Перед созданием он ищет стабильный
маркер в открытых и закрытых issues от `github-actions[bot]`. Для реальных
находок идентификатор состоит из имени пакета и номера `source` в отчёте npm;
учебная находка использует отдельный фиксированный ID `demo:sample-001`.
Если маркер уже есть, новый issue не создаётся.

Подтверждённые результаты шага ([PR #12](https://github.com/belko-gh/ai-for-developers-project-387/pull/12)):

- [Реальный аудит](https://github.com/belko-gh/ai-for-developers-project-387/actions/runs/51410796898) —
  уязвимостей не обнаружено.
- [Учебный аудит](https://github.com/belko-gh/ai-for-developers-project-387/actions/runs/51411488561) —
  создан [issue #13](https://github.com/belko-gh/ai-for-developers-project-387/issues/13).
- [Повторный учебный аудит](https://github.com/belko-gh/ai-for-developers-project-387/actions/runs/51411824743) —
  найдена существующая запись, дубль не создан.

#### Личные выводы

- Регулярный аудит позволяет обнаруживать уязвимости в зависимостях без моего
  участия: проверку не нужно запускать вручную.
- Дедупликация необходима, чтобы повторные прогоны не засоряли список задач
  одинаковыми issues.
- Учебный режим позволяет мне проверить весь путь от отчёта до создания issue,
  даже когда реальных уязвимостей нет.
- Ограниченные права агента защищают конфигурацию CI/CD от автоматических
  изменений.
- При разборе замечаний автоматического ревью я оцениваю вероятность и
  последствия проблемы, чтобы не тратить время на маловероятные сценарии
  с незначительным эффектом.

### Подключение Render MCP в OpenCode

Сервер `render` уже настроен в корневом [`opencode.json`](opencode.json).
OpenCode подставляет значение `RENDER_API_KEY` в заголовок `Authorization`
при подключении к `https://mcp.render.com/mcp`.

1. Создайте API-ключ в [настройках Render](https://dashboard.render.com/u/settings?add-api-key).
2. Откройте Bash в корне репозитория и введите ключ при запросе. Ввод не
   отображается, а ключ не нужно записывать в `opencode.json` или другие
   файлы проекта.

   ```bash
   read -rs -p 'Render API key: ' RENDER_API_KEY
   export RENDER_API_KEY
   ```

3. В том же терминале выполните `opencode mcp list` и убедитесь, что у
   `render` статус `connected`. Затем запустите `opencode` из этого же
   терминала.

---

<details>
<summary>Автоматические тесты Хекслета</summary>

Тесты запускаются на каждый коммит. За запуск отвечает файл `.github/workflows/hexlet-check.yml` — не удаляйте и не переименовывайте ни его, ни репозиторий.

</details>

## О Хекслете

[Хекслет](https://ru.hexlet.io/) — школа программирования: авторские программы обучения с практикой, поддержкой наставников и реальными проектами, которые остаются в резюме. Этот репозиторий — один из таких проектов.
