import { useEffect, useState } from 'react'
import { number } from '../../../lib/format'
import { useQrDashboard } from '../hooks/useQrDashboard'
import SuccessToast from '../../../components/feedback/SuccessToast'

const statusColors = ['#34745b', '#86b29a', '#e4b45e', '#6c95a3', '#9c87ad']
const workflowStatuses = ['For Printing', 'Done Printing', 'Released']
const workflowTheme = (status: string | null) => {
  switch (status?.trim().toLowerCase()) {
    case 'for printing': return 'bg-[#fff4df] text-[#8a682b]'
    case 'done printing': return 'bg-[#e7f0f4] text-[#3e6975]'
    case 'released': return 'bg-[#e8f3e8] text-[#397055]'
    default: return 'bg-[#eef1ec] text-[#657267]'
  }
}

export default function QrIdDashboard({ onExpired }: { onExpired: () => void }) {
  const [search, setSearch] = useState('')
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState('')
  const [active, setActive] = useState('')
  const [section, setSection] = useState('')
  const [page, setPage] = useState(1)
  const [refresh, setRefresh] = useState(0)
  const [updatingId, setUpdatingId] = useState<number | null>(null)
  const [updateMessage, setUpdateMessage] = useState('')
  const [updateError, setUpdateError] = useState('')
  const { data, loading, error } = useQrDashboard(query, status, active, section, page, refresh, onExpired)

  useEffect(() => {
    const timer = window.setTimeout(() => { setQuery(search.trim()); setPage(1) }, 350)
    return () => window.clearTimeout(timer)
  }, [search])

  const total = data?.summary.total ?? 0
  const clearFilters = () => { setSearch(''); setQuery(''); setStatus(''); setActive(''); setSection(''); setPage(1) }
  const metric = (value?: number) => loading || value === undefined ? '-' : number(value)

  async function updateStatus(recordId: number, nextStatus: string) {
    if (!nextStatus || updatingId !== null) return
    setUpdatingId(recordId); setUpdateError(''); setUpdateMessage('')
    try {
      const tokenResponse = await fetch('/api/auth/csrf', { headers: { Accept: 'application/json' } })
      if (!tokenResponse.ok) throw new Error('Unable to start the status update. Please retry.')
      const { token } = await tokenResponse.json()
      const response = await fetch(`/api/qr-id/${recordId}/status`, {
        method: 'POST',
        headers: { Accept: 'application/json', 'Content-Type': 'application/json', 'X-CSRF-TOKEN': token },
        body: JSON.stringify({ status: nextStatus }),
      })
      if (response.status === 401) { onExpired(); return }
      const body = await response.json()
      if (!response.ok) {
        const errors = Object.values(body.errors ?? {}).flat() as string[]
        throw new Error(errors.join(' ') || body.message || 'Unable to update the QR ID status.')
      }
      setUpdateMessage(body.message)
      setRefresh(value => value + 1)
    } catch (reason) {
      setUpdateError(reason instanceof Error ? reason.message : 'Unable to update the QR ID status.')
    } finally {
      setUpdatingId(null)
    }
  }

  return <>
    {updateMessage && <SuccessToast message={updateMessage} onClose={() => setUpdateMessage('')} />}
    <div className="mb-7 flex items-center justify-between gap-5 max-[720px]:items-start">
      <div><p className="m-0 text-[12px] font-semibold tracking-[1.7px] text-[#77917d]">EMPLOYEE IDENTIFICATION</p><h1 className="my-2 text-[32px] tracking-[-.9px] max-[720px]:text-[24px]">QR ID Tracker</h1><p className="m-0 text-[14px] text-[#7e8a80]">Monitor employee QR ID activity and printing progress.</p></div>
      <button type="button" className="shrink-0 rounded-md border border-[#dbe4da] bg-white px-4 py-2.5 text-[13px] text-[#476851] hover:bg-[#edf4eb] disabled:opacity-50" disabled={loading} onClick={() => setRefresh(value => value + 1)}>{loading ? 'Loading...' : 'Refresh data'}</button>
    </div>

    {error && <div className="mb-4 rounded-md bg-[#fff0e8] p-4 text-[14px] text-[#935e43]" role="alert">{error} <button type="button" className="ml-2 border-0 bg-transparent font-semibold text-[#31735b] hover:underline" onClick={() => setRefresh(value => value + 1)}>Retry</button></div>}
    {updateError && <div className="mb-4 rounded-md bg-[#fff0e8] p-4 text-[14px] text-[#935e43]" role="alert">{updateError}</div>}

    <section className="mb-6 grid grid-cols-4 gap-4 max-[1000px]:grid-cols-2 max-[540px]:grid-cols-1" aria-label="QR ID summary">
      {[
        ['Total QR IDs', metric(data?.summary.total), 'All employee QR records', '▦'],
        ['Active', metric(data?.summary.active), total ? `${Math.round((data?.summary.active ?? 0) / total * 100)}% of records` : 'Current active IDs', '●'],
        ['Inactive', metric(data?.summary.inactive), total ? `${Math.round((data?.summary.inactive ?? 0) / total * 100)}% of records` : 'Inactive IDs', '○'],
        ['Sections', metric(data?.summary.sections), 'Represented departments', '◇'],
      ].map(card => <article key={card[0]} className="relative rounded-[10px] border border-[#e2e8df] bg-white p-[22px]"><span className="text-[13px] text-[#697f6e]">{card[0]}</span><strong className="my-[15px] block text-[36px] font-semibold tracking-[-.8px] text-[#213c39]">{card[1]}</strong><small className="text-[12px] text-[#83917f]">{card[2]}</small><span className="absolute top-4 right-4 rounded-lg bg-[#f1f6ee] px-2 py-1.5 text-[#6f997a]" aria-hidden="true">{card[3]}</span></article>)}
    </section>

    <section className="mb-6 rounded-[11px] border border-[#e2e8df] bg-white p-[24px_26px]" aria-labelledby="qr-status-title">
      <div className="mb-5"><h2 id="qr-status-title" className="m-0 text-[17px] font-semibold">QR workflow status</h2><p className="mb-0 mt-2 text-[13px] text-[#84907f]">Choose a status to filter the employee records</p></div>
      <div className="grid grid-cols-3 gap-4 max-[850px]:grid-cols-1">{(data?.statuses ?? []).map((entry, index) => {
        const percentage = total ? Math.round(Number(entry.total) / total * 100) : 0
        return <button key={entry.status} type="button" aria-pressed={status === entry.status} className={`rounded-lg border p-4 text-left transition-colors ${status === entry.status ? 'border-[#7ca18a] bg-[#f0f5ed]' : 'border-[#e5ebe2] bg-[#fbfcfa] hover:bg-[#f5f8f3]'}`} onClick={() => { setStatus(value => value === entry.status ? '' : entry.status); setPage(1) }}><span className="flex items-center gap-2 text-[13px] text-[#5e7464]"><i className="size-2.5 rounded-sm" style={{ backgroundColor: statusColors[index % statusColors.length] }} />{entry.status}</span><span className="mt-3 flex items-end justify-between"><strong className="text-[26px] text-[#294a37]">{number(Number(entry.total))}</strong><small className="text-[#83917f]">{percentage}%</small></span><span className="mt-3 block h-1.5 overflow-hidden rounded-full bg-[#e8eee7]"><i className="block h-full rounded-full" style={{ width: `${percentage}%`, backgroundColor: statusColors[index % statusColors.length] }} /></span></button>
      })}</div>
    </section>

    <section className="overflow-hidden rounded-[11px] border border-[#e2e8df] bg-white" aria-labelledby="qr-records-title" aria-busy={loading}>
      <div className="flex items-center justify-between gap-4 p-[23px_26px] max-[900px]:flex-wrap"><div><h2 id="qr-records-title" className="m-0 text-[17px] font-semibold">Employee QR IDs <span className="ml-1.5 rounded-full bg-[#eef4ea] px-2 py-1 text-[12px] font-medium text-[#718c64]">{loading ? '-' : number(data?.records.total ?? 0)}</span></h2><p className="mb-0 mt-2 text-[13px] text-[#84907f]">Bluehost QR registration records</p></div><div className="relative w-[min(100%,_440px)]"><label htmlFor="qr-search" className="sr-only">Search employee QR IDs</label><input id="qr-search" value={search} onChange={event => setSearch(event.target.value)} className="w-full rounded-md border border-[#e1e7dc] bg-[#fcfdfa] py-2.5 pr-10 pl-3 text-[13px] text-[#405d45]" placeholder="Search name, employee number, section, or status" maxLength={100} />{loading && <span className="absolute top-1/2 right-3 size-4 -translate-y-1/2 animate-spin rounded-full border-2 border-[#c8d8cc] border-t-[#34745b]" role="status" aria-label="Loading QR IDs" />}</div></div>
      <div className="flex flex-wrap items-center gap-3 border-t border-[#eef2e9] px-[26px] py-4">
        <select aria-label="Filter by QR status" value={status} onChange={event => { setStatus(event.target.value); setPage(1) }} className="rounded-md border border-[#dfe7da] bg-white px-3 py-2 text-[13px] text-[#627959]"><option value="">All statuses</option>{data?.statuses.map(item => <option key={item.status}>{item.status}</option>)}</select>
        <select aria-label="Filter by activity" value={active} onChange={event => { setActive(event.target.value); setPage(1) }} className="rounded-md border border-[#dfe7da] bg-white px-3 py-2 text-[13px] text-[#627959]"><option value="">All activity</option><option value="1">Active</option><option value="0">Inactive</option></select>
        <select aria-label="Filter by section" value={section} onChange={event => { setSection(event.target.value); setPage(1) }} className="rounded-md border border-[#dfe7da] bg-white px-3 py-2 text-[13px] text-[#627959]"><option value="">All sections</option>{data?.sections.map(item => <option key={item}>{item}</option>)}</select>
        {(query || status || active || section) && <button type="button" className="border-0 bg-transparent px-1 py-2 text-[13px] font-semibold text-[#31735b] hover:underline" onClick={clearFilters}>Clear filters</button>}
      </div>
      <div className="overflow-x-auto"><table className="w-full whitespace-nowrap border-collapse text-left text-[13px]"><thead><tr className="border-y border-[#eaf0e3] bg-[#f7f9f4] text-[12px] font-medium text-[#7d8d74]"><th className="p-[13px_16px]">#</th><th className="p-[13px_16px]">ID Number</th><th className="p-[13px_16px]">Name</th><th className="p-[13px_16px]">Picture</th><th className="p-[13px_16px]">Signature</th><th className="p-[13px_16px]">QR File</th><th className="p-[13px_16px]">Status</th><th className="p-[13px_16px]">Section</th><th className="p-[13px_16px]">Status Update</th><th className="p-[13px_16px]">Actions</th></tr></thead><tbody>
        {loading ? <tr><td colSpan={10} className="p-14 text-center"><div className="flex items-center justify-center gap-3 text-[#667b6b]" role="status"><span className="size-5 animate-spin rounded-full border-2 border-[#c8d8cc] border-t-[#34745b]" />Loading QR ID records...</div></td></tr> : !data?.records.data.length ? <tr><td colSpan={10} className="p-14 text-center text-[#74836c]">No QR ID records match the current filters.</td></tr> : data.records.data.map(record => <tr key={record.id} className="border-b border-[#eef2e9] text-[#74836c]"><td className="p-[16px] text-[12px] text-[#8a978c]">{record.id}</td><td className="p-[16px] font-medium text-[#3a593c]">{record.employee_number || '-'}</td><td className="p-[16px]"><strong className="block font-medium text-[#3a593c]">{record.emp_name || '-'}</strong><small className="mt-1 block text-[12px]">User ID {record.user_id}</small></td><td className="p-[16px]"><span className={`rounded-md px-2.5 py-1.5 text-[12px] font-semibold ${Number(record.picture_uploaded) ? 'bg-[#e8f3e8] text-[#397055]' : 'bg-[#f2f1ed] text-[#7b776c]'}`}>{Number(record.picture_uploaded) ? 'Uploaded' : 'Missing'}</span></td><td className="p-[16px]"><span className={`rounded-md px-2.5 py-1.5 text-[12px] font-semibold ${Number(record.signature_uploaded) ? 'bg-[#e8f3e8] text-[#397055]' : 'bg-[#f2f1ed] text-[#7b776c]'}`}>{Number(record.signature_uploaded) ? 'Uploaded' : 'Missing'}</span></td><td className="p-[16px]"><span className={`rounded-md px-2.5 py-1.5 text-[12px] font-semibold ${Number(record.qr_uploaded) ? 'bg-[#e7f0f4] text-[#3e6975]' : 'bg-[#fff4df] text-[#8a682b]'}`}>{Number(record.qr_uploaded) ? 'Generated' : 'Pending'}</span></td><td className="p-[16px]"><span className={`rounded-md px-2.5 py-1.5 font-medium ${workflowTheme(record.status)}`}>{record.status?.trim() || 'Unspecified'}</span></td><td className="p-[16px]">{record.section || '-'}</td><td className="p-[12px_16px]"><select aria-label={`Update status for ${record.emp_name || record.employee_number || record.id}`} value={workflowStatuses.includes(record.status?.trim() || '') ? record.status?.trim() : ''} disabled={updatingId !== null} onChange={event => updateStatus(record.id, event.target.value)} className="min-w-[140px] rounded-md border border-[#d8e3d6] bg-white px-3 py-2 text-[12px] font-semibold text-[#476851] disabled:cursor-wait disabled:opacity-60"><option value="">{updatingId === record.id ? 'Updating...' : 'Select status'}</option>{workflowStatuses.map(option => <option key={option}>{option}</option>)}</select></td><td className="p-[12px_16px] align-top"><details className="relative w-[112px]"><summary className="cursor-pointer list-none rounded bg-[#2f91e8] px-3 py-2 text-center text-[12px] font-semibold text-white hover:bg-[#267cc8]">Options <span aria-hidden="true">⌄</span></summary><div className="absolute right-0 z-20 mt-1 flex w-[112px] flex-col gap-1.5 rounded-md border border-[#dce5d8] bg-white p-1.5 shadow-[0_12px_30px_#173b3520]"><button type="button" className="rounded bg-[#27ae60] px-3 py-2 text-[12px] font-semibold text-white hover:bg-[#219653]" aria-label={`Upload ID for ${record.emp_name || record.employee_number || record.id}`}>Upload ID</button><button type="button" className="rounded bg-[#f4b51f] px-3 py-2 text-[12px] font-semibold text-[#493600] hover:bg-[#dda415]" aria-label={`Open ID template for ${record.emp_name || record.employee_number || record.id}`}>Template ID</button><button type="button" className="rounded bg-[#2f91e8] px-3 py-2 text-[12px] font-semibold text-white hover:bg-[#267cc8]" aria-label={`Edit information for ${record.emp_name || record.employee_number || record.id}`}>Edit Info</button></div></details></td></tr>)}
      </tbody></table></div>
      <div className="flex items-center justify-between gap-3 p-4 text-[12px] text-[#819176] max-[720px]:flex-wrap"><span>{data && !loading ? `${data.records.from ?? 0}-${data.records.to ?? 0} of ${number(data.records.total)} records` : 'QR ID records'}</span><div className="flex items-center gap-2"><button className="rounded-md border border-[#dbe4da] bg-white px-3 py-2 text-[13px] text-[#476851] disabled:opacity-50" disabled={loading || page <= 1} onClick={() => setPage(value => value - 1)}>Previous</button><span>Page {page}{data ? ` of ${data.records.last_page}` : ''}</span><button className="rounded-md border border-[#dbe4da] bg-white px-3 py-2 text-[13px] text-[#476851] disabled:opacity-50" disabled={loading || !data || page >= data.records.last_page} onClick={() => setPage(value => value + 1)}>Next</button></div></div>
    </section>
    <footer className="mt-6 flex justify-between gap-4 text-[12px] text-[#8b9783] max-[720px]:flex-wrap">Tracker / QR ID Tracker <span>Read-only data from Bluehost.</span></footer>
  </>
}
