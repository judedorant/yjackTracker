import { useCallback, useEffect, useState } from 'react'
import type { AuthUser } from '../../auth/types'
import AddStockDialog from '../components/AddStockDialog'
import ExcelImportDialog from '../components/ExcelImportDialog'
import Sidebar from '../../../components/layout/Sidebar'
import StockSummary from '../components/StockSummary'
import StockChart from '../components/StockChart'
import InventoryTable from '../components/InventoryTable'
import { useStock } from '../hooks/useStock'
import SuccessToast from '../../../components/feedback/SuccessToast'
import StockLogDialog from '../components/StockLogDialog'
import AdfDialog from '../components/AdfDialog'
import { isAdfStatus } from '../statusPalette'
import type { AdfRecord, Stock } from '../types'
import AdfPage from './AdfPage'
import YjackLogsView from '../components/YjackLogsView'
import QrIdDashboard from '../../qrids/pages/QrIdDashboard'

type DashboardView = 'inventory' | 'logs' | 'qr' | 'adf' | 'adfReport'
const views = {
  inventory: { id: 'yjack-inventory', label: 'Y-jack inventory' },
  logs: { id: 'yjack-logs', label: 'Y-jack logs' },
  qr: { id: 'qr-id-tracker', label: 'QR ID Tracker' },
  adf: { id: 'authority-to-deduct', label: 'Authority to Deduct' },
  adfReport: { id: 'authority-to-deduct-report', label: 'Authority to Deduct Report' },
}
const viewFromHash = (): DashboardView =>
  (Object.keys(views) as DashboardView[]).find(view => window.location.hash === '#' + views[view].id) ?? 'inventory'

