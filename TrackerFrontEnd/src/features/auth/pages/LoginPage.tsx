import { useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { authRequest } from '../api'
import type { AuthUser } from '../types'
import LoginIntro from '../components/LoginIntro'

export default function LoginPage({ onSignedIn, checkingSession, notice, setNotice }: {
  onSignedIn: (user: AuthUser) => void; checkingSession: boolean; notice: string; setNotice: (notice: string) => void
}) {
  const [showPassword, setShowPassword] = useState(false)
  const [ntLogin, setNtLogin] = useState('')
  const [password, setPassword] = useState('')
  const [errors, setErrors] = useState<{ ntLogin?: string; password?: string }>({})
  const ntLoginRef = useRef<HTMLInputElement>(null)
  const passwordRef = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy || checkingSession) return
    const nextErrors: typeof errors = {}
    if (!ntLogin.trim()) nextErrors.ntLogin = 'Enter your NT Login.'
    if (!password) nextErrors.password = 'Enter your password.'
    setErrors(nextErrors)
    setNotice('')
    if (nextErrors.ntLogin) ntLoginRef.current?.focus()
    else if (nextErrors.password) passwordRef.current?.focus()
    else {
      setBusy(true)
      try {
        const result = await authRequest('login', { ntlogin: ntLogin.trim(), password })
        onSignedIn(result.user)
        setPassword('')
        setShowPassword(false)
      } catch (error) {
        setNotice(error instanceof Error ? error.message : 'Unable to sign in. Please try again.')
      } finally { setBusy(false) }
    }
  }

  return (
    <main className="login-page min-h-[100svh] grid [grid-template-columns:1fr_1fr] max-[680px]:[grid-template-columns:1fr]">
      <LoginIntro />
      <section className="form-panel p-[48px_10%_39px] flex flex-col max-[900px]:p-[39px_8%_32px] max-[680px]:p-[24px] max-[680px]:min-h-[calc(100svh_-_82px)]" aria-labelledby="login-heading">
        <div className="form-topline text-[#839088] text-[12px] tracking-[1.7px] text-right max-[680px]:text-left max-[680px]:text-[11px]">YOUR EQUIPMENT TRACKER</div>
        <div className="login-content w-full max-w-[380px] m-auto p-[65px_0_45px] [&_>_h2]:m-[0_0_10px] [&_>_h2]:text-[38px] [&_>_h2]:font-semibold [&_>_h2]:tracking-[-1.2px] max-[900px]:[&_>_h2]:text-[32px] max-[680px]:p-[42px_0]">
          <span className="welcome-icon grid place-items-center bg-[#edf2eb] [border:1px_solid_#e0e8de] rounded-[13px] w-[48px] h-[48px] text-[28px] text-[#447b61] mb-[25px]" aria-hidden="true">↗</span>
          <h2 id="login-heading">Welcome back.</h2>
          <p className="form-description text-[16px] text-[#78817b] m-[0_0_35px]">Sign in to manage your headsets and Y-jacks.</p>
          <form onSubmit={handleSubmit} noValidate>
            <div className="field-group mb-[22px] [&_label]:block [&_label]:mb-[9px] [&_label]:text-[14px] [&_label]:font-semibold [&_input]:w-full [&_input]:h-[49px] [&_input]:[border:1px_solid_#dce2dc] [&_input]:rounded-[7px] [&_input]:p-[0_14px] [&_input]:text-[#253c32] [&_input]:bg-[#fff] [&_input]:text-[15px] [&_input]:[transition:border-color_.15s,_box-shadow_.15s] [&_input::placeholder]:text-[#929a93] [&_input:focus]:[outline:none] [&_input:focus]:[border-color:#4b8871] [&_input:focus]:[box-shadow:0_0_0_3px_#47846e19] [&_input[aria-invalid='true']]:[border-color:#b84e48]">
              <label htmlFor="ntLogin">NT Login</label>
              <input ref={ntLoginRef} id="ntLogin" name="ntLogin" type="text" autoComplete="username" placeholder="Enter your NT Login" autoCapitalize="none" spellCheck={false} value={ntLogin} required aria-invalid={!!errors.ntLogin} aria-describedby={errors.ntLogin ? 'ntLogin-error' : undefined} onChange={(event) => { setNtLogin(event.target.value); setErrors((current) => ({ ...current, ntLogin: undefined })); setNotice('') }} />
              {errors.ntLogin && <p className="field-error text-[#aa3f39] text-[14px] m-[7px_0_0]" id="ntLogin-error">{errors.ntLogin}</p>}
            </div>
            <div className="field-group mb-[22px] [&_label]:block [&_label]:mb-[9px] [&_label]:text-[14px] [&_label]:font-semibold [&_input]:w-full [&_input]:h-[49px] [&_input]:[border:1px_solid_#dce2dc] [&_input]:rounded-[7px] [&_input]:p-[0_14px] [&_input]:text-[#253c32] [&_input]:bg-[#fff] [&_input]:text-[15px] [&_input]:[transition:border-color_.15s,_box-shadow_.15s] [&_input::placeholder]:text-[#929a93] [&_input:focus]:[outline:none] [&_input:focus]:[border-color:#4b8871] [&_input:focus]:[box-shadow:0_0_0_3px_#47846e19] [&_input[aria-invalid='true']]:[border-color:#b84e48]">
              <label htmlFor="password">Password</label>
              <div className="password-field relative [&_input]:pr-[50px]">
                <input ref={passwordRef} id="password" name="password" type={showPassword ? 'text' : 'password'} autoComplete="current-password" placeholder="Enter your password" value={password} required aria-invalid={!!errors.password} aria-describedby={errors.password ? 'password-error' : undefined} onChange={(event) => { setPassword(event.target.value); setErrors((current) => ({ ...current, password: undefined })); setNotice('') }} />
                <button className="password-toggle absolute top-[3px] right-[3px] w-[43px] h-[43px] border-0 bg-transparent text-[#7d8a80] rounded-[5px] grid place-items-center [&:hover]:text-[#245c48] [&:hover]:bg-[#f0f5ef] [&_svg]:w-[19px] [&_svg]:h-[19px]" type="button" aria-label={showPassword ? 'Hide password' : 'Show password'} aria-pressed={showPassword} onClick={() => setShowPassword(!showPassword)}>
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z" /><circle cx="12" cy="12" r="3" />{showPassword && <path d="m3 3 18 18" />}</svg>
                </button>
              </div>
              {errors.password && <p className="field-error text-[#aa3f39] text-[14px] m-[7px_0_0]" id="password-error">{errors.password}</p>}
            </div>
            <div className="form-options flex items-center justify-between gap-[12px] text-[13px] mt-[-5px] mb-[26px] text-[#78817b]"><span>Good to have you here.</span><button type="button" className="text-button border-0 bg-transparent text-[#31735b] p-[4px_0] text-[inherit] font-semibold [&:hover]:underline [&:hover]:[text-underline-offset:3px]" onClick={() => setNotice('Password reset is not available yet. Please contact your workspace administrator for help.')}>Forgot password?</button></div>
            <button type="submit" className="submit-button flex items-center justify-center relative w-full h-[49px] [border:1px_solid_#245d48] bg-[#285f4d] text-[white] rounded-[7px] text-[15px] font-semibold [transition:background_.15s,_transform_.15s] [&:hover]:bg-[#1d4d3d] [&:active]:[transform:translateY(1px)] [&_>_span]:absolute [&_>_span]:right-[18px] [&_>_span]:text-[20px] [&_>_span]:font-normal [&:disabled]:opacity-[.65] [&:disabled]:cursor-wait" disabled={busy || checkingSession}>{checkingSession ? 'Checking session…' : busy ? 'Signing in…' : 'Sign in'}<span aria-hidden="true">→</span></button>
            <div className="notice text-[14px] leading-[1.6] text-[#426953] [&:not(:empty)]:[border:1px_solid_#d5e4d6] [&:not(:empty)]:bg-[#eff5ed] [&:not(:empty)]:rounded-[7px] [&:not(:empty)]:p-[12px] [&:not(:empty)]:mt-[16px]" role="status" aria-live="polite">{notice}</div>
          </form>
          <div className="access-help mt-[32px] pt-[26px] [border-top:1px_solid_#e5e9e2] text-center text-[#7d867e] text-[13px] leading-[1.8] [&_.text-button]:block [&_.text-button]:m-[3px_auto_0]">New to Tracker? <button className="text-button border-0 bg-transparent text-[#31735b] p-[4px_0] text-[inherit] font-semibold [&:hover]:underline [&:hover]:[text-underline-offset:3px]" type="button" onClick={() => setNotice('Please ask your workspace administrator for an account. Account registration is not available yet.')}>Contact your administrator <span aria-hidden="true">↗</span></button></div>
        </div>
        <footer className="form-footer flex justify-between flex-wrap gap-[12px] text-[12px] text-[#879087] max-[680px]:pt-[12px]"><span>© {new Date().getFullYear()} Tracker</span><span>Your equipment, accounted for.</span></footer>
      </section>
    </main>
  )
}
