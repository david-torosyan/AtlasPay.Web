import type { Currency } from '../types'

export function CurrencyFlag({ currency }: { currency: Currency }) {
  return (
    <svg className="flag" viewBox="0 0 36 36" aria-hidden="true">
      {currency === 'USD' ? (
        <>
          <rect width="36" height="36" fill="#fff" />
          <path
            stroke="#cf3246"
            strokeWidth="2.8"
            d="M0 1.4h36M0 7h36M0 12.6h36M0 18.2h36M0 23.8h36M0 29.4h36M0 35h36"
          />
          <rect width="18" height="19.6" fill="#23428d" />
          <path
            stroke="white"
            strokeWidth="1.6"
            strokeDasharray="1.5 2.5"
            d="M0 4h18M2 8h16M0 12h18M2 16h16"
          />
        </>
      ) : currency === 'EUR' ? (
        <>
          <rect width="36" height="36" fill="#1144b9" />
          {Array.from({ length: 12 }, (_, i) => (
            <circle key={i} cx="18" cy="7" r="1.3" fill="#ffda39" transform={`rotate(${30 * i} 18 18)`} />
          ))}
        </>
      ) : (
        <>
          <rect width="36" height="12" fill="#d51d35" />
          <rect y="12" width="36" height="12" fill="#173e9e" />
          <rect y="24" width="36" height="12" fill="#f7a614" />
        </>
      )}
    </svg>
  )
}
