import { money } from './Common'

// Reveal the final figure in one frame, including when switching currencies.
export function AnimatedMoney({
  value,
  currency,
  hidden = false,
}: {
  value: number
  currency: string
  hidden?: boolean
}) {
  return (
    <span className="animated-money">
      {hidden ? (
        <>
          <span className="sr-only">Balance hidden</span>
          <span aria-hidden="true">••••••</span>
        </>
      ) : (
        money(value, currency)
      )}
    </span>
  )
}
