export type BookingStart = number | { leapSecondAfter: number }

// UTC dates following a positive leap second, from IANA's public-domain leap-seconds.list
// (https://data.iana.org/time-zones/data/leap-seconds.list, expires 2027-06-28).
const leapSecondEffectiveDates = new Set([
  '1972-07-01', '1973-01-01', '1974-01-01', '1975-01-01', '1976-01-01',
  '1977-01-01', '1978-01-01', '1979-01-01', '1980-01-01', '1981-07-01',
  '1982-07-01', '1983-07-01', '1985-07-01', '1988-01-01', '1990-01-01',
  '1991-01-01', '1992-07-01', '1993-07-01', '1994-07-01', '1996-01-01',
  '1997-07-01', '1999-01-01', '2006-01-01', '2009-01-01', '2012-07-01',
  '2015-07-01', '2017-01-01',
])

// Called after schema validation of the RFC 3339 pattern and Gregorian date.
export function normalizeBookingStart(startAt: string): BookingStart | undefined {
  const timestamp = startAt.toUpperCase()
  const isLeapSecond = timestamp.slice(17, 19) === '60'
  const instant = Date.parse(isLeapSecond ? `${timestamp.slice(0, 17)}59${timestamp.slice(19)}` : timestamp)
  if (!Number.isFinite(instant)) return undefined
  if (!isLeapSecond) return instant

  const nextSecond = new Date((Math.floor(instant / 1000) + 1) * 1000).toISOString()
  if (nextSecond.slice(11) !== '00:00:00.000Z' || !leapSecondEffectiveDates.has(nextSecond.slice(0, 10))) {
    return undefined
  }

  // Keep the fractional offset within the leap second separate from ordinary timestamps.
  return { leapSecondAfter: instant }
}
