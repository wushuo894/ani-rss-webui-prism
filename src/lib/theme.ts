import { useEffect, useState } from 'react'

const THEME_KEY = 'prism-theme'

export type ThemeMode = 'dark' | 'light'

export function useTheme() {
  const [theme, setTheme] = useState<ThemeMode>(() => {
    try {
      const saved = localStorage.getItem(THEME_KEY)
      return saved === 'light' ? 'light' : 'dark'
    } catch {
      return 'dark'
    }
  })

  useEffect(() => {
    const root = document.documentElement
    if (theme === 'dark') {
      root.classList.add('dark')
    } else {
      root.classList.remove('dark')
    }
    const meta = document.getElementById('themeColorMeta')
    if (meta) {
      meta.setAttribute('content', theme === 'dark' ? '#090b10' : '#f5f7fb')
    }
    try {
      localStorage.setItem(THEME_KEY, theme)
    } catch {
      // 忽略存储异常
    }
  }, [theme])

  const toggleTheme = () => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))

  return { theme, setTheme, toggleTheme }
}
