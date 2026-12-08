import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'

export default function AddStockDialog({ onClose, onSaved, onExpired }: {
  onClose: () => void; onSaved: (count: number) => void; onExpired: () => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [serials, setSerials] = useState('')
  const [brand, setBrand] = useState('')
  const [status, setStatus] = useState('')
  const [options, setOptions] = useState<{ id: number; name: string }[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [retry, setRetry] = useState(0)
  const items = serials.trim() ? [serials.trim()] : []

  useEffect(() => { dialog.current?.showModal() }, [])
  useEffect(() => {
    const abort = new AbortController()
    fetch('/api/yjack-stock/options', { headers: { Accept: 'application/json' }, signal: abort.signal })
      .then(async response => {
        if (response.status === 401) { onExpired(); return }
        if (!response.ok) throw new Error('Unable to load statuses. Retry to continue.')
        const result = await response.json()
        setOptions(result.statuses)
      })
      .catch(err => { if (!abort.signal.aborted) setError(err.message) })
      .finally(() => { if (!abort.signal.aborted) setLoading(false) })
    return () => abort.abort()
  }, [retry, onExpired])

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (saving) return
    setError('')
    if (!items.length) { setError('Enter a serial number.'); return }
    if (items.some(s => s.length > 50)) { setError('Serial numbers must be 50 characters or fewer.'); return }
    setSaving(true)
    try {
      const tokenResponse = await fetch('/api/auth/csrf', { headers: { Accept: 'application/json' } })
      if (!tokenResponse.ok) throw new Error('Unable to start the save request. Please try again.')
      const { token } = await tokenResponse.json()
      const response = await fetch('/api/yjack-stock', {
        method: 'POST', headers: { Accept: 'application/json', 'Content-Type': 'application/json', 'X-CSRF-TOKEN': token },
        body: JSON.stringify({ serial_numbers: items, brand: brand.trim(), status: Number(status) }),
      })
      if (response.status === 401) { onExpired(); return }
      const result = await response.json()
      if (!response.ok) {
        const errors = Object.values(result.errors ?? {}).flat() as string[]
        throw new Error(errors.join(' ') || result.message || 'Unable to save. Please try again.')
      }
      onSaved(result.count)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to confirm the save. Refresh inventory before retrying.')
    } finally { setSaving(false) }
  }

  return <dialog ref={dialog} className="stock-dialog fixed top-1/2 left-1/2 m-0 w-[min(540px,_calc(100%_-_32px))] max-h-[calc(100svh_-_32px)] -translate-x-1/2 -translate-y-1/2 overflow-y-auto [border:1px_solid_#dce5d9] rounded-[13px] p-[26px] text-[#213c39] bg-[#fff] [box-shadow:0_24px_80px_#173b3530] [&::backdrop]:bg-[#112d285c] [&_h2]:text-[24px] [&_h2]:m-[0_0_8px] [&_p]:text-[14px] [&_p]:leading-[1.6] [&_p]:text-[#75846f] [&_p]:m-[0_0_20px] max-[720px]:p-[20px]" aria-labelledby="add-stock-title" onCancel={event => { event.preventDefault(); if (!saving) onClose() }}>
    <form onSubmit={submit}>
      <div className="stock-dialog-heading flex items-start gap-[18px] justify-between"><div><h2 id="add-stock-title">Add Y-jack</h2><p>Enter the equipment details to add it to inventory.</p></div><button type="button" className="outline-button [border:1px_solid_#dbe4da] bg-[#fff] rounded-[6px] p-[9px_13px] text-[#476851] text-[13px] whitespace-nowrap [&:hover:not(:disabled)]:bg-[#edf4eb] [&:disabled]:opacity-[.5] [&:disabled]:cursor-default" aria-label="Close add form" disabled={saving} onClick={onClose}>&times;</button></div>
      <fieldset disabled={saving} className="stock-fields border-0 p-0 m-0 flex flex-col gap-[8px] [&_label]:text-[14px] [&_label]:font-semibold [&_label]:mt-[8px] [&_label_span]:font-normal [&_label_span]:text-[#788872] [&_label_span]:text-[13px] [&_small]:font-normal [&_small]:text-[#788872] [&_small]:text-[13px] [&_input]:w-full [&_input]:[border:1px_solid_#dce5d8] [&_input]:rounded-[6px] [&_input]:p-[10px_12px] [&_input]:[font:inherit] [&_input]:text-[15px] [&_input]:text-[#294a37] [&_input]:bg-[#fcfdfb] [&_textarea]:w-full [&_textarea]:[border:1px_solid_#dce5d8] [&_textarea]:rounded-[6px] [&_textarea]:p-[10px_12px] [&_textarea]:[font:inherit] [&_textarea]:text-[15px] [&_textarea]:text-[#294a37] [&_textarea]:bg-[#fcfdfb] [&_select]:w-full [&_select]:[border:1px_solid_#dce5d8] [&_select]:rounded-[6px] [&_select]:p-[10px_12px] [&_select]:[font:inherit] [&_select]:text-[15px] [&_select]:text-[#294a37] [&_select]:bg-[#fcfdfb] [&_textarea]:resize-y [&_textarea]:min-h-[100px] [&_input:focus-visible]:[outline:2px_solid_#4d896e] [&_input:focus-visible]:[outline-offset:2px] [&_textarea:focus-visible]:[outline:2px_solid_#4d896e] [&_textarea:focus-visible]:[outline-offset:2px] [&_select:focus-visible]:[outline:2px_solid_#4d896e] [&_select:focus-visible]:[outline-offset:2px]">
        <label htmlFor="add-serial">Serial number</label>
        <input id="add-serial" required autoFocus maxLength={50} value={serials} onChange={e => setSerials(e.target.value)} placeholder="Enter serial number" />
        <label htmlFor="add-brand">Brand</label><input id="add-brand" required maxLength={50} value={brand} onChange={e => setBrand(e.target.value)} placeholder="e.g. Jabra" />
        <p className="rounded-md bg-[#f3f7f1] px-3 py-2 text-[13px]! text-[#607466]!">Recorded By will use your signed-in NT Login.</p>
        <label htmlFor="add-status">Status</label><select id="add-status" required value={status} onChange={e => setStatus(e.target.value)} disabled={loading || saving}><option value="">{loading ? 'Loading statuses...' : 'Select a status'}</option>{options.map(option => <option key={option.id} value={option.id}>{option.name}</option>)}</select>
      </fieldset>
      {error && <div className="dash-alert rounded-[7px] bg-[#eaf3e5] p-[14px] text-[14px] leading-[1.6] [&.error]:bg-[#fff0e8] [&.error]:text-[#935e43] [&_.text-button]:ml-[10px] error" role="alert">{error}{!options.length && !loading && <button type="button" className="text-button border-0 bg-transparent text-[#31735b] p-[4px_0] text-[inherit] font-semibold [&:hover]:underline [&:hover]:[text-underline-offset:3px]" onClick={() => { setLoading(true); setError(''); setRetry(value => value + 1) }}>Retry statuses</button>}</div>}
      <div className="stock-dialog-footer flex justify-end gap-[10px] mt-[24px] pt-[18px] [border-top:1px_solid_#e7ede3]"><button type="button" className="outline-button [border:1px_solid_#dbe4da] bg-[#fff] rounded-[6px] p-[9px_13px] text-[#476851] text-[13px] whitespace-nowrap [&:hover:not(:disabled)]:bg-[#edf4eb] [&:disabled]:opacity-[.5] [&:disabled]:cursor-default" disabled={saving} onClick={onClose}>Cancel</button><button className="stock-add-button [border:1px_solid_#285f4d] bg-[#285f4d] text-[#fff] rounded-[6px] p-[9px_14px] text-[13px] font-semibold [&:hover:not(:disabled)]:bg-[#1e4d3d] [&:disabled]:opacity-[.5] [&:disabled]:cursor-wait" type="submit" disabled={saving || loading || !options.length}>{saving ? 'Saving...' : 'Add Y-jack'}</button></div>
    </form>
  </dialog>
}
