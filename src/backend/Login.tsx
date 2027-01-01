import type { AuthError } from '@supabase/supabase-js'
import { useEffect, useState, type ReactNode } from 'react'
import { AppError, UserError } from '../errors'
import { latinDigits } from '../format'
import { t } from '../i18n'
import { CopyButton, Field, Logo, Ltr, Notice, useAction } from '../ui'
import { rpc, supabase } from './supabase'

type Step =
  | { name: 'wait' }
  | { name: 'password' }
  | { name: 'code'; factorId: string }
  | { name: 'enrol'; factorId: string; qr: string; secret: string }

function authError(e: AuthError): Error {
  if (e.code === 'invalid_credentials') return new UserError(t('البريد أو كلمة المرور غير صحيحة.', 'The email or password is wrong.'))
  if (e.code === 'mfa_verification_failed') return new UserError(t('الرمز غير صحيح أو انتهى وقته. أدخل الرمز الظاهر الآن في التطبيق.', 'The code is wrong or expired. Enter the one the app shows now.'))
  if (e.code === 'mfa_challenge_expired') return new UserError(t('انتهت مهلة التحقق. أدخل رمزاً جديداً.', 'The check timed out. Enter a new code.'))
  if (e.status === 429) return new UserError(t('محاولات كثيرة. انتظر دقيقة ثم حاول مرة أخرى.', 'Too many attempts. Wait a minute and try again.'))
  if (!e.status || e.status >= 500) return new AppError('offline')
  return new UserError(t(`تعذّر تسجيل الدخول (${e.code ?? e.status}).`, `Could not sign in (${e.code ?? e.status}).`))
}

/** Decides what is still missing for the current session. Null means both steps are done. */
async function nextStep(): Promise<Step | null> {
  const { data: { session } } = await supabase.auth.getSession()
  if (!session) return { name: 'password' }
  const level = await supabase.auth.mfa.getAuthenticatorAssuranceLevel()
  if (level.error) throw authError(level.error)
  if (level.data.currentLevel === 'aal2') return null
  const factors = await supabase.auth.mfa.listFactors()
  if (factors.error) throw authError(factors.error)
  const ready = factors.data.totp[0]
  if (ready) return { name: 'code', factorId: ready.id }
  // Leftovers of an enrolment that was never finished would block a new one.
  for (const f of factors.data.all.filter((f) => f.status !== 'verified')) await supabase.auth.mfa.unenroll({ factorId: f.id })
  const enrol = await supabase.auth.mfa.enroll({ factorType: 'totp', friendlyName: 'Folio Admin', issuer: 'Folio Admin' })
  if (enrol.error) throw authError(enrol.error)
  const svg = enrol.data.totp.qr_code.replace(/^data:image\/svg\+xml;utf-8,/, '')
  const qr = svg.startsWith('data:') ? svg : `data:image/svg+xml;utf-8,${encodeURIComponent(svg)}`
  return { name: 'enrol', factorId: enrol.data.id, qr, secret: enrol.data.totp.secret }
}

// Effects may run twice; one shared check keeps enrolment from being started twice.
let starting: Promise<Step | null> | null = null

export function Login({ onReady }: { onReady: (userId: string) => void }) {
  const [step, setStep] = useState<Step>({ name: 'wait' })
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [code, setCode] = useState('')
  const { busy, error, run, setError } = useAction()

  const advance = async () => {
    starting ??= nextStep().finally(() => (starting = null))
    const step = await starting
    if (step) return setStep(step)
    // The server has the last word on who is an admin.
    if (!(await rpc<boolean>('is_admin', {}, false))) {
      await supabase.auth.signOut({ scope: 'local' })
      setStep({ name: 'password' })
      throw new UserError(t('هذا الحساب ليس حساب مدير.', 'This account is not an administrator.'))
    }
    const { data } = await supabase.auth.getSession()
    if (data.session) onReady(data.session.user.id)
    else setStep({ name: 'password' })
  }
  useEffect(() => void run(advance), [])

  const signIn = () =>
    run(async () => {
      const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
      if (error) throw authError(error)
      setPassword('')
      await advance()
    })
  const verify = (factorId: string) =>
    run(async () => {
      const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId, code })
      setCode('')
      if (error) throw authError(error)
      await advance()
    })
  const restart = async () => {
    await supabase.auth.signOut({ scope: 'local' })
    setCode('')
    setError(null)
    setStep({ name: 'password' })
  }

  const frame = (title: string, onSubmit: () => void, action: string, children: ReactNode, back = false) => (
    <main className="gate">
      <Logo />
      <form className="card" onSubmit={(e) => { e.preventDefault(); onSubmit() }}>
        <h1>{title}</h1>
        {children}
        {error && <Notice tone="bad">{error}</Notice>}
        <button className="primary" disabled={busy}>{busy ? t('لحظة…', 'One moment…') : action}</button>
        {back && <button type="button" className="link" disabled={busy} onClick={() => void restart()}>{t('الدخول بحساب آخر', 'Use another account')}</button>}
      </form>
    </main>
  )
  const codeField = (
    <Field label={t('الرمز من تطبيق المصادقة (6 أرقام)', 'Code from the authenticator app (6 digits)')}>
      <input
        className="mono code-input" dir="ltr" inputMode="numeric" autoComplete="one-time-code" autoFocus required
        value={code} onChange={(e) => setCode(latinDigits(e.target.value).replace(/\D/g, '').slice(0, 6))} pattern="[0-9]{6}" title={t('6 أرقام', '6 digits')}
      />
    </Field>
  )

  if (step.name === 'wait') {
    return error
      ? frame(t('تعذّر فتح الموقع', 'The site could not open'), () => void run(advance), t('إعادة المحاولة', 'Try again'), null, true)
      : <main className="gate"><Logo /><p role="status">{t('لحظة…', 'One moment…')}</p></main>
  }
  if (step.name === 'password')
    return frame(t('تسجيل الدخول', 'Sign in'), () => void signIn(), t('متابعة', 'Continue'), (
      <>
        <Field label={t('البريد الإلكتروني', 'Email')}>
          <input type="email" dir="ltr" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} />
        </Field>
        <Field label={t('كلمة المرور', 'Password')}>
          <input type="password" dir="ltr" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
        </Field>
      </>
    ))
  if (step.name === 'code') return frame(t('التحقق بخطوتين', 'Two-step sign-in'), () => void verify(step.factorId), t('دخول', 'Sign in'), codeField, true)
  return frame(t('تفعيل التحقق بخطوتين', 'Turn on two-step sign-in'), () => void verify(step.factorId), t('تفعيل ودخول', 'Turn on and sign in'), (
    <>
      <p>{t('هذه الخطوة مرة واحدة فقط. افتح تطبيق Google Authenticator أو ما يشبهه على هاتفك وامسح هذا الرمز.', 'You do this only once. Open Google Authenticator or a similar app on your phone and scan this code.')}</p>
      <img className="qr" src={step.qr} alt={t('رمز QR لتطبيق المصادقة', 'QR code for the authenticator app')} width="200" height="200" />
      <p>{t('إذا تعذّر المسح أدخل هذا المفتاح يدوياً في التطبيق:', 'If you can’t scan it, type this key into the app:')}</p>
      <p className="secret"><Ltr>{step.secret}</Ltr> <CopyButton text={step.secret} /></p>
      <Notice tone="warn">{t('احفظ هذا المفتاح في مكان آمن. إذا ضاع هاتفك فلن تتمكن من الدخول بدونه.', 'Keep this key somewhere safe. If you lose your phone you can’t sign in without it.')}</Notice>
      {codeField}
    </>
  ), true)
}
