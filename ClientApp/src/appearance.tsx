import { createContext, useContext, useLayoutEffect, useState, type ReactNode } from 'react'

type Appearance = { dark: boolean; motion: boolean; toggleTheme: () => void; toggleMotion: () => void }
const Context = createContext<Appearance | undefined>(undefined)

function usePreference(key: string, query: string, invert = false) {
  const [media] = useState(() => window.matchMedia(query))
  const [system, setSystem] = useState(media.matches)
  const [choice, setChoice] = useState<boolean | undefined>(() => {
    try {
      const saved = localStorage.getItem(key)
      if (saved !== null) return saved === 'true'
    } catch {
      /* Storage may be unavailable. */
    }
  })
  useLayoutEffect(() => {
    const change = () => setSystem(media.matches)
    media.addEventListener('change', change)
    return () => media.removeEventListener('change', change)
  }, [media])
  const current = choice ?? (invert ? !system : system)
  function toggle() {
    setChoice(!current)
    try {
      localStorage.setItem(key, String(!current))
    } catch {
      /* Keep the choice for this visit. */
    }
  }
  return [current, toggle] as const
}

export function AppearanceProvider({ children }: { children: ReactNode }) {
  const [dark, toggleTheme] = usePreference('atlaspay.dark', '(prefers-color-scheme: dark)')
  const [motion, toggleMotion] = usePreference('atlaspay.motion', '(prefers-reduced-motion: reduce)', true)
  useLayoutEffect(() => {
    document.documentElement.dataset.theme = dark ? 'dark' : 'light'
    document.documentElement.dataset.motion = motion ? 'on' : 'off'
  }, [dark, motion])
  return <Context.Provider value={{ dark, motion, toggleTheme, toggleMotion }}>{children}</Context.Provider>
}

export function useAppearance() {
  const value = useContext(Context)
  if (!value) throw new Error('AppearanceProvider is required.')
  return value
}
