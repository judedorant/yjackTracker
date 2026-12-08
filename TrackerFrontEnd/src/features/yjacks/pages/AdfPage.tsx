import { useEffect, useState } from 'react'
import type { AdfRecord } from '../types'
import AdfReport from './AdfReport'
import AdfPaymentImport from '../components/AdfPaymentImport'

const pesos = new Intl.NumberFormat('en-PH', { style: 'currency', currency: 'PHP' })
const control = 'block w-full rounded-md border border-[#dce5d8] bg-white px-3 py-2'
const pageSize = 20

export default function AdfPage({ onExpired, onOpen, onPaymentsImported, report = false }: {
  onExpired: () => void
  onOpen: (record: AdfRecord) => void
  onPaymentsImported: () => void
  report?: boolean
}) {
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState('')
  const [deduction, setDeduction] = useState('')
  const [page, setPage] = useState(1)
  const [result, setResult] = useState<{ records: AdfRecord[]; error: string } | null>(null)
  const [request, setRequest] = useState(0)
  useEffect(() => {
    const controller = new AbortController()
    fetch('/api/yjack-adfs', { headers: { Accept: 'application/json' }, signal: controller.signal })
      .then(async response => {
        if (response.status === 401) { onExpired(); return }
        if (!response.ok) throw new Error('Unable to load saved forms.')
        const { records } = await response.json()
        if (!controller.signal.aborted) setResult({ records, error: '' })
      }).catch(() => {
        if (!controller.signal.aborted) setResult({ records: [], error: 'Unable to load saved forms.' })
      })
    return () => controller.abort()
  }, [onExpired, request])
  const records = result?.records ?? []
  const query = search.trim().toLowerCase()
  const matches = records.filter(({ stock, details, balanceCents }) =>
    ((balanceCents ?? details.cents) > 0) &&
    (!category || stock.status?.trim().toLowerCase() === category) &&
    (!deduction || (details.payouts === 1 ? 'full' : 'installment') === deduction) &&
    [stock.serial_number, details.employeeId, details.employee, details.reference].some(value => value?.toLowerCase().includes(query)))
  const lastPage = Math.max(1, Math.ceil(matches.length / pageSize))
  const currentPage = Math.min(page, lastPage)
  const rows = matches.slice((currentPage - 1) * pageSize, currentPage * pageSize)

  if (report) {
    if (!result) return <p role="status">Loading forms…</p>
    if (result.error) return <p role="alert">{result.error} <button type="button" className="font-semibold underline" onClick={() => { setResult(null); setRequest(value => value + 1) }}>Retry</button></p>
    return <AdfReport records={records} />
  }

  return <section aria-labelledby="adf-page-title">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h1 id="adf-page-title" className="text-[30px] font-semibold tracking-tight">Authority to Deduct</h1>
      <a href="#authority-to-deduct-report" className="rounded-md bg-[#285f4d] px-4 py-2 text-sm font-semibold text-white">Export Report</a>
    </div>
    <p className="mt-2 text-sm text-[#617568]">Y-jack deduction forms with an outstanding balance</p>
    <AdfPaymentImport onExpired={onExpired} onImported={() => {
      setResult(null)
      setRequest(value => value + 1)
      onPaymentsImported()
    }} />
    <div className="mt-6 overflow-hidden rounded-xl border border-[#e2e8df] bg-white">
      <div className="grid gap-3 p-4 text-sm md:grid-cols-[1fr_1fr_2fr_auto] md:items-end">
        <label>Category<select className={control} value={category} onChange={event => { setCategory(event.target.value); setPage(1) }}>
          <option value="">All categories</option><option value="defective">Defective</option><option value="lost">Lost</option>
        </select></label>
        <label>Deduction<select className={control} value={deduction} onChange={event => { setDeduction(event.target.value); setPage(1) }}>
          <option value="">All deductions</option><option value="full">Full</option><option value="installment">Installment</option>
        </select></label>
        <label>Search<input className={control} type="search" placeholder="Serial, employee, or ADF reference" value={search} onChange={event => { setSearch(event.target.value); setPage(1) }} /></label>
        <button type="button" className={control} onClick={() => { setSearch(''); setCategory(''); setDeduction(''); setPage(1) }}>Clear filters</button>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm [&_td]:px-4 [&_td]:py-3 [&_th]:px-4 [&_th]:py-3">
          <thead className="bg-[#285f4d] whitespace-nowrap text-white"><tr>
            <th scope="col">Serial number</th><th scope="col">Employee #</th><th scope="col">Name</th><th scope="col">Balance</th><th scope="col">Cutoff</th><th scope="col">Deduction</th><th scope="col">Form</th>
          </tr></thead>
          <tbody>
            {rows.map(record => <tr key={record.id} className="border-b border-[#e2e8df] even:bg-[#f7f9f5]">
              <td><strong className="block">{record.stock.serial_number || '—'}</strong><span className="text-xs text-[#617568]">{record.stock.status}</span></td>
              <td>{record.details.employeeId}</td><td>{record.details.employee}</td>
              <td className="whitespace-nowrap">{pesos.format((record.balanceCents ?? record.details.cents) / 100)}</td>
              <td className="whitespace-nowrap">{new Date(record.details.startDate + 'T00:00:00').toLocaleDateString('en-PH', { dateStyle: 'long' })}</td>
              <td>{record.details.payouts === 1 ? 'Full' : `Installment (${record.details.payouts})`}</td>
              <td><div className="flex flex-wrap gap-x-3 gap-y-1">
                <button type="button" className="font-semibold text-[#285f4d] hover:underline" aria-label={`Open ADF for ${record.details.employee}`} onClick={() => onOpen(record)}>Open</button>
              </div></td>
            </tr>)}
            {!rows.length && <tr><td colSpan={7} className="text-center text-[#617568]">
              {!result ? <span role="status">Loading forms…</span> : result.error ? <span role="alert">{result.error} <button type="button" className="font-semibold underline" onClick={() => { setResult(null); setRequest(value => value + 1) }}>Retry</button></span> : records.length ? 'No forms match your filters.' : <>Create a form from a Defective or Lost Y-jack in <a href="#yjack-inventory" className="font-semibold underline">inventory</a>.</>}
            </td></tr>}
          </tbody>
        </table>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3 p-4 text-sm text-[#617568]">
        <span>{matches.length} {matches.length === 1 ? 'form' : 'forms'}</span>
        {lastPage > 1 && <div className="flex items-center gap-3">
          <button type="button" disabled={currentPage === 1} className="rounded border px-3 py-1 disabled:opacity-50" onClick={() => setPage(currentPage - 1)}>Previous</button>
          <span>Page {currentPage} of {lastPage}</span>
          <button type="button" disabled={currentPage === lastPage} className="rounded border px-3 py-1 disabled:opacity-50" onClick={() => setPage(currentPage + 1)}>Next</button>
        </div>}
      </div>
    </div>
  </section>
}
