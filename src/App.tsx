import { useEffect, useMemo, useRef, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Toaster, toast } from 'sonner'
import type { AniItem, RssStatus } from '@/types/ani'
import { api, getAuthToken, setAuthToken, subscribeAuth } from '@/lib/api'
import { useTheme } from '@/lib/theme'
import { TooltipProvider } from '@/components/ui/tooltip'
import { LoginView } from '@/components/LoginView'
import { AppShell } from '@/components/AppShell'
import { CommandPalette, type NavTab } from '@/components/CommandPalette'
import { AniDetailDrawer } from '@/components/AniDetailDrawer'
import { AddAniDialog } from '@/components/AddAniDialog'
import { HomePage } from '@/pages/HomePage'
import { DiscoverPage } from '@/pages/DiscoverPage'
import { DownloadsPage } from '@/pages/DownloadsPage'
import { SettingsPage, type SettingsSection } from '@/pages/SettingsPage'
import { BgmOauthCallbackPage } from '@/pages/BgmOauthCallbackPage'

function isBgmOauthCallbackPath(): boolean {
  return /\/bgm-oauth-callback(?:\.html)?\/?$/.test(window.location.pathname)
}

export function App() {
  useTheme()
  if (isBgmOauthCallbackPath()) {
    return <BgmOauthCallbackPage />
  }
  return <MainApp />
}

