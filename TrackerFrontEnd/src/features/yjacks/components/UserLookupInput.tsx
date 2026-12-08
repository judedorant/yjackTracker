import { useEffect, useId, useState } from 'react'

type LookupUser = { ntlogin: string; name: string | null; ou: string | null }

export default function UserLookupInput({ id, value, onChange, onExpired }: {
  id: string
  value: string
  onChange: (value: string) => void
  onExpired: () => void
}) {
  const listId = useId()
  const [users, setUsers] = useState<LookupUser[]>([])
  const [selected, setSelected] = useState<LookupUser | null>(null)
  const [open, setOpen] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    const search = value.trim()
    if (search.length < 2 || selected?.ntlogin === value) return
    const controller = new AbortController()
    const timer = window.setTimeout(() => {
      setLoading(true)
      fetch('/api/users/lookup?search=' + encodeURIComponent(search), {
        headers: { Accept: 'application/json' }, credentials: 'same-origin', signal: controller.signal,
      }).then(async response => {
        if (response.status === 401) { onExpired(); return }
        const result = await response.json()
        if (!response.ok) throw new Error(result.message || 'Unable to search users.')
        if (!controller.signal.aborted) {
          setUsers(result.users)
          setOpen(true)
          setError('')
        }
      }).catch(reason => {
        if (!controller.signal.aborted) setError(reason instanceof Error ? reason.message : 'Unable to search users.')
      }).finally(() => { if (!controller.signal.aborted) setLoading(false) })
    }, 250)
    return () => { window.clearTimeout(timer); controller.abort() }
  }, [value, selected, onExpired])

  function updateValue(nextValue: string) {
    onChange(nextValue)
    setSelected(null)
    setUsers([])
    setOpen(nextValue.trim().length >= 2)
    setError('')
  }

  function chooseUser(user: LookupUser) {
    setSelected(user)
    onChange(user.ntlogin)
    setUsers([])
    setOpen(false)
    setError('')
  }

  return <div className="relative">
    <input id={id} type="text" role="combobox" aria-autocomplete="list" aria-controls={listId} aria-expanded={open && (loading || users.length > 0)} autoComplete="off" maxLength={50} value={value} onChange={event => updateValue(event.target.value)} onFocus={() => { if (users.length) setOpen(true) }} onBlur={() => setOpen(false)} placeholder="Search name or NT Login" />
    {open && <div id={listId} role="listbox" className="absolute z-20 mt-1 max-h-[220px] w-full overflow-y-auto rounded-md border border-[#dce5d8] bg-white p-1 shadow-[0_12px_30px_#173b3520]">
      {loading && <p className="m-0 px-3 py-2 text-[13px] font-normal text-[#718075]">Searching users...</p>}
      {!loading && users.map(user => {
        const ou = user.ou?.trim()
        return <button key={user.ntlogin} type="button" role="option" aria-selected={selected?.ntlogin === user.ntlogin} disabled={!ou} className="flex w-full items-center justify-between gap-4 rounded px-3 py-2.5 text-left hover:bg-[#edf4e9] focus-visible:bg-[#edf4e9] disabled:cursor-not-allowed disabled:bg-[#fafbf9] disabled:opacity-70" onMouseDown={event => event.preventDefault()} onClick={() => chooseUser(user)}><span className="min-w-0"><span className="flex min-w-0 items-center gap-2"><strong className="truncate text-[14px] text-[#294a37]">{user.name || user.ntlogin}</strong><span className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold ${ou ? 'bg-[#eaf3e5] text-[#4d7657]' : 'bg-[#fff0e8] text-[#935e43]'}`}>{ou || 'Inactive'}</span></span><small className="mt-0.5 block text-[12px] text-[#788872]">{user.ntlogin}</small></span><span className="shrink-0 text-[12px] text-[#5f826b]">{ou ? 'Select' : 'No OU'}</span></button>
      })}
      {!loading && !users.length && value.trim().length >= 2 && <p className="m-0 px-3 py-2 text-[13px] font-normal text-[#718075]">No matching users.</p>}
    </div>}
    {selected && <p className="mb-0 mt-1.5 text-[12px] font-normal text-[#5f7866]">Selected: {selected.name || selected.ntlogin} · {selected.ou?.trim()} · {selected.ntlogin}</p>}
    {error && <p className="mb-0 mt-1.5 text-[12px] font-normal text-[#935e43]">{error}</p>}
  </div>
}
