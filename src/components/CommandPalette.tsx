import { useEffect, useMemo, useState } from 'react'
import {
  Compass,
  Download,
  Film,
  Moon,
  RefreshCw,
  Search,
  Settings,
  Sun,
  Terminal,
} from 'lucide-react'
import type { AniItem } from '@/types/ani'
import type { ThemeMode } from '@/lib/theme'
import { resolveCoverUrl } from '@/lib/api'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'

export type NavTab = 'home' | 'discover' | 'downloads' | 'settings'

interface CommandPaletteProps {
  open: boolean
  onClose: () => void
  aniList: AniItem[]
  theme: ThemeMode
  onToggleTheme: () => void
  onNavigate: (tab: NavTab, settingsSub?: string) => void
  onSelectAni: (ani: AniItem) => void
  onRefreshAll: () => void
}

export function CommandPalette({
  open,
  onClose,
  aniList,
  theme,
  onToggleTheme,
  onNavigate,
  onSelectAni,
  onRefreshAll,
}: CommandPaletteProps) {
  const [query, setQuery] = useState('')

  useEffect(() => {
    if (!open) {
      setQuery('')
    }
  }, [open])

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && open) {
        onClose()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [open, onClose])

  const matchedAni = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return aniList.slice(0, 6)
    return aniList
      .filter((item) => {
        const hay = `${item.title || ''} ${item.jpTitle || ''} ${item.pinyin || ''} ${item.subgroup || ''}`.toLowerCase()
        return hay.includes(q)
      })
      .slice(0, 8)
  }, [aniList, query])

  if (!open) return null

  const actions = [
    {
      id: 'refresh-all',
      label: '立即刷新全部 RSS 订阅',
      icon: RefreshCw,
      run: () => {
        onRefreshAll()
        onClose()
      },
    },
    {
      id: 'nav-home',
      label: '前往：追番首页',
      icon: Film,
      run: () => {
        onNavigate('home')
        onClose()
      },
    },
    {
      id: 'nav-discover',
      label: '前往：发现与聚合搜索',
      icon: Compass,
      run: () => {
        onNavigate('discover')
        onClose()
      },
    },
    {
      id: 'nav-downloads',
      label: '前往：下载中心',
      icon: Download,
      run: () => {
        onNavigate('downloads')
        onClose()
      },
    },
    {
      id: 'nav-logs',
      label: '前往：实时运行日志',
      icon: Terminal,
      run: () => {
        onNavigate('settings', 'logs')
        onClose()
      },
    },
    {
      id: 'nav-settings',
      label: '前往：系统设置与插件管理',
      icon: Settings,
      run: () => {
        onNavigate('settings', 'general')
        onClose()
      },
    },
    {
      id: 'toggle-theme',
      label: theme === 'dark' ? '切换为浅色主题' : '切换为深色主题',
      icon: theme === 'dark' ? Sun : Moon,
      run: () => {
        onToggleTheme()
        onClose()
      },
    },
  ].filter((a) => !query.trim() || a.label.toLowerCase().includes(query.trim().toLowerCase()))

  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="top-[18vh] translate-y-0">
        <DialogTitle className="sr-only">全局命令面板</DialogTitle>
        <DialogDescription className="sr-only">搜索番剧或执行快捷操作</DialogDescription>
        <div className="flex items-center gap-3 border-b border-[var(--prism-border)] px-4 py-3">
          <Search className="h-4 w-4 shrink-0 text-[var(--prism-muted)]" />
          <Input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="搜索番剧（支持拼音）、命令或页面…"
            className="h-auto border-0 bg-transparent px-0 text-sm focus:ring-0"
          />
          <kbd className="rounded-md border border-[var(--prism-border)] bg-[var(--prism-surface-2)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--prism-muted)]">
            ESC
          </kbd>
        </div>

        <div className="max-h-[60vh] overflow-y-auto p-2">
          {matchedAni.length > 0 && (
            <div className="mb-2">
              <div className="px-2.5 py-1.5 text-[11px] font-medium text-[var(--prism-muted)]">
                番剧订阅 ({matchedAni.length})
              </div>
              <div className="space-y-0.5">
                {matchedAni.map((ani) => (
                  <button
                    key={ani.id}
                    type="button"
                    onClick={() => {
                      onSelectAni(ani)
                      onClose()
                    }}
                    className="flex w-full cursor-pointer items-center gap-3 rounded-xl px-2.5 py-2 text-left transition hover:bg-[var(--prism-surface-2)]"
                  >
                    <img
                      src={resolveCoverUrl(ani)}
                      alt={ani.title}
                      className="h-9 w-7 shrink-0 rounded-md object-cover"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-medium">{ani.title}</div>
                      <div className="truncate text-xs text-[var(--prism-muted)]">
                        第 {ani.season} 季 · {ani.subgroup || '默认字幕组'}
                      </div>
                    </div>
                    <span className="shrink-0 rounded-md bg-[var(--prism-surface-2)] px-2 py-0.5 font-mono text-xs tabular-nums text-[var(--prism-muted)]">
                      {ani.currentEpisodeNumber} / {ani.totalEpisodeNumber || '?'}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {actions.length > 0 && (
            <div>
              <div className="px-2.5 py-1.5 text-[11px] font-medium text-[var(--prism-muted)]">
                快捷操作
              </div>
              <div className="space-y-0.5">
                {actions.map((act) => {
                  const Icon = act.icon
                  return (
                    <button
                      key={act.id}
                      type="button"
                      onClick={act.run}
                      className="flex w-full cursor-pointer items-center gap-3 rounded-xl px-2.5 py-2 text-left text-sm transition hover:bg-[var(--prism-surface-2)]"
                    >
                      <Icon className="h-4 w-4 text-indigo-400" />
                      <span>{act.label}</span>
                    </button>
                  )
                })}
              </div>
            </div>
          )}

          {matchedAni.length === 0 && actions.length === 0 && (
            <div className="py-10 text-center text-sm text-[var(--prism-muted)]">
              没有找到匹配的番剧或操作
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}
