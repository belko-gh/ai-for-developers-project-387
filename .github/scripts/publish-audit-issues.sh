#!/usr/bin/env bash
set -euo pipefail

scripts=$(dirname -- "${BASH_SOURCE[0]}")

# API возвращает открытые и закрытые issues без задержек поискового индекса.
# Учитываем только issues от github-actions[bot] (ID 41898282).
gh api --paginate --slurp "repos/$GITHUB_REPOSITORY/issues?state=all&per_page=100" |
  jq -e '[.[][] | select(.user.id == 41898282 and (has("pull_request") | not))
    | (.body // "" | split("\n")[0] | rtrimstr("\r"))]' > existing-markers.json
jq -c '.findings[]' analysis.json > issue-findings.jsonl

run_url="$GITHUB_SERVER_URL/$GITHUB_REPOSITORY/actions/runs/$GITHUB_RUN_ID/attempts/$GITHUB_RUN_ATTEMPT"
printf -v footer '\n[Прогон аудита](%s)\n' "$run_url"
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

  printf -v header '%s\n\n' "$marker"
  if [[ "$AUDIT_MODE" == demo ]]; then
    header+=$'**Учебная находка.** Отчёт синтетический; исправлять зависимость в проекте не требуется.\n\n'
  fi
  header+=$'**Приложение:** Календарь звонков\n\n'
  jq -L "$scripts" -j --arg header "$header" --arg footer "$footer" '
    include "audit-markdown";

    def literal_block: [literal_lines + "\n"] | join("");
    def fit($limit):
      if length <= $limit then .
      else "\n    …\n" as $omission | .[:($limit - ($omission | length))] + $omission
      end;

    "**Проблема**\n\n" as $problem_heading
    | "\n**Предлагаемое действие**\n\n" as $action_heading
    | (65536 - (($header + $problem_heading + $action_heading + $footer) | length)) as $budget
    | (.action | literal_block) as $action
    # Делим место пополам, но отдаём полю остаток, если другое поле короче.
    | ([($budget / 2 | floor), ($budget - ($action | length))] | max) as $problem_limit
    | (.problem | literal_block | fit($problem_limit)) as $problem
    | $header + $problem_heading + $problem + $action_heading
      + ($action | fit($budget - ($problem | length))) + $footer
  ' <<< "$finding" > issue-body.md
  gh issue create --repo "$GITHUB_REPOSITORY" \
    --title "${prefix}npm audit: $package (${id##*:})" --body-file issue-body.md
done < issue-findings.jsonl
