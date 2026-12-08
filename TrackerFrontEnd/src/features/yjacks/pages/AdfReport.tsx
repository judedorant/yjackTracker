import { useState } from 'react'
import type { FormEvent } from 'react'
import type { AdfRecord } from '../types'
import { createAdfReport } from '../adfReport'

const input = 'w-full rounded-md border border-[#dce5d8] bg-white px-3 py-2'

export default function AdfReport({ records }: { records: AdfRecord[] }) {
  const [dateField, setDateField] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function download(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const category = String(form.get('category') ?? '')
    const employee = String(form.get('employee') ?? '').trim().toLowerCase()
    const deduction = String(form.get('deduction') ?? '')
    const from = String(form.get('from') ?? '')
    const to = String(form.get('to') ?? '')
    setError('')
    if (dateField && from && to && from > to) {
      setError('The end date must be on or after the start date.')
      return
    }
    const filtered = records.filter(({ stock, details, processedAt }) => {
      const date = dateField === 'processed' ? processedAt?.slice(0, 10) : details.startDate
      return (!category || stock.status === category) &&
        (!employee || details.employeeId.toLowerCase() === employee) &&
        (!deduction || (details.payouts === 1 ? 'full' : 'installment') === deduction) &&
        (!dateField || ((!from && !to) || (!!date && (!from || date >= from) && (!to || date <= to))))
    })
    if (!filtered.length) {
      setError('No saved forms match these filters.')
      return
    }
    setBusy(true)
    try {
      const bytes = await createAdfReport(filtered)
      const blob = new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = 'Authority-to-Deduct-Report.xlsx'
      link.click()
      window.setTimeout(() => URL.revokeObjectURL(url), 1000)
    } catch {
      setError('Unable to download the Excel report. Try again.')
    } finally {
      setBusy(false)
    }
  }

  return <section aria-labelledby="adf-report-title">
    <a href="#authority-to-deduct" className="text-sm font-semibold text-[#285f4d] hover:underline">Back to Authority to Deduct</a>
    <div className="mt-4 overflow-hidden rounded-xl border border-[#e2e8df] bg-white">
      <h1 id="adf-report-title" className="bg-[#edf4eb] px-5 py-4 text-lg font-semibold">Authority to Deduct Report</h1>
      <form onSubmit={download} className="mx-auto max-w-4xl p-5 text-sm sm:p-8">
        <fieldset disabled={busy} className="grid gap-x-6 gap-y-4 sm:grid-cols-[10rem_1fr] sm:items-center">
          <label htmlFor="report-type">Type</label>
          <select id="report-type" className={input} defaultValue=""><option value="">All</option><option>Y-jack</option></select>
          <label htmlFor="report-category">Category</label>
          <select id="report-category" name="category" className={input}><option value="">All</option><option>Defective</option><option>Lost</option></select>
          <label htmlFor="report-employee">Employee Number</label>
          <input id="report-employee" name="employee" className={input} maxLength={40} placeholder="Optional" />
          <label htmlFor="report-date-field">Filter By</label>
          <select id="report-date-field" className={input} value={dateField} onChange={event => setDateField(event.target.value)}>
            <option value="">All</option><option value="processed">Processed date</option><option value="payperiod">Payperiod</option>
          </select>
          {dateField && <>
            <label htmlFor="report-from">From</label><input id="report-from" name="from" type="date" className={input} />
            <label htmlFor="report-to">To</label><input id="report-to" name="to" type="date" className={input} />
          </>}
          <label htmlFor="report-deduction">Deduction</label>
          <select id="report-deduction" name="deduction" className={input}><option value="">All</option><option value="full">Full</option><option value="installment">Installment</option></select>
        </fieldset>
        {error && <p className="mt-4 text-red-800" role="alert">{error}</p>}
        <div className="mt-6 flex justify-end">
          <button disabled={busy} className="rounded-md bg-[#285f4d] px-4 py-2 font-semibold text-white disabled:opacity-50">{busy ? 'Preparing…' : 'Download Excel'}</button>
        </div>
      </form>
    </div>
  </section>
}
