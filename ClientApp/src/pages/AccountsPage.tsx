import { CurrencyFlag } from '../components/CurrencyFlag'
import { AnimatedMoney } from '../components/AnimatedMoney'
import { Copy, Plus, RefreshCw, WalletCards, Snowflake, Sun, Sparkles, Send, Check } from 'lucide-react'
import { Link, useLocation } from 'react-router-dom'
import { FormEvent, useMemo, useState } from 'react'
import { useAuth } from 'react-oidc-context'
import { createApi } from '../api'
import { EmptyState, LoadingBlock, Modal, Notice, PageHeader, shortId } from '../components/Common'
import { useAtlasState } from '../state'
import type { Currency, PublicConfig } from '../types'

export function AccountsPage({ config }: { config: PublicConfig }) {
  const auth = useAuth()
  const { accounts, loading, error, refresh } = useAtlasState()
  const api = useMemo(() => createApi(config, auth.user!.access_token), [auth.user, config])
  const location = useLocation()
  const [modalOpen, setModalOpen] = useState(location.state?.openAccount === true)
  const currencyCount = new Set(accounts.map((account) => account.currency)).size
  const [currency, setCurrency] = useState<Currency>('USD')
  const [busy, setBusy] = useState(false)
  const [filter, setFilter] = useState('All')
  const [copied, setCopied] = useState<string>()
  const visible = filter === 'All' ? accounts : accounts.filter((account) => account.status === filter)
  const [message, setMessage] = useState<{ type: 'error' | 'success'; text: string }>()

  async function create(event: FormEvent) {
    event.preventDefault()
    setBusy(true)
    setMessage(undefined)
    try {
      await api.createAccount(currency)
      await refresh()
      setModalOpen(false)
      setMessage({ type: 'success', text: 'Account created. Activate it when you are ready to use it.' })
    } catch (reason) {
      setMessage({
        type: 'error',
        text: reason instanceof Error ? reason.message : 'Could not create the account.',
      })
    } finally {
      setBusy(false)
    }
  }

  async function setStatus(id: string, action: 'activate' | 'freeze' | 'unfreeze') {
    setBusy(true)
    setMessage(undefined)
    try {
      await api.setAccountStatus(id, action)
      await refresh()
      setMessage({
        type: 'success',
        text: `Account ${action === 'activate' ? 'activated' : action === 'freeze' ? 'frozen' : 'unfrozen'}.`,
      })
    } catch (reason) {
      setMessage({
        type: 'error',
        text: reason instanceof Error ? reason.message : 'Account status could not be changed.',
      })
    } finally {
      setBusy(false)
    }
  }

  if (loading)
    return (
      <div className="page">
        <LoadingBlock layout="accounts" />
      </div>
    )
  return (
    <div className="page">
      <PageHeader
        title="Accounts"
        description="Manage balances, currencies and account status."
        action={
          <button
            className="button primary"
            onClick={() => {
              setMessage(undefined)
              setModalOpen(true)
            }}
          >
            <Plus size={18} /> Open an account
          </button>
        }
      />
      {error && <Notice>{error}</Notice>}
      {message && !modalOpen && (
        <Notice type={message.type} onClose={() => setMessage(undefined)}>
          {message.text}
        </Notice>
      )}
      {accounts.length > 0 && (
        <div className="account-collection-tools">
          <div className="history-filters" role="group" aria-label="Filter accounts">
            {['All', 'Active', 'Pending', 'Frozen', 'Closed'].map((status) => (
              <button
                key={status}
                aria-pressed={filter === status}
                className={filter === status ? 'active' : ''}
                onClick={() => setFilter(status)}
              >
                {status}
                <span>
                  {status === 'All'
                    ? accounts.length
                    : accounts.filter((account) => account.status === status).length}
                </span>
              </button>
            ))}
          </div>
          <small>
            {currencyCount} {currencyCount === 1 ? 'currency' : 'currencies'}
          </small>
        </div>
      )}
      {accounts.length ? (
        visible.length ? (
          <section className="account-grid">
            {visible.map((account) => (
              <article className="bank-card panel" key={account.accountId}>
                <div className="bank-card-top">
                  <span className="account-currency">
                    <CurrencyFlag currency={account.currency} /> {account.currency} account
                  </span>
                  <span className={`status ${account.status.toLowerCase()}`}>{account.status}</span>
                </div>
                <p>Account balance</p>
                <strong>
                  <AnimatedMoney value={account.balance} currency={account.currency} />
                </strong>
                <div className="account-number">
                  <span>{shortId(account.accountId)}</span>
                  <button
                    className="icon-button"
                    onClick={() =>
                      void navigator.clipboard
                        .writeText(account.accountId)
                        .then(() => {
                          setCopied(account.accountId)
                          setMessage({ type: 'success', text: 'Account ID copied.' })
                        })
                        .catch(() =>
                          setMessage({
                            type: 'error',
                            text: 'Copy is unavailable in this browser. You can select the account ID from your transfer details.',
                          }),
                        )
                    }
                    aria-label="Copy account ID"
                  >
                    {copied === account.accountId ? <Check size={16} /> : <Copy size={16} />}
                  </button>
                </div>
                <div className="bank-card-actions">
                  {account.status === 'Pending' && (
                    <button disabled={busy} onClick={() => void setStatus(account.accountId, 'activate')}>
                      <Sparkles size={15} /> Activate
                    </button>
                  )}
                  {account.status === 'Active' && (
                    <button disabled={busy} onClick={() => void setStatus(account.accountId, 'freeze')}>
                      <Snowflake size={15} /> Freeze
                    </button>
                  )}
                  {account.status === 'Frozen' && (
                    <button disabled={busy} onClick={() => void setStatus(account.accountId, 'unfreeze')}>
                      <Sun size={15} /> Unfreeze
                    </button>
                  )}
                  <button disabled={busy} onClick={() => void refresh()}>
                    <RefreshCw size={15} /> Refresh
                  </button>
                  {account.status === 'Active' && (
                    <Link to={`/payments?type=transfer&account=${encodeURIComponent(account.accountId)}`}>
                      <Send size={15} /> Send
                    </Link>
                  )}
                </div>
              </article>
            ))}
          </section>
        ) : (
          <EmptyState
            icon={<WalletCards />}
            title={`No ${filter.toLowerCase()} accounts.`}
            message="Try a different status or view all accounts."
            action={
              <button className="button secondary" onClick={() => setFilter('All')}>
                See all accounts
              </button>
            }
          />
        )
      ) : error ? null : (
        <EmptyState
          icon={<WalletCards />}
          title="No accounts yet"
          message="Choose USD, EUR or AMD for your first account."
          action={
            <button
              className="button primary"
              onClick={() => {
                setMessage(undefined)
                setModalOpen(true)
              }}
            >
              <Plus size={18} /> Open an account
            </button>
          }
        />
      )}
      {modalOpen && (
        <Modal
          title="Open an account"
          onClose={() => {
            if (!busy) setModalOpen(false)
          }}
        >
          <p className="modal-description">Choose the currency for this account.</p>
          {message?.type === 'error' && <Notice>{message.text}</Notice>}
          <form onSubmit={create}>
            <div className="currency-options" role="group" aria-label="New account currency">
              {(['USD', 'EUR', 'AMD'] as Currency[]).map((value) => (
                <button
                  key={value}
                  type="button"
                  disabled={busy}
                  aria-pressed={currency === value}
                  className={currency === value ? 'selected' : ''}
                  onClick={() => setCurrency(value)}
                >
                  <CurrencyFlag currency={value} />
                  <strong>{value}</strong>
                  <small>{value === 'USD' ? 'US dollar' : value === 'EUR' ? 'Euro' : 'Armenian dram'}</small>
                </button>
              ))}
            </div>
            <p className="form-hint">
              Your new account starts pending. Activate it here whenever you’re ready.
            </p>
            <div className="modal-actions">
              <button
                type="button"
                className="button ghost"
                disabled={busy}
                onClick={() => setModalOpen(false)}
              >
                Cancel
              </button>
              <button className="button primary" disabled={busy}>
                {busy ? 'Opening…' : 'Open account'}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  )
}
