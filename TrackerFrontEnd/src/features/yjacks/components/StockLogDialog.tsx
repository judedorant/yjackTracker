import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import type { FormEvent } from 'react'
import type { Stock } from '../types'
import { getStatusTheme, isAdfStatus } from '../statusPalette'
import UserLookupInput from './UserLookupInput'

type LogOptions = {
  stock: Pick<Stock, 'id' | 'serial_number' | 'brand' | 'ntlogin' | 'status_id' | 'status'>
  statuses: { id: number; name: string }[]
  action_label: string
  log_id: number | null
  employee_number: string | null
}

export default function StockLogDialog({ stock, creatorNtlogin, onClose, onSaved, onExpired, onCreateAdf }: {
  stock: Stock
  creatorNtlogin: string
  onClose: () => void
  onSaved: (message: string, stock: Stock) => void
  onCreateAdf: (stock: Stock) => void
  onExpired: () => void
}) {
  const [options, setOptions] = useState<LogOptions | null>(null)
  const [status, setStatus] = useState('')
  const [ntlogin, setNtlogin] = useState('')
  const [location, setLocation] = useState('')
  const [department, setDepartment] = useState('')
  const [remarks, setRemarks] = useState('')
  const [hasClearance, setHasClearance] = useState(false)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [retry, setRetry] = useState(0)

  useEffect(() => {
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !saving) onClose()
    }
    window.addEventListener('keydown', closeOnEscape)
    return () => {
      document.body.style.overflow = previousOverflow
      window.removeEventListener('keydown', closeOnEscape)
    }
  }, [onClose, saving])
  useEffect(() => {
    const controller = new AbortController()
    fetch(`/api/yjack-stock/${stock.id}/log-options`, {
      headers: { Accept: 'application/json' }, credentials: 'same-origin', signal: controller.signal,
    }).then(async response => {
      if (response.status === 401) { onExpired(); return }
      const result = await response.json()
      if (!response.ok) throw new Error(result.message || 'Unable to load this Y-jack.')
      if (!controller.signal.aborted) {
        setOptions(result)
        setNtlogin(result.stock.ntlogin ?? '')
      }
    }).catch(reason => {
      if (!controller.signal.aborted) setError(reason instanceof Error ? reason.message : 'Unable to load this Y-jack.')
    }).finally(() => { if (!controller.signal.aborted) setLoading(false) })
    return () => controller.abort()
  }, [stock.id, retry, onExpired])

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!status || saving) return
    setSaving(true)
    setError('')
    try {
      const tokenResponse = await fetch('/api/auth/csrf', { headers: { Accept: 'application/json' } })
      if (!tokenResponse.ok) throw new Error('Unable to start the save request. Please try again.')
      const { token } = await tokenResponse.json()
      const response = await fetch(`/api/yjack-stock/${stock.id}/logs`, {
        method: 'POST',
        headers: { Accept: 'application/json', 'Content-Type': 'application/json', 'X-CSRF-TOKEN': token },
        body: JSON.stringify({
          status: Number(status), ntlogin: ntlogin.trim() || null, location: location.trim() || null,
          department: department.trim() || null, remarks: remarks.trim() || null,
          has_clearance: isPaidStatus ? hasClearance : null,
        }),
      })
      if (response.status === 401) { onExpired(); return }
      const result = await response.json()
      if (!response.ok) {
        const errors = Object.values(result.errors ?? {}).flat() as string[]
        throw new Error(errors.join(' ') || result.message || 'Unable to save the Y-jack log.')
      }
      const assignedLogin = ntlogin.trim()
      onSaved(result.message, {
        ...stock,
        status: result.status ?? selectedStatus?.name ?? null,
        status_id: Number(status),
        log_id: result.log_id,
        employee_number: result.employee_number,
        assigned_ntlogin: assignedLogin || null,
        assigned_name: assignedLogin.toLowerCase() === stock.assigned_ntlogin?.trim().toLowerCase()
          ? stock.assigned_name : null,
      })
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to save the Y-jack log.')
    } finally {
      setSaving(false)
    }
  }

  const currentStock = options?.stock ?? stock
  const currentStatus = currentStock.status?.trim() || 'Unspecified'
  const theme = getStatusTheme(currentStatus)
  const selectedStatus = options?.statuses.find(option => String(option.id) === status)
  const isPaidStatus = selectedStatus?.name.trim().toLocaleLowerCase() === 'paid'

  return createPortal(<div className="fixed inset-0 z-[100] grid place-items-center overflow-y-auto bg-[#112d285c] p-4" onMouseDown={event => { if (event.target === event.currentTarget && !saving) onClose() }}>
  <section role="dialog" aria-modal="true" className="w-[min(620px,_100%)] max-h-[calc(100svh_-_32px)] overflow-y-auto rounded-[13px] border border-[#dce5d9] bg-white p-[26px] text-[#213c39] shadow-[0_24px_80px_#173b3530] max-[720px]:p-[20px]" aria-labelledby="stock-log-title">
    <form onSubmit={submit}>
      <div className="flex items-start justify-between gap-5">
        <div><p className="mb-2 text-[12px] font-semibold tracking-[1.4px] text-[#78907d]">Y-JACK STATUS</p><h2 id="stock-log-title" className="m-0 text-[24px] font-semibold">{currentStock.serial_number || 'Y-jack details'}</h2><p className="mt-2 text-[14px] text-[#75846f]">{currentStock.brand || 'Unknown brand'} · Clicked inventory record</p></div>
        <button type="button" className="rounded-md border border-[#dbe4da] bg-white px-3 py-2 text-[13px] text-[#476851] disabled:opacity-50" aria-label="Close Y-jack log" disabled={saving} onClick={onClose}>&times;</button>
      </div>

      <div className="my-5 flex items-center justify-between gap-4 rounded-lg border border-[#e1e8de] bg-[#f8faf6] p-4">
        <span className="text-[14px] text-[#6d7d70]">Current status</span>
        <div className="flex items-center gap-3">
          <span className="inline-block rounded-[5px] px-[10px] py-[6px] text-[13px] font-semibold" style={{ backgroundColor: theme.badgeBackground, color: theme.badgeText }}>{currentStatus}</span>
          {options?.log_id && isAdfStatus(currentStatus) && <button type="button" disabled={saving} className="rounded-md border border-[#dbe4da] bg-white px-3 py-2 text-sm" onClick={() => onCreateAdf({ ...stock, status: currentStatus, log_id: options.log_id, employee_number: options.employee_number })}>Create ADF</button>}
        </div>
      </div>

      {loading ? <div className="grid min-h-[180px] place-items-center text-[14px] text-[#6d7d70]" role="status">Checking current Y-jack status...</div> : options && <fieldset disabled={saving} className="m-0 flex flex-col gap-2 border-0 p-0 [&_input]:w-full [&_input]:rounded-md [&_input]:border [&_input]:border-[#dce5d8] [&_input]:bg-[#fcfdfb] [&_input]:px-3 [&_input]:py-2.5 [&_input]:text-[15px] [&_input]:text-[#294a37] [&_label]:mt-2 [&_label]:text-[14px] [&_label]:font-semibold [&_select]:w-full [&_select]:rounded-md [&_select]:border [&_select]:border-[#dce5d8] [&_select]:bg-[#fcfdfb] [&_select]:px-3 [&_select]:py-2.5 [&_select]:text-[15px] [&_textarea]:min-h-[90px] [&_textarea]:w-full [&_textarea]:resize-y [&_textarea]:rounded-md [&_textarea]:border [&_textarea]:border-[#dce5d8] [&_textarea]:bg-[#fcfdfb] [&_textarea]:px-3 [&_textarea]:py-2.5 [&_textarea]:text-[15px]">
        <label htmlFor="log-status">New status</label><select id="log-status" required autoFocus value={status} onChange={event => { const nextStatus = event.target.value; setStatus(nextStatus); if (options.statuses.find(option => String(option.id) === nextStatus)?.name.trim().toLocaleLowerCase() !== 'paid') setHasClearance(false) }}><option value="">Select a new status</option>{options.statuses.map(option => <option key={option.id} value={option.id}>{option.name}</option>)}</select>
        {isPaidStatus && <label htmlFor="log-clearance" className="mt-2! flex cursor-pointer items-center gap-3 rounded-md border border-[#dce5d8] bg-[#f8faf6] px-4 py-3 text-[#365a45]"><input id="log-clearance" type="checkbox" checked={hasClearance} onChange={event => setHasClearance(event.target.checked)} className="size-4! shrink-0 cursor-pointer accent-[#34745b]" /><span>Has clearance</span></label>}
        <div className="grid grid-cols-2 gap-4 max-[620px]:grid-cols-1">
          <div><label className="mb-2 block" htmlFor="log-ntlogin">NT Login</label><UserLookupInput id="log-ntlogin" value={ntlogin} onChange={setNtlogin} onExpired={onExpired} /></div>
          <div><label className="mb-2 block" htmlFor="log-location">Location</label><input id="log-location" maxLength={255} value={location} onChange={event => setLocation(event.target.value)} placeholder="Equipment location" /></div>
        </div>
        <label htmlFor="log-department">Department</label><input id="log-department" maxLength={255} value={department} onChange={event => setDepartment(event.target.value)} placeholder="Department (optional)" />
        <label htmlFor="log-remarks">Remarks</label><div className="overflow-hidden rounded-md border border-[#dce5d8] bg-[#fcfdfb]"><div className="border-b border-[#dce5d8] bg-[#f5f8f3] px-3 py-2 text-[12px] font-normal leading-5 text-[#617568]"><strong className="font-semibold text-[#365a45]">{creatorNtlogin}</strong> <span>Date and time added when saved</span><span className="block tracking-[1px] text-[#8a968d]">==========</span></div><textarea className="border-0! rounded-none!" id="log-remarks" maxLength={1000} value={remarks} onChange={event => setRemarks(event.target.value)} placeholder="Add the actual remarks" /></div>
      </fieldset>}

      {error && <div className="mt-4 rounded-md bg-[#fff0e8] p-3 text-[14px] leading-6 text-[#935e43]" role="alert">{error}{!options && !loading && <button type="button" className="ml-2 border-0 bg-transparent font-semibold text-[#31735b] hover:underline" onClick={() => { setLoading(true); setError(''); setRetry(value => value + 1) }}>Retry</button>}</div>}

      <div className="mt-6 border-t border-[#e7ede3] pt-5">
        {options && <p className="mb-4 rounded-md bg-[#edf4e9] px-4 py-3 text-[14px] font-semibold text-[#35644d]">{options.action_label}</p>}
        <div className="flex justify-end gap-2"><button type="button" className="rounded-md border border-[#dbe4da] bg-white px-4 py-2.5 text-[13px] text-[#476851] disabled:opacity-50" disabled={saving} onClick={onClose}>Cancel</button><button type="submit" className="rounded-md bg-[#285f4d] px-4 py-2.5 text-[13px] font-semibold text-white hover:bg-[#1e4d3d] disabled:cursor-wait disabled:opacity-50" disabled={loading || saving || !status}>{saving ? 'Saving log...' : 'Save status log'}</button></div>
      </div>
    </form>
  </section>
  </div>, document.body)
}
