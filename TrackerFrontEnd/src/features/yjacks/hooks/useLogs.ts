import { useEffect, useState } from 'react'
import type { LogData } from '../types'

export function useLogs(query: string, page: number, refresh: number, onExpired: () => void) {
  const requestKey = `${query}\u0000${page}\u0000${refresh}`
  const [result, setResult] = useState<{ key: string; data: LogData | null; error: string }>({ key: '', data: null, error: '' })

  useEffect(() => {
    const controller = new AbortController()
    const params = new URLSearchParams({ search: query, page: String(page) })
    fetch('/api/yjack-logs?' + params, { headers: { Accept: 'application/json' }, credentials: 'same-origin', signal: controller.signal })
      .then(async response => {
        if (response.status === 401) { onExpired(); return }
        const result = await response.json()
        if (!response.ok) throw new Error(result.message || 'Unable to load Y-jack logs.')
        if (!controller.signal.aborted) setResult({ key: requestKey, data: result, error: '' })
      })
      .catch(reason => {
        if (!controller.signal.aborted) setResult({ key: requestKey, data: null, error: reason instanceof Error ? reason.message : 'Unable to load Y-jack logs.' })
      })
    return () => controller.abort()
  }, [query, page, refresh, requestKey, onExpired])

  const loading = result.key !== requestKey
  return { data: loading ? null : result.data, error: loading ? '' : result.error, loading }
}
