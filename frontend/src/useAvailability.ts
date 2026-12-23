import { useCallback, useEffect, useState } from 'react'
import { getAvailability, type Availability } from './api/generated'
import { millisecondsUntilMoscowMidnight } from './moscow-time.ts'

type AvailabilityState =
  | { status: 'loading' | 'failed' }
  | { status: 'loaded'; days: Availability['days'] }

type Selection = { date?: string; startAt?: string }

export function useAvailability({ meetingTypeId, enabled, onMeetingTypeUnavailable }: {
  meetingTypeId: string
  enabled: boolean
  onMeetingTypeUnavailable: () => void
}) {
  const [availability, setAvailability] = useState<AvailabilityState>({ status: 'loading' })
  const [selection, setSelection] = useState<Selection>({})
  const [availabilityRefreshCount, setAvailabilityRefreshCount] = useState(0)

  const refresh = useCallback(() => {
    setAvailability({ status: 'loading' })
    setAvailabilityRefreshCount((previous) => previous + 1)
  }, [])

  useEffect(() => {
    if (!enabled) return

    const controller = new AbortController()
    const { signal } = controller
    const timer = window.setTimeout(refresh, millisecondsUntilMoscowMidnight(Date.now()))

    function onVisibilityChange() {
      if (document.visibilityState === 'visible') refresh()
    }

    async function loadAvailability() {
      try {
        const { data, error } = await getAvailability({ path: { meetingTypeId }, signal })
        if (signal.aborted) return
        if (error?.code === 'MEETING_TYPE_NOT_FOUND') {
          onMeetingTypeUnavailable()
          return
        }
        if (!data) {
          setAvailability({ status: 'failed' })
          return
        }

        setAvailability({ status: 'loaded', days: data.days })
        setSelection((previous) => {
          const day = data.days.find(({ date }) => date === previous.date)
          if (!day) return {}
          return day.slots.some(({ startAt }) => startAt === previous.startAt) ? previous : { date: day.date }
        })
      } catch {
        if (!signal.aborted) setAvailability({ status: 'failed' })
      }
    }

    document.addEventListener('visibilitychange', onVisibilityChange)
    void loadAvailability()
    return () => {
      controller.abort()
      window.clearTimeout(timer)
      document.removeEventListener('visibilitychange', onVisibilityChange)
    }
  }, [availabilityRefreshCount, enabled, meetingTypeId, onMeetingTypeUnavailable, refresh])

  const days = availability.status === 'loaded' ? availability.days : undefined
  const selectedDay = days?.find(({ date }) => date === selection.date)
  const selectedSlot = selectedDay?.slots.find(({ startAt }) => startAt === selection.startAt)

  return { status: availability.status, days, selectedDay, selectedSlot, selection, setSelection, refresh }
}
