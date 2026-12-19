import { Check, Pause, Play } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useAppearance } from '../appearance'
import { CurrencyFlag } from './CurrencyFlag'
import { Logo } from './Logo'

const examples = [
  { currency: 'USD', title: 'US dollar', balance: '$24,680.50' },
  { currency: 'EUR', title: 'Euro', balance: '€18,450.75' },
  { currency: 'AMD', title: 'Armenian dram', balance: '֏9,575,000.00' },
] as const

export function AccountPreview() {
  const { motion } = useAppearance()
  const [index, setIndex] = useState(0)
  const [paused, setPaused] = useState(false)
  const [foreground, setForeground] = useState(!document.hidden)
  const example = examples[index]
  useEffect(() => {
    const visibility = () => setForeground(!document.hidden)
    document.addEventListener('visibilitychange', visibility)
    return () => document.removeEventListener('visibilitychange', visibility)
  }, [])
  useEffect(() => {
    if (!motion || paused || !foreground) return
    const id = window.setInterval(() => setIndex((current) => (current + 1) % examples.length), 6500)
    return () => window.clearInterval(id)
  }, [motion, paused, foreground])

  return (
    <section className="preview" aria-label="Illustrative account preview">
      <div className="preview-card contours">
        <div className="preview-head">
          <Logo />
          <span>Sample account</span>
        </div>
        <div className="preview-total" aria-live={paused ? 'polite' : 'off'} aria-atomic="true">
          <span>{example.currency} balance</span>
          <strong key={index}>{example.balance}</strong>
        </div>
      </div>
      <div className="preview-heading">
        <strong>Currency accounts</strong>
        {motion && (
          <button
            className="icon-button"
            onClick={() => setPaused(!paused)}
            aria-label={paused ? 'Resume automatic account preview' : 'Pause automatic account preview'}
          >
            {paused ? <Play size={15} /> : <Pause size={15} />}
          </button>
        )}
      </div>
      {examples.map(({ currency, title }, i) => (
        <button
          key={currency}
          className="preview-row"
          aria-pressed={i === index}
          onClick={() => {
            setIndex(i)
            setPaused(true)
          }}
        >
          <CurrencyFlag currency={currency} />
          <strong>{currency}</strong>
          <span>{title}</span>
          {index === i && <Check size={18} />}
        </button>
      ))}
    </section>
  )
}
