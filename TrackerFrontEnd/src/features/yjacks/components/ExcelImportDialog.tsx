import { useEffect, useRef, useState } from 'react'
import { readSheet } from 'read-excel-file/browser'
import type { FormEvent } from 'react'

type ImportRow = {
  serial_number: string
  brand: string
  status: string
}

const headerAliases: Record<keyof ImportRow, string[]> = {
  serial_number: ['serial_number', 'serial number', 'serial', 'serial no', 'serial_no'],
  brand: ['brand'],
  status: ['status'],
}

const normalizeHeader = (value: unknown) => String(value ?? '').trim().toLowerCase()

export default function ExcelImportDialog({ onClose, onSaved, onExpired }: {
  onClose: () => void
  onSaved: (count: number) => void
  onExpired: () => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [fileName, setFileName] = useState('')
  const [rows, setRows] = useState<ImportRow[]>([])
  const [reading, setReading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [progress, setProgress] = useState(0)
  const [error, setError] = useState('')

  useEffect(() => { dialog.current?.showModal() }, [])

  async function selectFile(file?: File) {
    setRows([])
    setFileName('')
    setError('')
    setProgress(0)
    if (!file) return
    if (!file.name.toLowerCase().endsWith('.xlsx')) {
      setError('Choose an .xlsx Excel file.')
      return
    }

    setReading(true)
    setProgress(10)
    const readTimer = window.setInterval(() => setProgress(value => Math.min(value + 5, 40)), 120)
    try {
      const sheet = await readSheet(file)
      if (sheet.length < 2) throw new Error('The first worksheet has no inventory rows.')

      const headers = sheet[0].map(normalizeHeader)
      const indexes = Object.fromEntries(Object.entries(headerAliases).map(([field, aliases]) => [
        field, headers.findIndex(header => aliases.includes(header)),
      ])) as Record<keyof ImportRow, number>

      const missing = (['serial_number', 'brand', 'status'] as const).filter(field => indexes[field] < 0)
      if (missing.length) {
        throw new Error('Missing required Excel columns: '+missing.join(', ')+'.')
      }

      const imported = sheet.slice(1)
        .filter(row => row.some(cell => String(cell ?? '').trim() !== ''))
        .map(row => ({
          serial_number: String(row[indexes.serial_number] ?? '').trim(),
          brand: String(row[indexes.brand] ?? '').trim(),
          status: String(row[indexes.status] ?? '').trim(),
        }))

      if (!imported.length) throw new Error('The first worksheet has no inventory rows.')
      if (imported.length > 500) throw new Error('Import at most 500 rows at a time.')
      const invalidRow = imported.findIndex(row => !row.serial_number || !row.brand || !row.status)
      if (invalidRow >= 0) throw new Error(`Excel row ${invalidRow + 2} is missing serial_number, brand, or status.`)
      const tooLongRow = imported.findIndex(row => row.serial_number.length > 50 || row.brand.length > 50 || row.status.length > 100)
      if (tooLongRow >= 0) throw new Error(`Excel row ${tooLongRow + 2} contains a value that is too long.`)

      setFileName(file.name)
      setRows(imported)
      setProgress(50)
    } catch (reason) {
      setProgress(0)
      setError(reason instanceof Error ? reason.message : 'Unable to read the Excel file.')
    } finally {
      window.clearInterval(readTimer)
      setReading(false)
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!rows.length || saving) return
    setSaving(true)
    setProgress(60)
    setError('')
    const importTimer = window.setInterval(() => setProgress(value => Math.min(value + 3, 92)), 180)
    try {
      const tokenResponse = await fetch('/api/auth/csrf', { headers: { Accept: 'application/json' } })
      if (!tokenResponse.ok) throw new Error('Unable to start the import. Please try again.')
      const { token } = await tokenResponse.json()
      const response = await fetch('/api/yjack-stock/import', {
        method: 'POST',
        headers: { Accept: 'application/json', 'Content-Type': 'application/json', 'X-CSRF-TOKEN': token },
        body: JSON.stringify({ rows }),
      })
      if (response.status === 401) { onExpired(); return }
      const result = await response.json()
      if (!response.ok) {
        const errors = Object.values(result.errors ?? {}).flat() as string[]
        throw new Error(errors.join(' ') || result.message || 'Unable to import the Excel file.')
      }
      window.clearInterval(importTimer)
      setProgress(100)
      await new Promise(resolve => window.setTimeout(resolve, 250))
      onSaved(result.count)
    } catch (reason) {
      setProgress(50)
      setError(reason instanceof Error ? reason.message : 'Unable to confirm the import. Refresh inventory before retrying.')
    } finally {
      window.clearInterval(importTimer)
      setSaving(false)
    }
  }

  return <dialog ref={dialog} className="fixed top-1/2 left-1/2 m-0 w-[min(720px,_calc(100%_-_32px))] max-h-[calc(100svh_-_32px)] -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-[13px] border border-[#dce5d9] bg-white p-[26px] text-[#213c39] shadow-[0_24px_80px_#173b3530] backdrop:bg-[#112d285c] max-[720px]:p-[20px]" aria-labelledby="excel-import-title" onCancel={event => { event.preventDefault(); if (!saving) onClose() }}>
    <form onSubmit={submit}>
      <div className="flex items-start justify-between gap-4">
        <div><h2 id="excel-import-title" className="mb-2 text-[24px]">Import Y-jacks from Excel</h2><p className="mb-5 text-sm leading-6 text-[#75846f]">Upload an .xlsx file. Status names are matched to the configured status ID before saving.</p></div>
        <button type="button" className="rounded-md border border-[#dbe4da] bg-white px-3 py-2 text-sm text-[#476851] disabled:opacity-50" aria-label="Close import form" disabled={saving} onClick={onClose}>&times;</button>
      </div>

      <div className="rounded-lg border border-dashed border-[#b9cbbd] bg-[#f7faf5] p-5">
        <div className="mb-2 flex items-center justify-between gap-3"><label htmlFor="excel-file" className="block text-sm font-semibold">Excel file</label><a href="/templates/yjack-import-template.xlsx" download className="rounded-md border border-[#cfdccf] bg-white px-3 py-2 text-[13px] font-semibold text-[#397058] no-underline hover:bg-[#edf4eb]">Download template</a></div>
        <input id="excel-file" type="file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" disabled={saving || reading} onChange={event => selectFile(event.target.files?.[0])} className="block w-full text-sm file:mr-4 file:rounded-md file:border-0 file:bg-[#285f4d] file:px-4 file:py-2 file:text-sm file:font-semibold file:text-white hover:file:bg-[#1e4d3d]" />
        <p className="mt-3 text-[13px] leading-5 text-[#6f8174]">Required headers: <strong>serial_number</strong>, <strong>brand</strong>, and <strong>status</strong>. Recorded By will use your signed-in NT Login.</p>
      </div>

      {reading && <p className="mt-4 text-sm text-[#607667]" role="status">Reading Excel file...</p>}
      {fileName && <div className="mt-4 flex items-center justify-between rounded-md bg-[#edf4e9] px-4 py-3 text-sm"><span className="truncate pr-4">{fileName}</span><strong>{rows.length} rows</strong></div>}
      {rows.length > 0 && <div className="mt-4 overflow-x-auto rounded-md border border-[#e1e8de]">
        <table className="w-full whitespace-nowrap text-left text-[13px]"><thead className="bg-[#f6f9f3] text-[#6c7c70]"><tr><th className="p-3">Serial number</th><th className="p-3">Brand</th><th className="p-3">Status</th></tr></thead><tbody>{rows.slice(0, 5).map((row, index) => <tr key={`${row.serial_number}-${index}`} className="border-t border-[#edf1e9]"><td className="p-3 font-semibold">{row.serial_number}</td><td className="p-3">{row.brand}</td><td className="p-3">{row.status}</td></tr>)}</tbody></table>
        {rows.length > 5 && <p className="border-t border-[#edf1e9] p-3 text-center text-[12px] text-[#718075]">Previewing 5 of {rows.length} rows</p>}
      </div>}
      {error && <div className="mt-4 rounded-md bg-[#fff0e8] p-3 text-sm leading-5 text-[#935e43]" role="alert">{error}</div>}

      {progress > 0 && <div className="mt-5" aria-live="polite">
        <div className="mb-2 flex items-center justify-between text-[13px] text-[#64776b]"><span>{reading ? 'Reading and validating Excel...' : saving ? 'Importing Y-jacks...' : progress === 100 ? 'Import complete' : 'Excel ready to import'}</span><strong>{progress}%</strong></div>
        <div className="h-2 overflow-hidden rounded-full bg-[#e7eee7]" role="progressbar" aria-label="Excel import progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress}><div className="h-full rounded-full bg-[#34745b] transition-[width] duration-200 ease-out" style={{ width: `${progress}%` }} /></div>
      </div>}

      <div className="mt-6 flex justify-end gap-2 border-t border-[#e7ede3] pt-5"><button type="button" className="rounded-md border border-[#dbe4da] bg-white px-4 py-2 text-sm text-[#476851] disabled:opacity-50" disabled={saving} onClick={onClose}>Cancel</button><button type="submit" className="rounded-md bg-[#285f4d] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1e4d3d] disabled:cursor-wait disabled:opacity-50" disabled={!rows.length || reading || saving}>{saving ? 'Importing...' : `Import ${rows.length} Y-jacks`}</button></div>
    </form>
  </dialog>
}
