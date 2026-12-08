import { useState } from 'react'
import type { StockData } from '../types'
import { number } from '../../../lib/format'
import { getStatusTheme } from '../statusPalette'

export default function StockChart({ data, loading, status, onStatusChange }: { data: StockData | null; loading: boolean; status: string; onStatusChange: (status: string) => void }) {
  const [chartExpanded, setChartExpanded] = useState(true)
  const total = data?.summary.total ?? 0
  const segments = (data?.statuses ?? []).reduce<{ values: string[]; offset: number }>((chart, entry) => {
    const end = chart.offset + (total ? Number(entry.total) / total * 100 : 0)
    return {
      values: [...chart.values, `${getStatusTheme(entry.status).chart} ${chart.offset}% ${end}%`],
      offset: end,
    }
  }, { values: [], offset: 0 }).values
  return (
          <section className="chart-card bg-white [border:1px_solid_#e2e8df] rounded-[11px] mb-[22px] overflow-hidden" aria-labelledby="chart-title">
            <div className="card-heading p-[23px_26px] flex items-center justify-between gap-[15px] [&_h2]:text-[17px] [&_h2]:[font-weight:650] [&_h2]:m-[0_0_7px] [&_h2]:tracking-[-.2px] [&_p]:text-[13px] [&_p]:text-[#84907f] [&_p]:m-0 max-[720px]:p-[20px]"><div><h2 id="chart-title">Stock by status</h2><p>Status breakdown across all current Y-jacks</p></div><button type="button" className="outline-button [border:1px_solid_#dbe4da] bg-[#fff] rounded-[6px] p-[9px_13px] text-[#476851] text-[13px] whitespace-nowrap [&:hover:not(:disabled)]:bg-[#edf4eb] [&:disabled]:opacity-[.5] [&:disabled]:cursor-default" aria-expanded={chartExpanded} aria-controls="stock-chart" onClick={() => setChartExpanded(expanded => !expanded)}>{chartExpanded ? 'Collapse chart' : 'Expand chart'} <span aria-hidden="true">{chartExpanded ? '\u2303' : '\u2304'}</span></button></div>
            <div id="stock-chart" hidden={!chartExpanded}>
            {loading ? <div className="chart-placeholder min-h-[220px] grid place-items-center text-[#83917e] p-[24px]" role="status">Loading stock breakdown...</div> : !data ? <div className="chart-placeholder min-h-[220px] grid place-items-center text-[#83917e] p-[24px]">Stock data is unavailable.</div> : !total ? <div className="chart-placeholder min-h-[220px] grid place-items-center text-[#83917e] p-[24px]">No current Y-jack stock to chart.</div> : <div className="chart-body flex items-center gap-[70px] p-[8px_55px_30px] max-[1100px]:gap-[30px] max-[1100px]:px-[26px] max-[720px]:flex-col max-[720px]:gap-[20px]">
              <div className="donut w-[200px] h-[200px] rounded-full grid place-items-center shrink-0 [&_>_div]:w-[152px] [&_>_div]:h-[152px] [&_>_div]:rounded-full [&_>_div]:bg-[#fff] [&_>_div]:flex [&_>_div]:flex-col [&_>_div]:items-center [&_>_div]:justify-center [&_strong]:text-[38px] [&_strong]:font-semibold [&_span]:text-[12px] [&_span]:text-[#81907b] [&_span]:mt-[5px]" role="img" aria-label={'Stock by status: ' + data.statuses.map(s => s.status + ': ' + s.total).join(', ')} style={{ background: 'conic-gradient(' + segments.join(',') + ')' }}><div><strong>{number(total)}</strong><span>Total Y-jacks</span></div></div>
              <div className="chart-legend flex-1 max-w-[620px] [&_>_p]:text-[#899680] [&_>_p]:text-[12px] [&_>_p]:mt-[15px] max-[720px]:w-full">{data.statuses.map(entry => <button key={entry.status} className={'legend-row w-full flex gap-[11px] items-center border-0 [border-bottom:1px_solid_#edf1e9] p-[13px_10px] bg-transparent text-[#5c715f] text-left text-[14px] [&.selected]:bg-[#f1f6ee] [&.selected]:rounded-[6px] [&:hover]:bg-[#f1f6ee] [&:hover]:rounded-[6px] [&_strong]:ml-auto [&_strong]:text-[#324f37] [&_small]:w-[42px] [&_small]:text-right [&_small]:text-[#86947f]' + (status === entry.status ? ' selected' : '')} aria-pressed={status === entry.status} onClick={() => { onStatusChange(status === entry.status ? '' : entry.status) }}><span className="legend-dot w-[9px] h-[9px] rounded-[3px] shrink-0" style={{ background: getStatusTheme(entry.status).chart }} /><span>{entry.status}</span><strong>{number(Number(entry.total))}</strong><small>{Math.round(Number(entry.total) / total * 100)}%</small></button>)}<p>Choose a status to filter the inventory below.</p></div>
            </div>}
            </div>
          </section>
  )
}
