import { useEffect, useState } from 'react'
import { date, number } from '../../../lib/format'
import { useLogs } from '../hooks/useLogs'
import { getStatusTheme } from '../statusPalette'
import SuccessToast from '../../../components/feedback/SuccessToast'
import InitialReleaseImportDialog from './InitialReleaseImportDialog'

export default function YjackLogsView({ onBack, onExpired }: { onBack: () => void; onExpired: () => void }) {
  const [search, setSearch] = useState('')
  const [query, setQuery] = useState('')
  const [page, setPage] = useState(1)
  const [refresh, setRefresh] = useState(0)
  const [importOpen, setImportOpen] = useState(false)
  const [message, setMessage] = useState('')
  const { data, loading, error } = useLogs(query, page, refresh, onExpired)

  useEffect(() => {
    const timer = window.setTimeout(() => { setQuery(search.trim()); setPage(1) }, 350)
    return () => window.clearTimeout(timer)
  }, [search])

  return <>
    <div className="mb-7 flex items-center justify-between gap-5 max-[720px]:items-start">
      <div><p className="m-0 text-[12px] font-semibold tracking-[1.7px] text-[#77917d]">EQUIPMENT HISTORY</p><h1 className="my-2 text-[32px] tracking-[-.9px] max-[720px]:text-[24px]">Y-jack logs</h1><p className="m-0 text-[14px] text-[#7e8a80]">Review every recorded Y-jack status change.</p></div>
      <div className="flex shrink-0 flex-wrap justify-end gap-2"><button type="button" className="rounded-md bg-[#285f4d] px-4 py-2.5 text-[13px] font-semibold text-white hover:bg-[#1e4d3d]" onClick={() => setImportOpen(true)}>Import initial releases</button><button type="button" className="rounded-md border border-[#dbe4da] bg-white px-4 py-2.5 text-[13px] text-[#476851] hover:bg-[#edf4eb]" onClick={onBack}>Back to inventory</button><button type="button" className="rounded-md border border-[#dbe4da] bg-white px-4 py-2.5 text-[13px] text-[#476851] hover:bg-[#edf4eb] disabled:opacity-50" disabled={loading} onClick={() => setRefresh(value => value + 1)}>{loading ? 'Loading...' : 'Refresh logs'}</button></div>
    </div>

    {error && <div className="mb-4 rounded-md bg-[#fff0e8] p-4 text-[14px] text-[#935e43]" role="alert">{error} <button type="button" className="ml-2 border-0 bg-transparent font-semibold text-[#31735b] hover:underline" onClick={() => setRefresh(value => value + 1)}>Retry</button></div>}

    <section className="mb-6 overflow-hidden rounded-[11px] border border-[#e2e8df] bg-white" aria-labelledby="logs-title" aria-busy={loading}>
      <div className="flex items-center justify-between gap-4 p-[23px_26px] max-[720px]:flex-wrap max-[720px]:p-5"><div><h2 id="logs-title" className="m-0 text-[17px] font-semibold">Status history <span className="ml-1.5 rounded-full bg-[#eef4ea] px-2 py-1 text-[12px] font-medium text-[#718c64]">{loading ? '-' : data?.logs.total ?? 0}</span></h2><p className="mb-0 mt-2 text-[13px] text-[#84907f]">Latest activity appears first</p></div><div className="relative w-[min(100%,_430px)]"><label className="sr-only" htmlFor="log-search">Search Y-jack logs</label><input id="log-search" className="w-full rounded-md border border-[#e1e7dc] bg-[#fcfdfa] py-2.5 pr-10 pl-3 text-[13px] text-[#405d45]" value={search} onChange={event => setSearch(event.target.value)} placeholder="Search serial, employee, location, or NT Login" maxLength={100} />{loading && <span className="absolute top-1/2 right-3 h-4 w-4 -translate-y-1/2 animate-spin rounded-full border-2 border-[#c8d8cc] border-t-[#34745b]" role="status" aria-label="Loading logs" />}</div></div>
      <div className="overflow-x-auto"><table className="w-full whitespace-nowrap border-collapse text-left text-[13px]"><thead><tr className="border-y border-[#eaf0e3] bg-[#f7f9f4] text-[12px] font-medium text-[#7d8d74]"><th className="p-[13px_20px]">Y-jack</th><th className="p-[13px_20px]">Employee</th><th className="p-[13px_20px]">Status</th><th className="p-[13px_20px]">Location</th><th className="p-[13px_20px]">Department</th><th className="p-[13px_20px]">Released by</th><th className="p-[13px_20px]">Date</th><th className="p-[13px_20px]">Remarks</th></tr></thead><tbody>
        {loading ? <tr><td colSpan={8} className="p-14 text-center"><div className="flex items-center justify-center gap-3 text-[#667b6b]" role="status"><span className="h-5 w-5 animate-spin rounded-full border-2 border-[#c8d8cc] border-t-[#34745b]" /><span>Loading Y-jack logs...</span></div></td></tr> : !data?.logs.data.length ? <tr><td colSpan={8} className="p-14 text-center text-[#74836c]">{query ? 'No logs match your search.' : 'No Y-jack logs recorded yet.'}</td></tr> : data.logs.data.map(log => {
          const status = log.status?.trim() || 'Unspecified'; const theme = getStatusTheme(status)
          return <tr key={log.id} className="border-b border-[#eef2e9] text-[#74836c]"><td className="p-[16px_20px]"><strong className="block text-[#3a593c]">{log.serial_number || `Stock #${log.stock_id}`}</strong><small className="mt-1 block text-[12px]">{log.brand || '-'}</small></td><td className="p-[16px_20px]"><strong className="block font-medium text-[#405d45]">{log.user_name || log.ntlogin || log.employee_number || '-'}</strong>{(log.ntlogin || log.employee_number) && <small className="mt-1 block text-[12px]">{[log.ntlogin, log.employee_number].filter(Boolean).join(' · ')}</small>}</td><td className="p-[16px_20px]"><span className="rounded-[5px] px-2.5 py-1.5 font-medium" style={{ backgroundColor: theme.badgeBackground, color: theme.badgeText }}>{status}</span></td><td className="p-[16px_20px]">{log.location || '-'}</td><td className="p-[16px_20px]">{log.department || '-'}</td><td className="p-[16px_20px]">{log.released_by || '-'}</td><td className="p-[16px_20px]">{date(log.created_at)}</td><td className="max-w-[340px] whitespace-pre-line break-words p-[16px_20px] align-top leading-6" title={log.remarks || ''}>{log.remarks || '-'}</td></tr>
        })}
      </tbody></table></div>
      <div className="flex items-center justify-between gap-3 p-4 text-[12px] text-[#819176] max-[720px]:flex-wrap"><span>{data && !loading ? `${data.logs.from ?? 0}-${data.logs.to ?? 0} of ${number(data.logs.total)} logs` : 'Y-jack log records'}</span><div className="flex items-center gap-2"><button className="rounded-md border border-[#dbe4da] bg-white px-3 py-2 text-[13px] text-[#476851] disabled:opacity-50" disabled={loading || page <= 1} onClick={() => setPage(value => value - 1)}>Previous</button><span>Page {page}{data ? ` of ${data.logs.last_page}` : ''}</span><button className="rounded-md border border-[#dbe4da] bg-white px-3 py-2 text-[13px] text-[#476851] disabled:opacity-50" disabled={loading || !data || page >= data.logs.last_page} onClick={() => setPage(value => value + 1)}>Next</button></div></div>
    </section>
    {importOpen && <InitialReleaseImportDialog onClose={() => setImportOpen(false)} onExpired={onExpired} onSaved={count => { setImportOpen(false); setMessage(`${count} initial release log${count === 1 ? '' : 's'} imported.`); setPage(1); setRefresh(value => value + 1) }} />}
    {message && <SuccessToast message={message} onClose={() => setMessage('')} />}
  </>
}
