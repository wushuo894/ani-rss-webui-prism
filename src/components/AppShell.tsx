import type { ReactNode } from 'react'
import {
  Compass,
  Download,
  Film,
  LogOut,
  Moon,
  RefreshCw,
  Search,
  Settings,
  Sparkles,
  Sun,
} from 'lucide-react'
import type { NavTab } from './CommandPalette'
import type { ThemeMode } from '@/lib/theme'
import { HintTooltip } from '@/components/ui/tooltip'

interface AppShellProps {
  activeTab: NavTab
  onTabChange: (tab: NavTab) => void
  theme: ThemeMode
  onToggleTheme: () => void
  onOpenCommand: () => void
  onRefreshAll: () => void
  refreshing: boolean
  activeDownloadCount: number
  onLogout: () => void
  children: ReactNode
}

const NAV_ITEMS: Array<{ id: NavTab; label: string; icon: typeof Film }> = [
  { id: 'home', label: '追番', icon: Film },
  { id: 'discover', label: '发现', icon: Compass },
  { id: 'downloads', label: '下载', icon: Download },
  { id: 'settings', label: '设置', icon: Settings },
]

export function AppShell({
  activeTab,
  onTabChange,
  theme,
  onToggleTheme,
  onOpenCommand,
  onRefreshAll,
  refreshing,
  activeDownloadCount,
  onLogout,
  children,
}: AppShellProps) {
  return (
    <div className="flex min-h-screen flex-col bg-[var(--prism-bg)] text-[var(--prism-text)]">
      {/* 顶部极简指挥栏 */}
      <header className="sticky top-0 z-30 border-b border-[var(--prism-border)] bg-[var(--prism-bg)]/80 backdrop-blur-xl">
        <div className="mx-auto flex h-14 max-w-[1440px] items-center justify-between gap-3 px-4 sm:px-6">
          {/* 左侧品牌 + 桌面主导航 */}
          <div className="flex min-w-0 items-center gap-4 lg:gap-6">
            <button
              type="button"
              onClick={() => onTabChange('home')}
              className="flex shrink-0 cursor-pointer items-center gap-2.5 whitespace-nowrap"
            >
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 via-violet-500 to-cyan-400 text-white shadow-md shadow-indigo-500/20">
                <Sparkles className="h-4 w-4" />
              </div>
              <div className="flex items-baseline gap-1.5 whitespace-nowrap">
                <span className="text-sm font-semibold tracking-tight">ANI-RSS</span>
                <span className="rounded-md bg-indigo-500/15 px-1.5 py-0.5 text-[10px] font-semibold tracking-wider text-indigo-400">
                  PRISM
                </span>
              </div>
            </button>

            <nav className="hidden shrink-0 items-center gap-1 md:flex">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon
                const active = activeTab === item.id
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onTabChange(item.id)}
                    className={`relative flex shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-xl px-3 py-1.5 text-sm font-medium transition ${
                      active
                        ? 'bg-[var(--prism-surface-2)] text-[var(--prism-text)]'
                        : 'text-[var(--prism-muted)] hover:bg-[var(--prism-surface-2)]/60 hover:text-[var(--prism-text)]'
                    }`}
                  >
                    <Icon className={`h-4 w-4 ${active ? 'text-indigo-400' : ''}`} />
                    <span>{item.label}</span>
                    {item.id === 'downloads' && activeDownloadCount > 0 && (
                      <span className="rounded-full bg-indigo-500/20 px-1.5 py-0.2 font-mono text-[10px] font-semibold tabular-nums text-indigo-400">
                        {activeDownloadCount}
                      </span>
                    )}
                  </button>
                )
              })}
            </nav>
          </div>

          {/* 右侧快捷工具栏 */}
          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={onOpenCommand}
              className="flex h-8 shrink-0 cursor-pointer items-center gap-2 whitespace-nowrap rounded-xl border border-[var(--prism-border)] bg-[var(--prism-surface)] px-2.5 text-xs text-[var(--prism-muted)] transition hover:border-indigo-500/40 hover:text-[var(--prism-text)] lg:w-52 lg:justify-between"
            >
              <span className="flex items-center gap-1.5">
                <Search className="h-3.5 w-3.5" />
                <span className="hidden lg:inline">搜索番剧或命令…</span>
              </span>
              <kbd className="hidden rounded border border-[var(--prism-border)] bg-[var(--prism-surface-2)] px-1.5 py-0.5 font-mono text-[10px] lg:inline">
                ⌘K
              </kbd>
            </button>

            <HintTooltip content="刷新全部订阅">
              <button
                type="button"
                onClick={onRefreshAll}
                disabled={refreshing}
                aria-label="刷新全部订阅"
                className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-xl border border-[var(--prism-border)] bg-[var(--prism-surface)] text-[var(--prism-muted)] transition hover:border-indigo-500/40 hover:text-[var(--prism-text)] disabled:opacity-50"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin text-indigo-400' : ''}`} />
              </button>
            </HintTooltip>

            <HintTooltip content={theme === 'dark' ? '切换为浅色主题' : '切换为深色主题'}>
              <button
                type="button"
                onClick={onToggleTheme}
                aria-label={theme === 'dark' ? '切换为浅色主题' : '切换为深色主题'}
                className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-xl border border-[var(--prism-border)] bg-[var(--prism-surface)] text-[var(--prism-muted)] transition hover:border-indigo-500/40 hover:text-[var(--prism-text)]"
              >
                {theme === 'dark' ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
              </button>
            </HintTooltip>

            <HintTooltip content="退出登录">
              <button
                type="button"
                onClick={onLogout}
                aria-label="退出登录"
                className="hidden h-8 w-8 cursor-pointer items-center justify-center rounded-xl border border-[var(--prism-border)] bg-[var(--prism-surface)] text-[var(--prism-muted)] transition hover:border-rose-500/40 hover:text-rose-400 sm:flex"
              >
                <LogOut className="h-3.5 w-3.5" />
              </button>
            </HintTooltip>
          </div>
        </div>
      </header>

      {/* 移动端为底部导航和 Home 指示条一起预留空间。 */}
      <main className="mx-auto w-full max-w-[1440px] flex-1 px-4 pt-5 pb-[calc(6rem+var(--prism-safe-bottom))] sm:px-6 md:pb-10">
        {children}
      </main>

      {/* 移动端底部 4 栏固定导航 */}
      <nav className="fixed right-0 bottom-0 left-0 z-30 border-t border-[var(--prism-border)] bg-[var(--prism-surface)]/92 pb-[var(--prism-safe-bottom)] backdrop-blur-xl md:hidden">
        <div className="grid grid-cols-4 px-2 py-1.5">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon
            const active = activeTab === item.id
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onTabChange(item.id)}
                className={`relative flex cursor-pointer flex-col items-center gap-0.5 rounded-xl py-1.5 text-[11px] font-medium transition ${
                  active ? 'text-indigo-400' : 'text-[var(--prism-muted)]'
                }`}
              >
                <Icon className="h-4 w-4" />
                <span>{item.label}</span>
                {item.id === 'downloads' && activeDownloadCount > 0 && (
                  <span className="absolute top-1 right-5 h-2 w-2 rounded-full bg-indigo-500" />
                )}
              </button>
            )
          })}
        </div>
      </nav>
    </div>
  )
}
