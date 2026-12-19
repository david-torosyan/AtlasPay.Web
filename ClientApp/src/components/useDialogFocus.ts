import { useEffect, useRef } from 'react'

export function useDialogFocus(active: boolean, onClose: () => void) {
  const container = useRef<HTMLElement>(null)
  const close = useRef(onClose)
  close.current = onClose
  useEffect(() => {
    if (!active || !container.current) return
    const previous = document.activeElement as HTMLElement | null
    const root = container.current
    // A portalled dialog can make the entire application inert. The mobile
    // navigation lives in the application and marks its main content inert itself.
    const app = document.getElementById('root')
    const isolate = app && !app.contains(root)
    if (isolate) app.inert = true
    const controls = () =>
      [
        ...root.querySelectorAll<HTMLElement>(
          'a[href], button:not(:disabled), input:not(:disabled), textarea:not(:disabled), select:not(:disabled), [tabindex="0"]',
        ),
      ].filter((element) => element.getClientRects().length > 0)
    ;(root.querySelector<HTMLElement>('[data-autofocus]') ?? controls()[0])?.focus()
    // The reversal form can replace the receipt inside an already open dialog.
    const observer = new MutationObserver(() => {
      if (!root.contains(document.activeElement)) {
        const field = root.querySelector<HTMLElement>('[data-autofocus]:not(:disabled)')
        ;(field ?? controls()[0])?.focus({ preventScroll: true })
      }
    })
    observer.observe(root, { childList: true, subtree: true })
    const keyboard = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        close.current()
      }
      if (event.key !== 'Tab') return
      const items = controls()
      const first = items[0]
      const last = items[items.length - 1]
      if (!root.contains(document.activeElement)) {
        event.preventDefault()
        const target = event.shiftKey ? last : first
        target?.focus()
      } else if (event.shiftKey && document.activeElement === first) {
        event.preventDefault()
        last?.focus()
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault()
        first?.focus()
      }
    }
    document.addEventListener('keydown', keyboard)
    return () => {
      observer.disconnect()
      document.removeEventListener('keydown', keyboard)
      if (isolate) app.inert = false
      previous?.focus({ preventScroll: true })
    }
  }, [active])
  return container
}
