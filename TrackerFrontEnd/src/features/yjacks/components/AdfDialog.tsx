import { useState } from 'react'
import type { FormEvent } from 'react'
import { createPortal } from 'react-dom'
import type { AdfDetails, AdfRecord, Stock } from '../types'
import { adfDeductionText } from '../adfDocument'
import './adf.css'

const inputClass = 'block w-full rounded-md border border-[#dce5d8] px-3 py-2'

export default function AdfDialog({ stock, personnel, onClose, onSave, savedDetails }: {
  stock: AdfRecord['stock'] & Partial<Pick<Stock, 'assigned_name' | 'employee_number'>>
  personnel: string
  onClose: () => void
  onSave?: (details: AdfDetails) => Promise<void>
  savedDetails?: AdfDetails
}) {
  const [form, setForm] = useState<HTMLFormElement | null>(null)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const [preview, setPreview] = useState<AdfDetails | null>(savedDetails ?? null)

  function prepare(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const values = new FormData(event.currentTarget)
    const get = (name: string) => String(values.get(name) ?? '').trim()
    const cents = Math.round(Number(get('amount')) * 100)
    const payouts = Number(get('payouts'))
    const employee = get('employee')
    const employeeId = get('employeeId')
    if (!employee || !employeeId || cents < payouts) {
      setError('Enter an employee name and ID, and allow at least one centavo per payout.')
      return
    }
    setError('')
    setPreview({
      reference: get('reference'),
      employee,
      employeeId,
      startDate: get('startDate'),
      cents,
      payouts,
    })
  }

  async function save() {
    if (!preview || !onSave || saving) return
    setError('')
    setSaving(true)
    try {
      await onSave(preview)
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to save the ADF.')
    } finally {
      setSaving(false)
    }
  }

  return createPortal(
    <dialog ref={node => { if (node && !node.open) node.showModal() }} onCancel={event => { event.preventDefault(); if (!saving) onClose() }}
      aria-labelledby="adf-title" className="adf-dialog m-auto max-h-[90vh] w-[min(720px,94vw)] overflow-auto rounded-xl bg-white p-6 text-[#213c39] backdrop:bg-[#112d2866]">
      <header className="adf-controls mb-4 flex justify-between gap-4">
        <div>
          <h2 id="adf-title" className="text-xl font-semibold">Authorization to Deduct</h2>
          <p className="text-sm">Y-jack {stock.serial_number} · {stock.status}</p>
        </div>
        <button type="button" disabled={saving} onClick={onClose} className="self-start rounded-md border px-3 py-2">Close</button>
      </header>
      <form ref={setForm} onSubmit={prepare} hidden={!!preview} className="adf-controls">
        <div className="grid gap-3 sm:grid-cols-2">
          <label>Employee name<input className={inputClass} name="employee" defaultValue={stock.assigned_name ?? ''} required maxLength={120} /></label>
          <label>Employee ID<input className={inputClass} name="employeeId" defaultValue={stock.employee_number ?? ''} required maxLength={40} /></label>
          <label>Amount (PHP)<input className={inputClass} name="amount" type="number" min="0.01" max="99999999.99" step="0.01" required /></label>
          <label>Number of payouts<input className={inputClass} name="payouts" type="number" min="1" max="120" step="1" defaultValue="1" required /></label>
          <label>Deduction start date<input className={inputClass} name="startDate" type="date" required /></label>
          <label>ADF reference (optional)<input className={inputClass} name="reference" maxLength={50} /></label>
        </div>
        {error && <p role="alert" className="mt-3 text-sm text-red-800">{error}</p>}
        <button className="mt-4 rounded-md bg-[#285f4d] px-4 py-2 text-white">Preview form</button>
      </form>
      {preview && <>
        <div className="adf-controls mb-4 flex gap-2">
          {!savedDetails && <button type="button" disabled={saving} className="rounded-md border px-4 py-2" onClick={() => {
            setError('')
            setPreview(null)
            requestAnimationFrame(() => form?.querySelector('input')?.focus())
          }}>Edit details</button>}
          {onSave && <button type="button" disabled={saving} className="rounded-md border px-4 py-2" onClick={() => void save()}>{saving ? 'Saving...' : 'Save ADF'}</button>}
          <button type="button" disabled={saving} className="rounded-md bg-[#285f4d] px-4 py-2 text-white" onClick={() => window.print()}>Print / Save PDF</button>
        </div>
        {error && <p role="alert" className="adf-controls mb-3 text-sm text-red-800">{error}</p>}
        {['IT Department’s Copy', 'Employee’s Copy'].map(copy => <article className="adf-copy" key={copy}>
          <p className="text-right">{preview.reference && <><strong>{preview.reference}</strong><br /></>}{copy}</p>
          <h3 className="my-4 text-center font-bold uppercase">Authorization to Deduct</h3>
          <p>{adfDeductionText(preview)}</p>
          <dl className="my-4 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
            <dt>Employee ID</dt><dd>{preview.employeeId}</dd>
            <dt>Y-jack brand</dt><dd>{stock.brand || '—'}</dd>
            <dt>Serial number</dt><dd>{stock.serial_number || '—'}</dd>
            <dt>Reason</dt><dd>{stock.status}</dd>
            <dt>Deduction start date</dt><dd>{new Date(preview.startDate + 'T00:00:00').toLocaleDateString('en-PH', { dateStyle: 'long' })}</dd>
          </dl>
          <div className="adf-signatures">
            <div>Employee acknowledgement<strong>{preview.employee}</strong><span>Signature over printed name / Date</span></div>
            <div>IT personnel<strong>{personnel}</strong><span>Signature over printed name / Date</span></div>
          </div>
        </article>)}
      </>}
    </dialog>, document.body,
  )
}
