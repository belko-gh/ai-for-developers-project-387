import { execFileSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { delimiter, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { expect, test } from 'vitest'

const scripts = fileURLToPath(new URL('../.github/scripts/', import.meta.url))
const repository = 'example/calendar'
const finding = {
  id: 'demo:sample-001',
  package: 'demo-audit-package',
  problem: 'Учебная находка.',
  action: 'Обновить вымышленную зависимость.',
}
const marker = `<!-- opencode-audit:${finding.id} -->`

function publish(issues, findings = [finding]) {
  const directory = mkdtempSync(join(tmpdir(), 'audit-publication-'))
  try {
    writeFileSync(join(directory, 'analysis.json'), JSON.stringify({ findings }))
    writeFileSync(join(directory, 'issues.json'), JSON.stringify([[], issues]))
    writeFileSync(join(directory, 'gh'), `#!/usr/bin/env bash
set -euo pipefail
case "$1 $2" in
  'api --paginate')
    [[ "$3" == --slurp && "$4" == "repos/$GITHUB_REPOSITORY/issues?state=all&per_page=100" ]]
    cat issues.json
    ;;
  'issue create')
    [[ "$7" == --body-file ]]
    node --input-type=module - "$8" >> published.jsonl <<'JS'
import { readFileSync } from 'node:fs'
const body = readFileSync(process.argv[2], 'utf8')
if ([...body].length > 65_536) throw new Error('Issue body exceeds 65,536 characters')
console.log(JSON.stringify(body))
JS
    ;;
  *) exit 1 ;;
esac
`, { mode: 0o700 })

    execFileSync('bash', [join(scripts, 'publish-audit-issues.sh')], {
      cwd: directory,
      env: {
        ...process.env,
        PATH: `${directory}${delimiter}${process.env.PATH}`,
        GH_TOKEN: '',
        GITHUB_REPOSITORY: repository,
        GITHUB_SERVER_URL: 'https://github.com',
        GITHUB_RUN_ID: '123',
        GITHUB_RUN_ATTEMPT: '1',
        AUDIT_MODE: 'demo',
      },
    })
    const bodies = join(directory, 'published.jsonl')
    return existsSync(bodies)
      ? readFileSync(bodies, 'utf8').trimEnd().split('\n').map(line => JSON.parse(line))
      : []
  } finally {
    rmSync(directory, { recursive: true, force: true })
  }
}

test('a matching marker in a user issue does not prevent publication', () => {
  const [body] = publish([{ state: 'open', user: { id: 12345 }, body: marker }])

  expect(body?.split('\n')[0]).toBe(marker)
})

test('a matching marker in a closed issue from github-actions prevents duplicates', () => {
  const bodies = publish([{
    state: 'closed',
    user: { id: 41898282 },
    body: `${marker}\r\n\r\nPrevious publication`,
  }])

  expect(bodies).toEqual([])
})

test('publishes model Markdown, HTML and URLs only as literal text', () => {
  const [body] = publish([], [{
    ...finding,
    problem: '# Заголовок\r\n\n[Ссылка](https://example.invalid/advice)',
    action: '```\r<img src="https://example.invalid/image">\rhttps://example.invalid @example',
  }])

  expect(body).toBe([
    marker,
    '',
    '**Учебная находка.** Отчёт синтетический; исправлять зависимость в проекте не требуется.',
    '',
    '**Приложение:** Календарь звонков',
    '',
    '**Проблема**',
    '',
    '    # Заголовок',
    '    ',
    '    [Ссылка](https://example.invalid/advice)',
    '',
    '**Предлагаемое действие**',
    '',
    '    ```',
    '    <img src="https://example.invalid/image">',
    '    https://example.invalid @example',
    '',
    `[Прогон аудита](https://github.com/${repository}/actions/runs/123/attempts/1)`,
    '',
  ].join('\n'))
})

test('bounds the full issue body and still publishes the next finding', () => {
  const longFinding = {
    ...finding,
    // The raw text fits, but the Markdown indentation makes the issue too large.
    problem: 'Длинное описание\r\nстрока\n' + 'я'.repeat(65_000) + '\nстрока'.repeat(60),
  }
  const nextFinding = {
    ...finding,
    id: 'demo:sample-002',
    problem: 'Вторая учебная находка.',
  }
  const bodies = publish([], [longFinding, nextFinding])

  expect(bodies).toHaveLength(2)
  expect([...bodies[0]].length).toBeLessThanOrEqual(65_536)
  expect(bodies[0].split('\n')[0]).toBe(marker)
  expect(bodies[0]).toContain('\n    Длинное описание\n    строка\n')
  expect(bodies[0]).toContain('\n    …\n')
  expect(bodies[0]).toContain(`\n    ${longFinding.action}\n`)
  expect(bodies[0]).toContain(`[Прогон аудита](https://github.com/${repository}/actions/runs/123/attempts/1)`)
  expect(bodies[1].split('\n')[0]).toBe(`<!-- opencode-audit:${nextFinding.id} -->`)
  expect(bodies[1]).toContain(`\n    ${nextFinding.problem}\n`)
  expect(bodies[1]).not.toContain('…')
})

test.each([
  ['real', '### Аудит npm'],
  ['demo', '### Учебный аудит npm'],
])('publishes the %s summary as literal text even without findings', (mode, heading) => {
  const analysis = {
    summary: '[Ссылка](https://example.invalid/advice)\r\n\n```\r<img src="https://example.invalid/image">\rhttps://example.invalid @example',
    findings: [],
  }
  const summary = execFileSync('jq', ['-L', scripts, '--arg', 'mode', mode, '-rf', join(scripts, 'audit-summary.jq')], {
    encoding: 'utf8',
    input: JSON.stringify(analysis),
  })

  expect(summary).toBe([
    heading,
    '',
    '    [Ссылка](https://example.invalid/advice)',
    '    ',
    '    ```',
    '    <img src="https://example.invalid/image">',
    '    https://example.invalid @example',
    '',
  ].join('\n'))
})
