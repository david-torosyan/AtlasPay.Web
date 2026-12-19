import { BellRing, Mail, MessageSquareText, Smartphone } from 'lucide-react'
import { useAuth } from 'react-oidc-context'
import { useEffect, useMemo, useState } from 'react'
import { createApi } from '../api'
import { LoadingBlock, Notice, PageHeader, shortId } from '../components/Common'
import { useAtlasState } from '../state'
import type {
  DeliveryChannel,
  NotificationChannel,
  NotificationPreference,
  NotificationType,
  PublicConfig,
} from '../types'

const notificationTypes: { value: NotificationType; label: string; detail: string }[] = [
  { value: 'MoneyDeposited', label: 'Money deposited', detail: 'When funds are credited to your account' },
  { value: 'MoneyWithdrawn', label: 'Money withdrawn', detail: 'When money leaves through a withdrawal' },
  { value: 'MoneyTransferred', label: 'Money transferred', detail: 'When a transfer completes' },
  { value: 'SecurityAlert', label: 'Security alerts', detail: 'Important account security information' },
  { value: 'TransferReversed', label: 'Transfer reversed', detail: 'When a transfer is reversed' },
]
const icons = { Email: Mail, Sms: MessageSquareText, Push: Smartphone }

export function NotificationsPage({ config }: { config: PublicConfig }) {
  const auth = useAuth()
  const { profile, accounts, error: profileError } = useAtlasState()
  const api = useMemo(() => createApi(config, auth.user!.access_token), [auth.user, config])
  const [channels, setChannels] = useState<NotificationChannel[]>([])
  const [preferences, setPreferences] = useState<NotificationPreference[]>([])
  const [accountPreferences, setAccountPreferences] = useState<NotificationPreference[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string>()
  const [busyKey, setBusyKey] = useState<string>()
  const [selectedAccount, setSelectedAccount] = useState('')

  useEffect(() => {
    if (!selectedAccount && accounts.length) setSelectedAccount(accounts[0].accountId)
  }, [accounts, selectedAccount])
  useEffect(() => {
    if (!profile) return
    setLoading(true)
    Promise.all([api.getChannels(), api.getPreferences(profile.id), api.getAccountPreferences(profile.id)])
      .then(([nextChannels, nextPreferences, nextAccountPreferences]) => {
        setChannels(nextChannels)
        setPreferences(nextPreferences)
        setAccountPreferences(nextAccountPreferences)
      })
      .catch((reason: Error) => setError(reason.message))
      .finally(() => setLoading(false))
  }, [api, profile])

  function enabled(type: NotificationType, channel: DeliveryChannel, accountId?: string) {
    const source = accountId ? accountPreferences : preferences
    return source.some(
      (item) =>
        item.notificationType === type &&
        item.channel === channel &&
        item.enabled &&
        (!accountId || item.accountId === accountId),
    )
  }

  async function toggle(type: NotificationType, channel: DeliveryChannel, accountId?: string) {
    if (!profile) return
    const key = `${accountId ?? 'global'}-${type}-${channel}`
    const next = !enabled(type, channel, accountId)
    setBusyKey(key)
    setError(undefined)
    try {
      if (accountId) {
        await api.setAccountPreference(profile.id, accountId, type, channel, next)
        setAccountPreferences((current) => [
          ...current.filter(
            (item) =>
              !(item.accountId === accountId && item.notificationType === type && item.channel === channel),
          ),
          { accountId, notificationType: type, channel, enabled: next },
        ])
      } else {
        await api.setPreference(profile.id, type, channel, next)
        setPreferences((current) => [
          ...current.filter((item) => !(item.notificationType === type && item.channel === channel)),
          { notificationType: type, channel, enabled: next },
        ])
      }
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Preference could not be saved.')
    } finally {
      setBusyKey(undefined)
    }
  }

  if (!profile && profileError)
    return (
      <div className="page">
        <PageHeader title="Notifications" />
        <Notice>{profileError}</Notice>
      </div>
    )
  if (loading || !profile)
    return (
      <div className="page">
        <LoadingBlock layout="notifications" label="Loading notification preferences…" />
      </div>
    )
  const activeChannels = channels.filter((channel) => channel.isActive)
  function preferenceTable(accountId?: string) {
    return (
      <div
        className="preference-table"
        style={{
          gridTemplateColumns: `minmax(0,1fr) repeat(${activeChannels.length},var(--channel-width))`,
        }}
      >
        <div className="preference-header">
          <span>Notification</span>
          {activeChannels.map(({ channel }) => (
            <span key={channel}>{channel === 'Sms' ? 'SMS' : channel}</span>
          ))}
        </div>
        {notificationTypes.map((type) => (
          <div className="preference-row" key={type.value}>
            <div>
              <strong>{type.label}</strong>
              <small>{accountId ? 'Override for this account' : type.detail}</small>
            </div>
            {activeChannels.map(({ channel }) => {
              const key = [accountId ?? 'global', type.value, channel].join('-')
              return (
                <label className="switch" key={channel}>
                  <input
                    type="checkbox"
                    role="switch"
                    aria-busy={busyKey === key}
                    aria-label={[type.label, channel, accountId ? 'selected account' : 'all accounts'].join(
                      ', ',
                    )}
                    checked={enabled(type.value, channel, accountId)}
                    disabled={busyKey === key}
                    onChange={() => void toggle(type.value, channel, accountId)}
                  />
                  <span />
                </label>
              )
            })}
          </div>
        ))}
      </div>
    )
  }
  return (
    <div className="page">
      <PageHeader title="Notifications" description="Choose how AtlasPay keeps you informed." />
      {error && <Notice onClose={() => setError(undefined)}>{error}</Notice>}
      <section className="channel-strip">
        <div>
          <span className="channel-main-icon">
            <BellRing />
          </span>
          <div>
            <strong>Available channels</strong>
            <p>Changes are saved automatically.</p>
          </div>
        </div>
        <div className="channel-badges">
          {channels.map(({ channel, isActive }) => {
            const Icon = icons[channel]
            return (
              <span className={isActive ? 'active' : 'inactive'} key={channel}>
                <Icon /> {channel === 'Sms' ? 'SMS' : channel} · {isActive ? 'Available' : 'Unavailable'}
              </span>
            )
          })}
        </div>
      </section>
      {!activeChannels.length ? (
        error ? null : (
          <Notice type="info">No notification channels are currently active.</Notice>
        )
      ) : (
        <>
          <section className="panel preference-panel">
            <div className="panel-head">
              <div>
                <span className="eyebrow">Default settings</span>
                <h2>All accounts</h2>
              </div>
            </div>
            {preferenceTable()}
          </section>
          {accounts.length > 0 && (
            <section className="panel preference-panel">
              <div className="panel-head">
                <div>
                  <span className="eyebrow">Account overrides</span>
                  <h2>Specific account</h2>
                </div>
                <select
                  aria-label="Account for notification overrides"
                  className="compact-select"
                  value={selectedAccount}
                  onChange={(e) => setSelectedAccount(e.target.value)}
                >
                  {accounts.map((account) => (
                    <option value={account.accountId} key={account.accountId}>
                      {account.currency} · {shortId(account.accountId)}
                    </option>
                  ))}
                </select>
              </div>
              {preferenceTable(selectedAccount)}
            </section>
          )}
        </>
      )}
    </div>
  )
}
