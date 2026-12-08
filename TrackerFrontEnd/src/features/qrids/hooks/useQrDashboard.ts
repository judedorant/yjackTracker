import { useEffect, useState } from 'react'
import type { QrIdData } from '../types'

export function useQrDashboard(query: string, status: string, active: string, section: string, page: number, refresh: number, onExpired: () => void) {
  const requestKey = [query, status, active, section, page, refresh].join('\u0000')
  const [result, setResult] = useState<{ key: string; data: QrIdData | null; error: string }>({ key: '', data: null, error: '' })

  useEffect(() => {
    const controller = new AbortController()
    const params = new URLSearchParams({ search: query, status, active, section, page: String(page) })
    fetch('/api/qr-id?' + params, { headers: { Accept: 'application/json' }, credentials: 'same-origin', signal: controller.signal })
      .then(async response => {
        if (response.status === 401) { onExpired(); return }
        const body = await response.json()
        if (!response.ok) throw new Error(body.message || 'Unable to load QR ID records.')
        if (!controller.signal.aborted) setResult({ key: requestKey, data: body, error: '' })
      })
      .catch(reason => {
        if (!controller.signal.aborted) setResult({ key: requestKey, data: null, error: reason instanceof Error ? reason.message : 'Unable to load QR ID records.' })
      })
    return () => controller.abort()
  }, [query, status, active, section, page, refresh, requestKey, onExpired])

  const loading = result.key !== requestKey
  return { data: loading ? null : result.data, error: loading ? '' : result.error, loading }
}
