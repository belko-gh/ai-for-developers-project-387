import { useCallback, useEffect, useState } from 'react'

type LoadState<Data> =
  | { status: 'loading' | 'failed' }
  | { status: 'loaded'; data: Data }

export function useLoadedData<Data>(load: (options: { signal: AbortSignal }) => Promise<{ data?: Data }>) {
  const [state, setState] = useState<LoadState<Data>>({ status: 'loading' })
  const reload = useCallback(() => setState({ status: 'loading' }), [])

  useEffect(() => {
    if (state.status !== 'loading') return

    const controller = new AbortController()
    const { signal } = controller

    async function fetchData() {
      try {
        const { data } = await load({ signal })
        if (!signal.aborted) {
          setState(data === undefined ? { status: 'failed' } : { status: 'loaded', data })
        }
      } catch {
        if (!signal.aborted) setState({ status: 'failed' })
      }
    }

    void fetchData()
    return () => controller.abort()
  }, [load, state.status])

  return { state, reload }
}