export default function InventoryPage({ user, onLogout, busy, notice, onExpired }: {
  user: AuthUser; onLogout: () => void; busy: boolean; notice: string; onExpired: () => void
}) {
  const [search, setSearch] = useState('')
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState('')
  const [page, setPage] = useState(1)
  const [refresh, setRefresh] = useState(0)
  const [addMode, setAddMode] = useState<'single' | 'batch' | null>(null)
  const [saveMessage, setSaveMessage] = useState('')
  const [selectedStock, setSelectedStock] = useState<Stock | null>(null)
  const [adfStock, setAdfStock] = useState<Stock | null>(null)
  const [openedAdf, setOpenedAdf] = useState<AdfRecord | null>(null)
  const [view, setView] = useState<DashboardView>(viewFromHash)
  const dismissSaveMessage = useCallback(() => setSaveMessage(''), [])

  useEffect(() => {
    const syncView = () => setView(viewFromHash())
    window.addEventListener('hashchange', syncView)
    return () => window.removeEventListener('hashchange', syncView)
  }, [])

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setQuery(search.trim())
      setPage(1)
    }, 350)
    return () => window.clearTimeout(timer)
  }, [search])

  const { data, loading, error } = useStock(query, status, page, refresh, onExpired)

  return (
    <div className="dashboard min-h-[100svh] bg-[#f5f7f4] flex text-[16px] max-[720px]:flex-col">
      {saveMessage && <SuccessToast message={saveMessage} onClose={dismissSaveMessage} />}
      {addMode === 'single' && <AddStockDialog onClose={() => setAddMode(null)} onExpired={onExpired} onSaved={count => {
        setAddMode(null)
        setSaveMessage(count + (count === 1 ? ' Y-jack added.' : ' Y-jacks added.'))
        setSearch(''); setQuery(''); setStatus(''); setPage(1)
        setRefresh(value => value + 1)
      }} />}
      {addMode === 'batch' && <ExcelImportDialog onClose={() => setAddMode(null)} onExpired={onExpired} onSaved={count => {
        setAddMode(null)
        setSaveMessage(count + (count === 1 ? ' Y-jack imported.' : ' Y-jacks imported.'))
        setSearch(''); setQuery(''); setStatus(''); setPage(1)
        setRefresh(value => value + 1)
      }} />}
      {adfStock && <AdfDialog stock={adfStock} personnel={user.name || user.ntlogin} onClose={() => setAdfStock(null)} onSave={async details => {
          const csrf = await fetch('/api/auth/csrf', { headers: { Accept: 'application/json' } })
          if (!csrf.ok) throw new Error('Unable to start the save request. Try again.')
          const { token } = await csrf.json()
          const response = await fetch(`/api/yjack-stock/${adfStock.id}/adfs`, {
            method: 'POST',
            headers: { Accept: 'application/json', 'Content-Type': 'application/json', 'X-CSRF-TOKEN': token },
            body: JSON.stringify({ ...details, logId: adfStock.log_id }),
          })
          if (response.status === 401) { onExpired(); return }
          const result = await response.json()
          if (!response.ok) throw new Error((Object.values(result.errors ?? {}).flat() as string[]).join(' ') || 'Unable to save the ADF.')
          setAdfStock(null)
          setOpenedAdf(result.record)
          setRefresh(value => value + 1)
          setSaveMessage(result.existing ? 'An ADF already exists for this status log.' : 'ADF saved.')
          window.location.hash = views.adf.id
      }} />}
      {openedAdf && <AdfDialog key={openedAdf.id} stock={openedAdf.stock} personnel={openedAdf.personnel} savedDetails={openedAdf.details} onClose={() => setOpenedAdf(null)} />}
      {selectedStock && <StockLogDialog stock={selectedStock} creatorNtlogin={user.ntlogin} onClose={() => setSelectedStock(null)} onExpired={onExpired} onCreateAdf={stock => {
        setSelectedStock(null)
        setAdfStock(stock)
      }} onSaved={(message, stock) => {
        setSelectedStock(null)
        setSaveMessage(message)
        setRefresh(value => value + 1)
        if (isAdfStatus(stock.status)) setAdfStock(stock)
      }} />}
      <Sidebar user={user} onLogout={onLogout} busy={busy} activeView={view === 'adfReport' ? 'adf' : view} />
      <main className="dash-main flex-1 min-w-0" id={views[view].id}>
        <header className="dash-topbar h-[77px] flex items-center justify-between gap-[12px] p-[0_40px] [border-bottom:1px_solid_#e5eae2] bg-[#fff] text-[13px] text-[#5c7164] max-[1100px]:px-[22px] max-[720px]:h-[53px]"><span>Workspace <span className="breadcrumb text-[#919d93] ml-[13px]">/ {views[view].label}</span></span><span className="workspace-tag text-[12px] text-[#577a5d] bg-[#f0f5ed] [border:1px_solid_#e5eddf] rounded-[20px] p-[6px_12px]">{view === 'qr' ? 'ID tracker' : 'Equipment tracker'}</span></header>
        <div className="dash-content max-w-[1440px] p-[36px_40px_24px] m-auto max-[1100px]:p-[28px_22px] max-[720px]:p-[25px_16px]">
          {view === 'adf' || view === 'adfReport' ? <AdfPage onExpired={onExpired} onOpen={setOpenedAdf} onPaymentsImported={() => setRefresh(value => value + 1)} report={view === 'adfReport'} /> : view === 'qr' ? <QrIdDashboard onExpired={onExpired} /> : view === 'logs' ? <YjackLogsView onExpired={onExpired} onBack={() => { window.location.hash = 'yjack-inventory'; setView('inventory') }} /> : <>
          <div className="dash-heading flex justify-between items-center gap-[20px] mb-[28px] [&_h1]:text-[32px] [&_h1]:tracking-[-.9px] [&_h1]:m-[9px_0] [&_p:last-child]:text-[#7e8a80] [&_p:last-child]:text-[14px] [&_p:last-child]:m-0 max-[720px]:items-start max-[720px]:[&_h1]:text-[24px]"><div><p className="dash-eyebrow text-[12px] tracking-[1.7px] text-[#77917d] m-0 [font-weight:650] max-[720px]:text-[11px]">YOUR INVENTORY AT A GLANCE</p><h1>Y-jack inventory</h1><p>Keep a clear view of your Y-jack stock.</p></div><div className="flex shrink-0 gap-2"><button type="button" className="outline-button [border:1px_solid_#dbe4da] bg-[#fff] rounded-[6px] p-[9px_13px] text-[#476851] text-[13px] whitespace-nowrap [&:hover:not(:disabled)]:bg-[#edf4eb]" onClick={() => { window.location.hash = 'yjack-logs'; setView('logs') }}>View logs</button><button className="outline-button [border:1px_solid_#dbe4da] bg-[#fff] rounded-[6px] p-[9px_13px] text-[#476851] text-[13px] whitespace-nowrap [&:hover:not(:disabled)]:bg-[#edf4eb] [&:disabled]:opacity-[.5] [&:disabled]:cursor-default" disabled={loading} onClick={() => setRefresh(refresh + 1)}>{loading ? 'Loading...' : 'Refresh data'}</button></div></div>
          {notice && <p role="status" className="dash-alert rounded-[7px] bg-[#eaf3e5] p-[14px] text-[14px] leading-[1.6] [&.error]:bg-[#fff0e8] [&.error]:text-[#935e43] [&_.text-button]:ml-[10px]">{notice}</p>}
          {error && <div role="alert" className="dash-alert rounded-[7px] bg-[#eaf3e5] p-[14px] text-[14px] leading-[1.6] [&.error]:bg-[#fff0e8] [&.error]:text-[#935e43] [&_.text-button]:ml-[10px] error">{error} <button className="text-button border-0 bg-transparent text-[#31735b] p-[4px_0] text-[inherit] font-semibold [&:hover]:underline [&:hover]:[text-underline-offset:3px]" onClick={() => setRefresh(refresh + 1)}>Retry</button></div>}
          <StockSummary data={data} loading={loading} />
          <StockChart data={data} loading={loading} status={status} onStatusChange={value => { setStatus(value); setPage(1) }} />
          <InventoryTable data={data} loading={loading} search={search} query={query} status={status} page={page} setSearch={setSearch} setQuery={setQuery} setStatus={setStatus} setPage={setPage} setAddMode={setAddMode} onSelectStock={setSelectedStock} />
          <footer className="dash-footer text-[#8b9783] text-[12px] flex justify-between gap-[15px] max-[720px]:flex-wrap">Tracker / Y-jack inventory <span>Deleted records are excluded.</span></footer>
          </>}
        </div>
      </main>
    </div>
  )
}
