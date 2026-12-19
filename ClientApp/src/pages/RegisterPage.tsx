import { AppearanceControls } from '../components/WorkspaceTools'
import { signIn } from '../session'
import { Check, ChevronLeft, LoaderCircle, LockKeyhole, MailCheck } from 'lucide-react'
import { FormEvent, useState } from 'react'
import { useAuth } from 'react-oidc-context'
import { Link } from 'react-router-dom'
import { registerUser } from '../api'
import { Logo } from '../components/Logo'
import { Notice } from '../components/Common'

export function RegisterPage() {
  const auth = useAuth()
  const [values, setValues] = useState({ firstName: '', lastName: '', email: '' })
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string>()
  const [registeredEmail, setRegisteredEmail] = useState<string>()

  async function submit(event: FormEvent) {
    event.preventDefault()
    setSubmitting(true)
    setError(undefined)
    try {
      const result = await registerUser(values)
      setRegisteredEmail(result.email)
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Registration failed.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="auth-page">
      <section className="auth-aside landscape">
        <Logo />
        <div>
          <span className="eyebrow light">Welcome to AtlasPay</span>
          <p className="aside-title">Your money, in one place.</p>
          <p>Manage your day-to-day banking with AtlasPay.</p>
        </div>
        <ul>
          <li>
            <Check /> Create accounts in AMD, USD, or EUR
          </li>
          <li>
            <Check /> Review transfers before sending
          </li>
          <li>
            <Check /> Choose exactly which alerts you receive
          </li>
        </ul>
        <small>
          <LockKeyhole /> Your sign-in is protected by Keycloak
        </small>
      </section>
      <main className="auth-main">
        <div className="auth-tools">
          <Link to="/" className="back-link">
            <ChevronLeft size={18} /> Back to home
          </Link>
          <AppearanceControls />
        </div>
        {!registeredEmail ? (
          <div className="auth-card">
            <span className="eyebrow">Personal banking</span>
            <div className="auth-mobile-logo">
              <Logo />
            </div>
            <h1>Open your AtlasPay account</h1>
            <p>Enter your name and email to get started.</p>
            {error && <Notice>{error}</Notice>}
            <form onSubmit={submit}>
              <div className="form-row">
                <label>
                  First name
                  <input
                    required
                    autoComplete="given-name"
                    value={values.firstName}
                    onChange={(e) => setValues({ ...values, firstName: e.target.value })}
                  />
                  <span className="validation-hint">Enter your first name.</span>
                </label>
                <label>
                  Last name
                  <input
                    required
                    autoComplete="family-name"
                    value={values.lastName}
                    onChange={(e) => setValues({ ...values, lastName: e.target.value })}
                  />
                  <span className="validation-hint">Enter your last name.</span>
                </label>
              </div>
              <label>
                Email address
                <input
                  aria-describedby="email-help"
                  required
                  type="email"
                  autoComplete="email"
                  placeholder="you@example.com"
                  value={values.email}
                  onChange={(e) => setValues({ ...values, email: e.target.value })}
                />
                <span className="validation-hint">Enter a valid email address.</span>
              </label>
              <p id="email-help" className="form-hint">
                We’ll email you a secure link to verify your address and choose a password.
              </p>
              <button className="button primary full" disabled={submitting}>
                {submitting ? (
                  <>
                    <LoaderCircle className="spin" size={18} /> Creating account…
                  </>
                ) : (
                  'Create account'
                )}
              </button>
            </form>
            <p className="auth-switch">
              Already have an account?{' '}
              <button className="inline-button" onClick={() => void signIn(auth)}>
                Sign in
              </button>
            </p>
          </div>
        ) : (
          <div className="auth-card activation-card" role="status">
            <span className="activation-icon">
              <MailCheck />
            </span>
            <span className="eyebrow">One more step</span>
            <h1>Check your inbox</h1>
            <p>
              We sent an activation link to <strong>{registeredEmail}</strong>. Verify your email and choose a
              password in Keycloak, then come back to sign in.
            </p>
            <button className="button primary full" onClick={() => void signIn(auth)}>
              Continue to sign in
            </button>
            <Link to="/" className="button ghost full">
              Return home
            </Link>
          </div>
        )}
      </main>
    </div>
  )
}
