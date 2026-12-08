import { useEffect } from 'react'

export default function SuccessToast({ message, onClose }: { message: string; onClose: () => void }) {
  useEffect(() => {
    const timeout = window.setTimeout(onClose, 5000)
    return () => window.clearTimeout(timeout)
  }, [onClose])

  return <div className="fixed top-5 right-5 z-50 flex w-[min(390px,_calc(100%_-_32px))] items-start gap-3 rounded-xl border border-[#cfe1d2] bg-white p-4 text-[#244b38] shadow-[0_16px_45px_#18382c2b]" role="status" aria-live="polite">
    <span className="grid size-8 shrink-0 place-items-center rounded-full bg-[#e4f2e5] text-base text-[#337153]" aria-hidden="true">✓</span>
    <div className="min-w-0 flex-1"><strong className="block text-sm">Completed successfully</strong><p className="mt-1 text-sm leading-5 text-[#63776a]">{message}</p></div>
    <button type="button" className="rounded p-1 text-[#738279] hover:bg-[#f0f5ef]" aria-label="Dismiss confirmation" onClick={onClose}>&times;</button>
  </div>
}
