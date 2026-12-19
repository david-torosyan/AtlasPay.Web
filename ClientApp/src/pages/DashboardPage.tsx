import { CurrencyFlag } from '../components/CurrencyFlag'
import {
  ArrowDownLeft,
  ArrowUpRight,
  Bell,
  Eye,
  EyeOff,
  Plus,
  RefreshCw,
  ShieldCheck,
  ChevronRight,
  WalletCards,
} from 'lucide-react'
import { useState } from 'react'
import { useAuth } from 'react-oidc-context'
import { Link } from 'react-router-dom'
import { EmptyState, PageHeader, LoadingBlock, Notice, shortId } from '../components/Common'
import { AnimatedMoney } from '../components/AnimatedMoney'
import { ExchangePanel } from '../components/ExchangePanel'
import { TransferHistory } from '../components/TransferHistory'
import { ActivityPanel } from '../components/ActivityPanel'
import { useAtlasState } from '../state'
import type { Currency, PublicConfig } from '../types'

export function DashboardPage({ config }: { config: PublicConfig }) {
  const auth = useAuth()
  const { accounts, loading, error, refresh } = useAtlasState()
  const [hidden, setHidden] = useState(false)
  const [currency, setCurrency] = useState<Currency>('USD')
  const [refreshing, setRefreshing] = useState(false)
  const currencies = [...new Set(accounts.map((account) => account.currency))]
  const selected = currencies.includes(currency) ? currency : (currencies[0] ?? 'USD')
  const total = accounts
    .filter((account) => account.currency === selected)
    .reduce((sum, account) => sum + account.balance, 0)
  const active = accounts.filter((account) => account.status === 'Active').length
  const frozen = accounts.filter((account) => account.status === 'Frozen').length
  const activeDegrees = accounts.length ? (active / accounts.length) * 360 : 0
  const frozenDegrees = accounts.length ? (frozen / accounts.length) * 360 : 0
  const name = auth.user?.profile.given_name || auth.user?.profile.name?.split(' ')[0] || 'there'
  const hour = new Date().getHours()
  const greeting = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening'
  async function reload() {
    setRefreshing(true)
    try {
      await refresh()
    } finally {
      setRefreshing(false)
    }
  }
  if (loading && !accounts.length)
    return (
      <div className="page">
        <LoadingBlock layout="dashboard" />
      </div>
    )
  const count = accounts.filter((account) => account.currency === selected).length
  return (
    <div className="page dashboard-page">
      <PageHeader
        title={`${greeting}, ${name}`}
        action={
          <div className="header-actions">
            <button className="button ghost" onClick={() => void reload()} disabled={refreshing}>
              <RefreshCw size={17} className={refreshing ? 'spin' : ''} />
              <span>{refreshing ? 'Refreshing…' : 'Refresh'}</span>
            </button>
            <Link className="button primary" to="/accounts" state={{ openAccount: true }}>
              <Plus size={18} /> Open an account
            </Link>
          </div>
        }
      />
      {error && <Notice>{error}</Notice>}
      {!!accounts.length && (
        <section className="overview-grid" aria-label="Your financial overview">
          <div className="balance-hero contours">
            <div className="balance-heading">
              Total balance
              <button
                className="icon-button"
                onClick={() => setHidden(!hidden)}
                aria-label={hidden ? 'Show balances' : 'Hide balances'}
                aria-pressed={hidden}
              >
                {hidden ? <EyeOff size={19} /> : <Eye size={19} />}
              </button>
            </div>
            <div className="balance-value">
              <AnimatedMoney value={total} currency={selected} hidden={hidden} />
            </div>
            <p>
              Across {count} {selected} {count === 1 ? 'account' : 'accounts'}
            </p>
            <div className="balance-footer">
              <div className="currency-tabs" role="group" aria-label="Balance currency">
                {currencies.map((item) => (
                  <button key={item} onClick={() => setCurrency(item)} aria-pressed={selected === item}>
                    {item}
                  </button>
                ))}
              </div>
              <Link to="/payments?type=transfer">
                Make a transfer <ArrowUpRight size={17} />
              </Link>
            </div>
          </div>
          <div className="panel account-health">
            <div className="panel-head">
              <h2>Account status</h2>
              <Link to="/accounts">Manage</Link>
            </div>
            <div className="health-summary">
              <div
                className="account-ring"
                style={{
                  background: `conic-gradient(var(--brand) ${activeDegrees}deg, var(--amber) ${activeDegrees}deg ${activeDegrees + frozenDegrees}deg, var(--line) ${activeDegrees + frozenDegrees}deg)`,
                }}
              >
                <span>
                  {accounts.length}
                  <small>total</small>
                </span>
              </div>
              <div className="account-legend">
                <span>
                  Active <b>{active}</b>
                </span>
                <span>
                  Frozen <b>{frozen}</b>
                </span>
                <span>
                  Other <b>{accounts.length - active - frozen}</b>
                </span>
              </div>
            </div>
          </div>
        </section>
      )}
      <div className="dashboard-grid">
        <section className="panel accounts-panel">
          <div className="panel-head">
            <h2>Your accounts</h2>
            <Link to="/accounts">View all</Link>
          </div>
          {accounts.length ? (
            <div className="account-list">
              {accounts.slice(0, 3).map((account) => (
                <Link to="/accounts" className="account-tile" key={account.accountId}>
                  <CurrencyFlag currency={account.currency} />
                  <div>
                    <strong>{account.currency} account</strong>
                    <small>{shortId(account.accountId)}</small>
                  </div>
                  <div className="account-tile-end">
                    <b>
                      <AnimatedMoney value={account.balance} currency={account.currency} hidden={hidden} />
                    </b>
                    <span className={`status ${account.status.toLowerCase()}`}>{account.status}</span>
                  </div>
                </Link>
              ))}
            </div>
          ) : error ? (
            <p>Accounts unavailable. Try refreshing.</p>
          ) : (
            <EmptyState
              icon={<WalletCards />}
              title="No accounts yet"
              message="Open a USD, EUR or AMD account to get started."
              action={
                <Link className="button secondary" to="/accounts" state={{ openAccount: true }}>
                  Open an account
                </Link>
              }
            />
          )}
        </section>
        <aside className="panel quick-panel">
          <div className="panel-head">
            <h2>Quick actions</h2>
          </div>
          <Link to="/payments?type=transfer">
            <span className="quick-icon">
              <ArrowUpRight />
            </span>
            Send money
            <ChevronRight />
          </Link>
          <Link to="/payments?type=withdraw">
            <span className="quick-icon">
              <ArrowDownLeft />
            </span>
            Withdraw funds
            <ChevronRight />
          </Link>
          <Link to="/notifications">
            <span className="quick-icon">
              <Bell />
            </span>
            Manage alerts
            <ChevronRight />
          </Link>
        </aside>
      </div>
      {(!error || !!accounts.length) && <TransferHistory config={config} compact hidden={hidden} />}
      <div className="dashboard-grid">
        <ExchangePanel />
        {(!error || !!accounts.length) && <ActivityPanel />}
      </div>
      <p className="workspace-note">
        <ShieldCheck size={15} /> Balances reflect the last successful refresh.
      </p>
    </div>
  )
}
