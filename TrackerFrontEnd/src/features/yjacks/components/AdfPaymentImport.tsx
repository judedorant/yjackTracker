import { useState } from 'react'
import type { FormEvent } from 'react'
import { readAdfPayments } from '../adfPayments'

export default function AdfPaymentImport({ onImported, onExpired }: {
  onImported: () => void
  onExpired: () => void
}) {
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const file = new FormData(event.currentTarget).get('paymentFile')
    if (!(file instanceof File) || !file.size || busy) return
    setBusy(true)
    setError('')
    setMessage('')
    try {
      const rows = await readAdfPayments(file)
      const csrf = await fetch('/api/auth/csrf', { headers: { Accept: 'application/json' } })
      if (!csrf.ok) throw new Error('Unable to start the import.')
      const { token } = await csrf.json()
      const response = await fetch('/api/yjack-adfs/payments/import', {
        method: 'POST',
        headers: { Accept: 'application/json', 'Content-Type': 'application/json', 'X-CSRF-TOKEN': token },
        body: JSON.stringify({ rows }),
      })
      if (response.status === 401) { onExpired(); return }
      const result = await response.json()
      if (!response.ok) throw new Error(Object.values(result.errors ?? {}).flat().join(' ') || 'Unable to import payments.')
      setMessage(`Imported ${result.imported}. Already imported ${result.skipped}. Paid in full ${result.settled}.`)
      setOpen(false)
      onImported()
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to import payments.')
    } finally {
      setBusy(false)
    }
  }

  return <div className="mt-4 text-sm">
    <button type="button" aria-expanded={open} className="rounded-md border border-[#dce5d8] bg-white px-4 py-2 font-semibold text-[#285f4d]" onClick={() => setOpen(value => !value)} disabled={busy}>Import Payments</button>
    {open && <form onSubmit={submit} className="mt-3 rounded-lg border border-[#dce5d8] bg-white p-4">
      <p className="mb-3 text-[#617568]">Enter the actual payment in Amount. Keep the original Employee Number, Serial Number, and Reference. If Reference is blank, keep the original Processed Date.</p>
      <label className="block font-semibold" htmlFor="adf-payment-file">Payment workbook</label>
      <input id="adf-payment-file" name="paymentFile" type="file" accept=".xlsx" required disabled={busy} className="my-2 block max-w-full" />
      <button disabled={busy} className="rounded-md bg-[#285f4d] px-4 py-2 font-semibold text-white disabled:opacity-50">{busy ? 'Importing…' : 'Post Payments'}</button>
    </form>}
    {error && <p className="mt-2 text-red-800" role="alert">{error}</p>}
    {message && <p className="mt-2 text-[#285f4d]" role="status">{message}</p>}
  </div>
}
