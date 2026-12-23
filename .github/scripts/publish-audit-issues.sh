#!/usr/bin/env bash
set -euo pipefail

# API возвращает открытые и закрытые issues без задержек поискового индекса.
# Учитываем только issues от github-actions[bot] (ID 41898282).
gh api --paginate --slurp "repos/$GITHUB_REPOSITORY/issues?state=all&per_page=100" |
  jq -e '[.[][] | select(.user.id == 41898282 and (has("pull_request") | not))
    | (.body // "" | split("\n")[0] | rtrimstr("\r"))]' > existing-markers.json
jq -c '.findings[]' analysis.json > issue-findings.jsonl

run_url="$GITHUB_SERVER_URL/$GITHUB_REPOSITORY/actions/runs/$GITHUB_RUN_ID/attempts/$GITHUB_RUN_ATTEMPT"
prefix=
if [[ "$AUDIT_MODE" == demo ]]; then
  prefix='[УЧЕБНОЕ] '
fi

while IFS= read -r finding; do
  id=$(jq -r '.id' <<< "$finding")
  package=$(jq -r '.package' <<< "$finding")
  marker="<!-- opencode-audit:$id -->"
  if jq -e --arg marker "$marker" 'index($marker) != null' existing-markers.json > /dev/null; then
    printf 'Issue already exists for %s.\n' "$id"
    continue
  fi

  {
    printf '%s\n\n' "$marker"
    if [[ "$AUDIT_MODE" == demo ]]; then
      printf '**Учебная находка.** Отчёт синтетический; исправлять зависимость в проекте не требуется.\n\n'
    fi
    printf '**Приложение:** Календарь звонков\n\n'
    # Четыре пробела на каждой строке создают блок кода без Markdown и автоссылок.
    jq -r '
      def literal_lines: gsub("\r\n?"; "\n") | split("\n")[] | "    " + .;
      "**Проблема**\n", (.problem | literal_lines),
      "\n**Предлагаемое действие**\n", (.action | literal_lines)
    ' <<< "$finding"
    printf '\n[Прогон аудита](%s)\n' "$run_url"
  } > issue-body.md
  gh issue create --repo "$GITHUB_REPOSITORY" \
    --title "${prefix}npm audit: $package (${id##*:})" --body-file issue-body.md
done < issue-findings.jsonl
