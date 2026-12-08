import { useEffect, useState } from 'react'
import type { StockData } from '../types'

export function useStock(query: string, status: string, page: number, refresh: number, onExpired: () => void) {
  const requestKey = `${query}\u0000${status}\u0000${page}\u0000${refresh}`
  const [result, setResult] = useState<{ key: string; data: StockData | null; error: string }>({
    key: '', data: null, error: '',
  })

  useEffect(() => {
    const controller = new AbortController()
    const params = new URLSearchParams({ search: query, status, page: String(page) })
    fetch('/api/yjack-stock?' + params, { headers: { Accept: 'application/json' }, credentials: 'same-origin', signal: controller.signal })
      .then(async (response) => {
        if (response.status === 401) { onExpired(); return }
        if (!response.ok) throw new Error('Unable to load Y-jack stock. Check the database connection, then retry.')
        const data: StockData = await response.json()
        if (!controller.signal.aborted) setResult({ key: requestKey, data, error: '' })
      })
      .catch((err: unknown) => {
        if (!controller.signal.aborted) {
          setResult({ key: requestKey, data: null, error: err instanceof Error ? err.message : 'Unable to load inventory.' })
        }
      })
    return () => controller.abort()
  }, [query, status, page, refresh, requestKey, onExpired])

  const loading = result.key !== requestKey
  return { data: loading ? null : result.data, loading, error: loading ? '' : result.error }
}
