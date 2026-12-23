import type { Availability, MeetingType, Slot } from '../src/api/generated/types.gen.ts'

export const meetingType: MeetingType = {
  id: '4b8dc135-0a17-4f4f-8938-d6fae2ad86a5',
  name: 'Консультация',
  durationMinutes: 30,
}

export function availability(firstDate: string, slotsByDate: Record<string, Slot[]>): Availability {
  function dayAt(offset: number) {
    const day = new Date(`${firstDate}T00:00:00Z`)
    day.setUTCDate(day.getUTCDate() + offset)
    const date = day.toISOString().slice(0, 10)
    const weekday = day.getUTCDay()
    return { date, isWorkingDay: weekday >= 1 && weekday <= 5, slots: slotsByDate[date] ?? [] }
  }

  return {
    timeZone: 'Europe/Moscow',
    days: [
      dayAt(0), dayAt(1), dayAt(2), dayAt(3), dayAt(4), dayAt(5), dayAt(6),
      dayAt(7), dayAt(8), dayAt(9), dayAt(10), dayAt(11), dayAt(12), dayAt(13),
    ],
  }
}