function MainApp() {
  const queryClient = useQueryClient()
  const { theme, toggleTheme } = useTheme()

  const [authed, setAuthed] = useState<boolean>(() => Boolean(getAuthToken()))
  const [checkingAuth, setCheckingAuth] = useState<boolean>(() => !getAuthToken())
  const [activeTab, setActiveTab] = useState<NavTab>('home')
  const [settingsSection, setSettingsSection] = useState<SettingsSection>('general')
  const [commandOpen, setCommandOpen] = useState(false)
  const [addDialogOpen, setAddDialogOpen] = useState(false)
  const [selectedAniId, setSelectedAniId] = useState<string | null>(null)
  const [refreshingAll, setRefreshingAll] = useState(false)

  // 监听令牌失效自动回到登录页
  useEffect(() => {
    return subscribeAuth((token) => {
      if (!token) setAuthed(false)
    })
  }, [])

  // 未登录时自动检测 IP 白名单免登
  useEffect(() => {
    if (authed) {
      setCheckingAuth(false)
      return
    }
    let cancelled = false
    api
      .testIpWhitelist()
      .then((res) => {
        if (!cancelled && res.code >= 200 && res.code < 300) {
          setAuthed(true)
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setCheckingAuth(false)
      })
    return () => {
      cancelled = true
    }
  }, [authed])

  // 全局 ⌘K / Ctrl+K 快捷键
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        if (authed) setCommandOpen((v) => !v)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [authed])

  const { data: aniBundle, isLoading: aniLoading } = useQuery({
    queryKey: ['aniList'],
    queryFn: async () => {
      const data = (await api.listAni()).data
      if (Array.isArray(data)) {
        return { items: data, releaseDateList: [] as string[] }
      }
      if (data && Array.isArray(data.weekList)) {
        const weekLabelToNum: Record<string, number> = {
          星期日: 1,
          周日: 1,
          星期一: 2,
          周一: 2,
          星期二: 3,
          周二: 3,
          星期三: 4,
          周三: 4,
          星期四: 5,
          周四: 5,
          星期五: 6,
          周五: 6,
          星期六: 7,
          周六: 7,
        }
        const items = data.weekList.flatMap((group) => {
          const mappedWeek = weekLabelToNum[group.weekLabel] || 0
          return Array.isArray(group.items)
            ? group.items.map((item) => ({
                ...item,
                week: mappedWeek || item.week,
              }))
            : []
        })
        return {
          items,
          releaseDateList: Array.isArray(data.releaseDateList) ? data.releaseDateList : [],
        }
      }
      return { items: [] as AniItem[], releaseDateList: [] as string[] }
    },
    enabled: authed,
  })

  const aniList = aniBundle?.items || []
  const releaseDateList = aniBundle?.releaseDateList || []

  const {
    data: torrents = [],
    isFetching: torrentsFetching,
    refetch: refetchTorrents,
  } = useQuery({
    queryKey: ['torrentsInfos'],
    queryFn: async () => (await api.torrentsInfos()).data || [],
    enabled: authed,
    refetchInterval: activeTab === 'downloads' ? 5000 : 15000,
  })

  const activeDownloadCount = useMemo(
    () =>
      torrents.filter((t) =>
        [
          'downloading',
          'forcedDL',
          'forcedMetaDL',
          'metaDL',
          'stalledDL',
          'checkingDL',
          'queuedDL',
          'allocating',
          'moving',
        ].includes(t.state),
      ).length,
    [torrents],
  )

  const { data: rssStatus } = useQuery<RssStatus>({
    queryKey: ['rssStatus'],
    queryFn: async () => {
      const data = (await api.rssStatus()).data
      return {
        running: Boolean(data?.running),
        total: Number(data?.total) || 0,
        completed: Number(data?.completed) || 0,
        currentTitle: data?.currentTitle || '',
      }
    },
    enabled: authed,
    retry: false,
    refetchInterval: (query) => (query.state.data?.running ? 1000 : 10000),
  })

  const prevRssRunning = useRef(false)
  useEffect(() => {
    const running = Boolean(rssStatus?.running)
    if (prevRssRunning.current && !running) {
      // 刷新刚完成时自动拉取最新订阅列表
      queryClient.invalidateQueries({ queryKey: ['aniList'] })
    }
    prevRssRunning.current = running
  }, [rssStatus?.running, queryClient])

  const selectedAni: AniItem | null = useMemo(
    () => (selectedAniId ? aniList.find((a) => a.id === selectedAniId) || null : null),
    [aniList, selectedAniId],
  )

  const handleRefreshAll = async () => {
    if (refreshingAll || rssStatus?.running) return
    setRefreshingAll(true)
    try {
      await api.refreshAll()
      toast.success('已触发全量 RSS 刷新')
      setTimeout(() => {
        queryClient.invalidateQueries({ queryKey: ['rssStatus'] })
      }, 250)
    } finally {
      setRefreshingAll(false)
    }
  }

  const handleLogout = () => {
    setAuthToken('')
    setAuthed(false)
    queryClient.clear()
    toast.info('已退出登录')
  }

  if (checkingAuth) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[var(--prism-bg)] text-xs text-[var(--prism-muted)]">
        正在连接 ANI-RSS…
      </div>
    )
  }

  return (
    <TooltipProvider delayDuration={200}>
      <Toaster richColors position="top-center" theme={theme} />
      {!authed ? (
        <LoginView
          theme={theme}
          onToggleTheme={toggleTheme}
          onSuccess={() => setAuthed(true)}
        />
      ) : (
        <AppShell
          activeTab={activeTab}
          onTabChange={(tab) => setActiveTab(tab)}
          theme={theme}
          onToggleTheme={toggleTheme}
          onOpenCommand={() => setCommandOpen(true)}
          onRefreshAll={handleRefreshAll}
          refreshing={refreshingAll}
          rssStatus={rssStatus}
          activeDownloadCount={activeDownloadCount}
          onLogout={handleLogout}
        >
          {activeTab === 'home' && (
            <HomePage
              aniList={aniList}
              releaseDateList={releaseDateList}
              loading={aniLoading}
              onSelectAni={(ani) => setSelectedAniId(ani.id)}
              onOpenAdd={() => setAddDialogOpen(true)}
              onUpdated={() => queryClient.invalidateQueries({ queryKey: ['aniList'] })}
            />
          )}
          {activeTab === 'discover' && (
            <DiscoverPage
              onSubscribed={() => queryClient.invalidateQueries({ queryKey: ['aniList'] })}
            />
          )}
          {activeTab === 'downloads' && (
            <DownloadsPage
              torrents={torrents}
              loading={torrentsFetching}
              onRefresh={() => refetchTorrents()}
            />
          )}
          {activeTab === 'settings' && <SettingsPage initialSection={settingsSection} />}

          <AniDetailDrawer
            ani={selectedAni}
            onClose={() => setSelectedAniId(null)}
            onUpdated={() => queryClient.invalidateQueries({ queryKey: ['aniList'] })}
          />

          <AddAniDialog
            open={addDialogOpen}
            onClose={() => setAddDialogOpen(false)}
            onAdded={() => queryClient.invalidateQueries({ queryKey: ['aniList'] })}
            onGoDiscover={() => setActiveTab('discover')}
          />

          <CommandPalette
            open={commandOpen}
            onClose={() => setCommandOpen(false)}
            aniList={aniList}
            theme={theme}
            onToggleTheme={toggleTheme}
            onNavigate={(tab, sub) => {
              setActiveTab(tab)
              if (tab === 'settings' && sub) {
                setSettingsSection(sub as SettingsSection)
              }
            }}
            onSelectAni={(ani) => {
              setActiveTab('home')
              setSelectedAniId(ani.id)
            }}
            onRefreshAll={handleRefreshAll}
          />
        </AppShell>
      )}
    </TooltipProvider>
  )
}

export default App
