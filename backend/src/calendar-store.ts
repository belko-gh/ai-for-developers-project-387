import { randomUUID } from 'node:crypto'
import type { BookingStart } from './booking-instant.ts'
import { formatUtcInstant, type Interval } from './calendar-time.ts'
import type { BookingConfirmation, MeetingType, UpcomingMeeting } from './generated/types.gen.ts'

type Meeting = Interval & { meetingTypeId: string; note?: string }
type SuccessfulAttempt = { meeting: Meeting; confirmation: BookingConfirmation }

type AttemptMatch =
  | { status: 'new' | 'mismatch' }
  | { status: 'replay'; confirmation: BookingConfirmation }

export function createCalendarStore() {
  const meetingTypes = new Map<string, MeetingType>()
  const meetingTypeNames = new Set<string>()
  const successfulAttempts = new Map<string, SuccessfulAttempt>()

  function isOccupied({ startAt, endAt }: Interval) {
    for (const { meeting } of successfulAttempts.values()) {
      if (startAt < meeting.endAt && meeting.startAt < endAt) return true
    }
    return false
  }

  return {
    isOccupied,
    createMeetingType(fields: Omit<MeetingType, 'id'>) {
      const nameKey = fields.name.toLowerCase()
      if (meetingTypeNames.has(nameKey)) return undefined

      const meetingType = { id: randomUUID(), ...fields }
      meetingTypeNames.add(nameKey)
      meetingTypes.set(meetingType.id, meetingType)
      return meetingType
    },
    listMeetingTypes() {
      return [...meetingTypes.values()]
    },
    findMeetingType(id: string) {
      return meetingTypes.get(id)
    },
    matchAttempt(attemptId: string, meetingTypeId: string, startAt: BookingStart, note?: string): AttemptMatch {
      const previous = successfulAttempts.get(attemptId)
      if (!previous) return { status: 'new' }
      if (
        previous.meeting.meetingTypeId !== meetingTypeId
        || previous.meeting.startAt !== startAt
        || previous.meeting.note !== note
      ) {
        return { status: 'mismatch' }
      }
      return { status: 'replay', confirmation: previous.confirmation }
    },
    listUpcomingMeetings(now: number): UpcomingMeeting[] {
      return [...successfulAttempts.values()]
        .filter(({ meeting }) => meeting.startAt > now)
        .sort((left, right) => left.meeting.startAt - right.meeting.startAt)
        .map(({ meeting: { note }, confirmation: { meetingTypeName, startAt, endAt } }) => ({
          meetingTypeName,
          startAt,
          endAt,
          ...(note ? { note } : {}),
        }))
    },
    bookMeeting(attemptId: string, meetingType: MeetingType, interval: Interval, note?: string) {
      if (isOccupied(interval)) return undefined

      const { startAt, endAt } = interval
      const meeting = { meetingTypeId: meetingType.id, startAt, endAt, ...(note ? { note } : {}) }
      const confirmation = {
        meetingTypeId: meetingType.id,
        meetingTypeName: meetingType.name,
        startAt: formatUtcInstant(startAt),
        endAt: formatUtcInstant(endAt),
      }

      // Recording the meeting and the successful attempt is a single synchronous write.
      successfulAttempts.set(attemptId, { meeting, confirmation })
      return confirmation
    },
  }
}
