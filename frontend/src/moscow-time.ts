const timeZone = 'Europe/Moscow'

const calendarDateFormat = new Intl.DateTimeFormat('ru-RU', {
  dateStyle: 'long',
  timeZone: 'UTC',
})
const moscowDateFormat = new Intl.DateTimeFormat('ru-RU', {
  dateStyle: 'long',
  timeZone,
})
const moscowTimeFormat = new Intl.DateTimeFormat('ru-RU', {
  timeZone,
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
})
const moscowClock = new Intl.DateTimeFormat('en-GB', {
  timeZone,
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23',
})

export function formatCalendarDate(date: string) {
  return calendarDateFormat.format(Date.parse(`${date}T00:00:00Z`))
}

export function formatMoscowDate(instant: string) {
  return moscowDateFormat.format(Date.parse(instant))
}

export function formatMoscowInterval(startAt: string, endAt: string) {
  return `${moscowTimeFormat.format(Date.parse(startAt))}–${moscowTimeFormat.format(Date.parse(endAt))}`
}

export function millisecondsUntilMoscowMidnight(now: number) {
  const [hours, minutes, seconds] = moscowClock.format(now).split(':').map(Number)
  const secondsUntilMidnight = ((24 - hours) * 60 - minutes) * 60 - seconds
  return secondsUntilMidnight * 1000 - now % 1000
}
