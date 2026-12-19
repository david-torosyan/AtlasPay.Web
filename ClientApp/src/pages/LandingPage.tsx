import { ArrowRight, ArrowLeftRight, BellRing, Globe2, ShieldCheck, Wallet } from 'lucide-react'
import { useAuth } from 'react-oidc-context'
import { Link } from 'react-router-dom'
import { signIn } from '../session'
import { AccountPreview } from '../components/AccountPreview'
import { ExchangePanel } from '../components/ExchangePanel'
import { AppearanceControls } from '../components/WorkspaceTools'
import { Logo } from '../components/Logo'

const features = [
  {
    icon: Wallet,
    title: 'Multi-currency accounts',
    text: 'Keep separate balances in US dollars, euros and Armenian drams.',
  },
  {
    icon: ArrowLeftRight,
    title: 'Simple transfers',
    text: 'Review the details before you send and track each transfer in your history.',
  },
  {
    icon: BellRing,
    title: 'Personalized alerts',
    text: 'Choose which updates you receive and how you get them for each account.',
  },
]

export function LandingPage() {
  const auth = useAuth()
  return (
    <div className="landing">
      <a className="skip-link" href="#home">
        Skip to content
      </a>
      <nav className="landing-nav wrap" aria-label="Main">
        <Link to="/" aria-label="AtlasPay home">
          <Logo />
        </Link>
        <div className="public-nav-links">
          <a href="#possibilities">Features</a>
          <a href="#currency-perspective">Currencies</a>
        </div>
        <div className="nav-actions">
          <AppearanceControls />
          <button className="sign-in-link" onClick={() => void signIn(auth)}>
            Sign in
          </button>
          <Link to="/register" className="button primary">
            Get started <ArrowRight size={17} />
          </Link>
        </div>
      </nav>
      <main id="home">
        <section className="hero landscape">
          <div className="wrap hero-layout">
            <div className="hero-copy">
              <span className="hero-kicker">
                <Globe2 size={17} /> Multi-currency banking
              </span>
              <h1>
                Your money,
                <br />
                <em>in one place.</em>
              </h1>
              <p>
                Manage your accounts, send money and track transfers across USD, EUR and AMD with AtlasPay.
              </p>
              <div className="hero-actions">
                <Link to="/register" className="button primary large">
                  Open an account <ArrowRight size={19} />
                </Link>
                <button className="button ghost large" onClick={() => void signIn(auth)}>
                  Sign in
                </button>
              </div>
              <span className="trust-row">
                <ShieldCheck size={17} /> Secure sign-in with Keycloak
              </span>
            </div>
            <AccountPreview />
          </div>
        </section>
        <section className="features wrap" id="possibilities" aria-label="Features">
          {features.map(({ icon: Icon, title, text }) => (
            <article key={title}>
              <span className="feature-icon">
                <Icon size={25} />
              </span>
              <h2>{title}</h2>
              <p>{text}</p>
            </article>
          ))}
        </section>
        <div id="currency-perspective">
          <div className="wrap">
            <ExchangePanel compact />
          </div>
        </div>
        <section className="invitation wrap">
          <h2>Ready to get started?</h2>
          <Link className="button primary large" to="/register">
            Create an account <ArrowRight size={18} />
          </Link>
        </section>
      </main>
      <footer className="wrap">
        <Logo />
        <nav aria-label="Explore">
          <a href="#possibilities">Features</a>
          <a href="#currency-perspective">Currencies</a>
        </nav>
        <span>© {new Date().getFullYear()} AtlasPay</span>
      </footer>
    </div>
  )
}
