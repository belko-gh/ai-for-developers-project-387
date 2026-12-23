# Issue tracker: GitHub

Задачи и спецификации ведём в
[GitHub Issues проекта №387](https://github.com/belko-gh/ai-for-developers-project-387/issues).
Используй `gh` из корня репозитория. Перед первой записью проверь цель:
`gh repo view --json nameWithOwner` должен вернуть `belko-gh/ai-for-developers-project-387`.

Исходная [спецификация #13](https://github.com/belko-gh/ai-for-developers-project-386/issues/13)
и [карта решений #1](https://github.com/belko-gh/ai-for-developers-project-386/issues/1)
остаются в проекте №386. Ссылки на связанные решения собраны в разделе
[«Задачи и решения»](../../README.md#задачи-и-решения).

## Задачи

- Создай или опубликуй задачу: `gh issue create --title "..." --body "..."`.
  Для многострочного описания используй heredoc.
- Прочитай задачу: `gh issue view <n> --json number,title,body,labels,comments`.
- Найди задачи: `gh issue list --state open`; при необходимости добавь `--label`.
- Оставь комментарий: `gh issue comment <n> --body "..."`.
- Измени метки: `gh issue edit <n> --add-label "..."` или `--remove-label "..."`.
- Перед закрытием оставь комментарий с причиной, затем выполни `gh issue close <n>`.

## Подзадачи и зависимости

- Подзадача: `gh issue create --parent <parent> ...` или
  `gh issue edit <parent> --add-sub-issue <child>`. Если вложенность недоступна,
  укажи `Part of #<parent>` в описании подзадачи.
- Зависимость: `gh issue create --blocked-by <n>,<n> ...` или
  `gh issue edit <child> --add-blocked-by <blocker>`. Если зависимости
  недоступны, укажи `Blocked by: #<n>, #<n>` в начале описания.
- Задача разблокирована, когда закрыты все её блокеры. Число открытых
  блокеров возвращает `gh api repos/{owner}/{repo}/issues/<n> --jq .issue_dependencies_summary.blocked_by`.

## Pull requests as a triage surface

**PRs as a request surface: no.**

## Wayfinder

- Карта — задача с меткой `wayfinder:map`. Рабочие задачи — её подзадачи
  с метками `wayfinder:research`, `wayfinder:prototype`, `wayfinder:grilling`
  или `wayfinder:task`. Если подзадачи недоступны, веди список в теле карты.
- Выбери первую открытую подзадачу без исполнителя и открытых блокеров
  в порядке карты. Назначь её себе: `gh issue edit <n> --add-assignee @me`.
- По завершении оставь ответ в комментарии, закрой задачу и добавь
  краткий итог со ссылкой в раздел карты `Decisions so far`.
