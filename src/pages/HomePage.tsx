import { useEffect, useMemo, useRef, useState } from 'react'
import {
  Calendar,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  Hash,
  LayoutGrid,
  List,
  Pause,
  Play,
  Plus,
  Power,
  Search,
  Sparkles,
  Star,
  Trash2,
  X,
} from 'lucide-react'
import { toast } from 'sonner'
import type { AniItem } from '@/types/ani'
import { api, resolveCoverUrl } from '@/lib/api'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { HintTooltip } from '@/components/ui/tooltip'

interface HomePageProps {
  aniList: AniItem[]
  releaseDateList: string[]
  loading: boolean
  onSelectAni: (ani: AniItem) => void
  onOpenAdd: () => void
  onUpdated: () => void
}

// Java Calendar.DAY_OF_WEEK 映射：1=周日, 2=周一 ... 7=周六
const WEEK_TABS = [
  { id: 0, label: '全部' },
  { id: 2, label: '周一' },
  { id: 3, label: '周二' },
  { id: 4, label: '周三' },
  { id: 5, label: '周四' },
  { id: 6, label: '周五' },
  { id: 7, label: '周六' },
  { id: 1, label: '周日' },
]

function getTodayJavaWeek(): number {
  return new Date().getDay() + 1
}

function getYearMonth(ani: AniItem): string {
  if (ani.year && ani.month) {
    return `${ani.year}-${String(ani.month).padStart(2, '0')}`
  }
  if (typeof ani.releaseDate === 'string' && ani.releaseDate.length >= 7) {
    return ani.releaseDate.slice(0, 7)
  }
  return ''
}

export function HomePage({
  aniList,
  releaseDateList,
  loading,
  onSelectAni,
  onOpenAdd,
  onUpdated,
}: HomePageProps) {
  const todayWeek = getTodayJavaWeek()
  const [weekFilter, setWeekFilter] = useState<number>(0)
  const [dateFilter, setDateFilter] = useState<string>('all')
  const [statusFilter, setStatusFilter] = useState<'all' | 'enabled' | 'disabled'>('enabled')
  const [keyword, setKeyword] = useState('')
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid')

  // 批量管理模式
  const [batchMode, setBatchMode] = useState(false)
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set())
  const [batchBusy, setBatchBusy] = useState(false)
  const [deleteFiles, setDeleteFiles] = useState(false)
  const [deleteTargets, setDeleteTargets] = useState<AniItem[]>([])

  const todayList = useMemo(
    () => aniList.filter((item) => item.enable && item.week === todayWeek),
    [aniList, todayWeek],
  )
  const showTodayList = !loading && todayList.length > 0 && !batchMode
  const todayListRef = useRef<HTMLDivElement>(null)
  const [todayScrollDirection, setTodayScrollDirection] = useState<'next' | 'start' | null>(null)

  // 列表溢出时才显示按钮，滚动到底后用同一个按钮返回开头。
  useEffect(() => {
    const list = todayListRef.current
    if (!showTodayList || !list) return

    const updateScrollDirection = () => {
      const maxScroll = list.scrollWidth - list.clientWidth
      if (maxScroll <= 1) {
        setTodayScrollDirection(null)
        return
      }
      setTodayScrollDirection(list.scrollLeft >= maxScroll - 1 ? 'start' : 'next')
    }

    const resizeObserver = new ResizeObserver(updateScrollDirection)
    resizeObserver.observe(list)
    list.addEventListener('scroll', updateScrollDirection, { passive: true })
    return () => {
      resizeObserver.disconnect()
      list.removeEventListener('scroll', updateScrollDirection)
    }
  }, [showTodayList, todayList.length])

  /** 每次向右滚动接近一屏，保留少量重叠以便定位。 */
  const scrollTodayList = () => {
    const list = todayListRef.current
    if (!list) return

    const behavior = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth'
    if (todayScrollDirection === 'start') {
      list.scrollTo({ left: 0, behavior })
    } else {
      list.scrollBy({ left: Math.max(1, list.clientWidth - 48), behavior })
    }
  }

  const filtered = useMemo(() => {
    const q = keyword.trim().toLowerCase()
    return aniList.filter((item) => {
      if (statusFilter === 'enabled' && !item.enable) return false
      if (statusFilter === 'disabled' && item.enable) return false
      if (weekFilter !== 0 && item.week !== weekFilter) return false
      if (dateFilter !== 'all' && getYearMonth(item) !== dateFilter) return false
      if (!q) return true
      const hay = `${item.title || ''} ${item.jpTitle || ''} ${item.pinyin || ''} ${item.subgroup || ''}`.toLowerCase()
      return hay.includes(q)
    })
  }, [aniList, statusFilter, weekFilter, dateFilter, keyword])

  const selectedItems = filtered.filter((item) => selectedIds.has(item.id))
  const allVisibleSelected = filtered.length > 0 && selectedItems.length === filtered.length

  /** 切换筛选时清空选择及尚未确认的删除范围。 */
  const clearBatchSelection = () => {
    setSelectedIds(new Set())
    setDeleteTargets([])
    setDeleteFiles(false)
  }

  const toggleSelect = (id: string) => {
    if (batchBusy) return
    setDeleteTargets([])
    setDeleteFiles(false)
    setSelectedIds((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const exitBatchMode = () => {
    setBatchMode(false)
    clearBatchSelection()
  }

  const selectAllFiltered = () => {
    if (batchBusy) return
    clearBatchSelection()
    if (!allVisibleSelected) setSelectedIds(new Set(filtered.map((item) => item.id)))
  }

  /** 将普通和强制刮削明确区分，避免普通操作覆盖已有元数据。 */
  const runBatchAction = async (action: 'enable' | 'disable' | 'scrape' | 'forceScrape' | 'total' | 'delete') => {
    const confirmedIds = new Set(deleteTargets.map((item) => item.id))
    const ids = selectedItems
      .filter((item) => action !== 'delete' || confirmedIds.has(item.id))
      .map((item) => item.id)
    if (batchBusy || !ids.length) return
    if (action === 'delete' && ids.length !== deleteTargets.length) {
      clearBatchSelection()
      toast.warning('删除范围已变化，请重新选择')
      return
    }
    setBatchBusy(true)
    try {
      if (action === 'enable') {
        await api.batchEnable(true, ids)
        toast.success(`已启用 ${ids.length} 项订阅`)
      } else if (action === 'disable') {
        await api.batchEnable(false, ids)
        toast.success(`已暂停 ${ids.length} 项订阅`)
      } else if (action === 'scrape' || action === 'forceScrape') {
        await api.batchScrape(action === 'forceScrape', ids)
        toast.success(`已触发 ${ids.length} 项刮削`)
      } else if (action === 'total') {
        await api.updateTotalEpisodeNumber(false, ids)
        toast.success(`已开始更新 ${ids.length} 项总集数`)
      } else if (action === 'delete') {
        await api.deleteAni(deleteFiles, ids)
        toast.success(`已删除 ${ids.length} 项订阅`)
        exitBatchMode()
      }
      onUpdated()
    } finally {
      setBatchBusy(false)
    }
  }

  return (
    <div className="space-y-6">
      {/* 今日放送剧场横幅 */}
      {showTodayList && (
        <section>
          <div className="mb-3 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-indigo-400" />
              <h2 className="text-sm font-semibold tracking-tight">今日放送</h2>
              <span className="rounded-full bg-indigo-500/15 px-2 py-0.5 font-mono text-[11px] font-medium tabular-nums text-indigo-400">
                {todayList.length}
              </span>
            </div>
            <span className="text-xs text-[var(--prism-muted)]">
              {WEEK_TABS.find((w) => w.id === todayWeek)?.label}更新
            </span>
          </div>

          <div className="relative -mt-1">
            <div id="today-airing-list" ref={todayListRef} className="hide-scrollbar flex gap-3 overflow-x-auto pt-1 pb-2">
              {todayList.map((ani) => {
                const cover = resolveCoverUrl(ani)
                const total = ani.totalEpisodeNumber || 0
                const pct = total > 0 ? Math.min(100, Math.round((ani.currentEpisodeNumber / total) * 100)) : 0
                return (
                  <button
                    key={ani.id}
                    type="button"
                    onClick={() => onSelectAni(ani)}
                    className="group relative flex w-72 shrink-0 cursor-pointer items-center gap-3.5 overflow-hidden rounded-2xl border border-[var(--prism-border)] bg-[var(--prism-surface)] p-3 text-left transition hover:-translate-y-0.5 hover:border-indigo-500/45"
                  >
                    <img
                      src={cover}
                      alt=""
                      aria-hidden
                      className="pointer-events-none absolute inset-0 h-full w-full scale-125 object-cover opacity-15 blur-2xl transition group-hover:opacity-25"
                    />
                    <img
                      src={cover}
                      alt={ani.title}
                      className="relative h-20 w-14 shrink-0 rounded-lg object-cover shadow-md"
                    />
                    <div className="relative min-w-0 flex-1">
                      <div className="line-clamp-2 text-xs font-semibold leading-snug">{ani.title}</div>
                      <div className="mt-1 truncate text-[11px] text-[var(--prism-muted)]">
                        第 {ani.season} 季 · {ani.subgroup || '默认'}
                      </div>
                      <div className="mt-2 flex items-center gap-2">
                        <div className="h-1 flex-1 overflow-hidden rounded-full bg-[var(--prism-surface-2)]">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-indigo-500 to-cyan-400"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                        <span className="font-mono text-[10px] tabular-nums text-[var(--prism-muted)]">
                          {ani.currentEpisodeNumber}/{total || '?'}
                        </span>
                      </div>
                    </div>
                  </button>
                )
              })}
            </div>
            {todayScrollDirection && (
              <button
                type="button"
                aria-controls="today-airing-list"
                aria-label={todayScrollDirection === 'start' ? '回到今日放送开头' : '向右滚动今日放送'}
                onClick={scrollTodayList}
                className="absolute top-1/2 right-2 z-10 flex size-10 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full border border-[var(--prism-border)] bg-[var(--prism-surface)]/60 text-[var(--prism-text)] shadow-lg backdrop-blur-sm transition-colors hover:bg-[var(--prism-surface)]/75 focus-visible:ring-2 focus-visible:ring-indigo-400 focus-visible:outline-none"
              >
                {todayScrollDirection === 'start'
                  ? <ChevronLeft className="size-5" aria-hidden />
                  : <ChevronRight className="size-5" aria-hidden />}
              </button>
            )}
          </div>
        </section>
      )}

      {/* 筛选与周历时间轴 */}
      <section className="space-y-3">
        <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
          {/* 周历胶囊 */}
          <div className="flex items-center gap-1 overflow-x-auto rounded-2xl border border-[var(--prism-border)] bg-[var(--prism-surface)] p-1">
            {WEEK_TABS.map((w) => {
              const active = weekFilter === w.id
              const isToday = w.id === todayWeek
              return (
                <button
                  key={w.id}
                  type="button"
                  onClick={() => {
                    clearBatchSelection()
                    setWeekFilter(w.id)
                  }}
                  className={`relative shrink-0 cursor-pointer rounded-xl px-3 py-1.5 text-xs font-medium transition ${
                    active
                      ? 'bg-indigo-500 text-white shadow-sm shadow-indigo-500/30'
                      : 'text-[var(--prism-muted)] hover:bg-[var(--prism-surface-2)] hover:text-[var(--prism-text)]'
                  }`}
                >
                  {w.label}
                  {isToday && !active && (
                    <span className="ml-1 inline-block h-1.5 w-1.5 rounded-full bg-indigo-400 align-middle" />
                  )}
                </button>
              )
            })}
          </div>

          {/* 搜索 + 日期 + 状态 + 批量 + 添加 */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative min-w-[160px] flex-1 sm:flex-initial">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[var(--prism-muted)]" />
              <Input
                value={keyword}
                onChange={(e) => {
                  clearBatchSelection()
                  setKeyword(e.target.value)
                }}
                placeholder="筛选标题、拼音或字幕组…"
                className="bg-[var(--prism-surface)] pr-3 pl-8"
              />
            </div>

            {releaseDateList.length > 0 && (
              <div className="w-28">
                <Select value={dateFilter} onValueChange={(value) => {
                  clearBatchSelection()
                  setDateFilter(value)
                }}>
                  <SelectTrigger className="bg-[var(--prism-surface)]">
                    <SelectValue placeholder="全部日期" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">全部日期</SelectItem>
                    {releaseDateList.map((d) => (
                      <SelectItem key={d} value={d}>
                        {d}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}

            <div className="flex items-center rounded-xl border border-[var(--prism-border)] bg-[var(--prism-surface)] p-0.5 text-xs">
              {(
                [
                  { id: 'all', label: '全部' },
                  { id: 'enabled', label: '追番中' },
                  { id: 'disabled', label: '已暂停' },
                ] as const
              ).map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => {
                    clearBatchSelection()
                    setStatusFilter(s.id)
                  }}
                  className={`cursor-pointer rounded-lg px-2.5 py-1 font-medium transition ${
                    statusFilter === s.id
                      ? 'bg-[var(--prism-surface-2)] text-[var(--prism-text)]'
                      : 'text-[var(--prism-muted)] hover:text-[var(--prism-text)]'
                  }`}
                >
                  {s.label}
                </button>
              ))}
            </div>

            <div className="flex items-center rounded-xl border border-[var(--prism-border)] bg-[var(--prism-surface)] p-0.5">
              <HintTooltip content="海报墙">
                <button
                  type="button"
                  onClick={() => setViewMode('grid')}
                  aria-label="海报墙"
                  className={`flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg transition ${
                    viewMode === 'grid'
                      ? 'bg-[var(--prism-surface-2)] text-indigo-400'
                      : 'text-[var(--prism-muted)]'
                  }`}
                >
                  <LayoutGrid className="h-3.5 w-3.5" />
                </button>
              </HintTooltip>
              <HintTooltip content="紧凑列表">
                <button
                  type="button"
                  onClick={() => setViewMode('list')}
                  aria-label="紧凑列表"
                  className={`flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg transition ${
                    viewMode === 'list'
                      ? 'bg-[var(--prism-surface-2)] text-indigo-400'
                      : 'text-[var(--prism-muted)]'
                  }`}
                >
                  <List className="h-3.5 w-3.5" />
                </button>
              </HintTooltip>
            </div>

            <button
              type="button"
              onClick={() => (batchMode ? exitBatchMode() : setBatchMode(true))}
              className={`inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl border px-3 text-xs font-medium transition ${
                batchMode
                  ? 'border-indigo-500/50 bg-indigo-500/15 text-indigo-400'
                  : 'border-[var(--prism-border)] bg-[var(--prism-surface)] text-[var(--prism-muted)] hover:text-[var(--prism-text)]'
              }`}
            >
              <CheckSquare className="h-3.5 w-3.5" />
              {batchMode ? '退出批量' : '批量管理'}
            </button>

            <button
              type="button"
              onClick={onOpenAdd}
              className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl bg-indigo-500 px-3.5 text-xs font-medium text-white shadow-sm shadow-indigo-500/25 transition hover:bg-indigo-400"
            >
              <Plus className="h-3.5 w-3.5" />
              添加订阅
            </button>
          </div>
        </div>

        {/* 骨架 / 空态 / 海报墙 / 列表 */}
        {loading ? (
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
            {Array.from({ length: 12 }).map((_, idx) => (
              <div
                key={idx}
                className="aspect-[2/3] animate-pulse rounded-2xl border border-[var(--prism-border)] bg-[var(--prism-surface)]"
              />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[var(--prism-border)] py-20 text-center">
            <Calendar className="mx-auto mb-2.5 h-8 w-8 text-[var(--prism-muted)]/60" />
            <div className="text-sm font-medium">没有符合条件的番剧订阅</div>
            <div className="mt-1 text-xs text-[var(--prism-muted)]">
              切换上方筛选条件，或点击「添加订阅」开始追番
            </div>
          </div>
        ) : viewMode === 'grid' ? (
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
            {filtered.map((ani) => {
              const cover = resolveCoverUrl(ani)
              const total = ani.totalEpisodeNumber || 0
              const pct = total > 0 ? Math.min(100, Math.round((ani.currentEpisodeNumber / total) * 100)) : 0
              const checked = selectedIds.has(ani.id)
              return (
                <article
                  key={ani.id}
                  onClick={() => (batchMode ? toggleSelect(ani.id) : onSelectAni(ani))}
                  className={`group relative cursor-pointer overflow-hidden rounded-2xl border bg-[var(--prism-surface)] transition duration-200 hover:-translate-y-1 hover:shadow-xl hover:shadow-indigo-500/10 ${
                    checked
                      ? 'border-indigo-500 ring-2 ring-indigo-500/35'
                      : 'border-[var(--prism-border)] hover:border-indigo-500/45'
                  } ${!ani.enable ? 'opacity-65' : ''}`}
                >
                  <div className="relative aspect-[2/3] w-full overflow-hidden bg-[var(--prism-surface-2)]">
                    <img
                      src={cover}
                      alt={ani.title}
                      loading="lazy"
                      className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                    />
                    <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/90 via-black/20 to-transparent" />

                    {/* 顶部季数/勾选与评分 */}
                    <div className="absolute top-2 right-2 left-2 flex items-center justify-between gap-1">
                      {batchMode ? (
                        <div
                          onClick={(e) => e.stopPropagation()}
                          className="rounded-md bg-black/55 p-1 backdrop-blur-md"
                        >
                          <Checkbox
                            checked={checked}
                            onCheckedChange={() => toggleSelect(ani.id)}
                          />
                        </div>
                      ) : (
                        <div className="flex items-center gap-1">
                          <span className="rounded-md bg-black/55 px-1.5 py-0.5 font-mono text-[10px] font-medium text-zinc-200 backdrop-blur-md">
                            S{ani.season}
                          </span>
                          {(ani.standbyRssList?.length || 0) > 0 && (
                            <span className="rounded-md bg-indigo-500/80 px-1.5 py-0.5 text-[10px] font-medium text-white backdrop-blur-md">
                              备用
                            </span>
                          )}
                        </div>
                      )}
                      {ani.score ? (
                        <span className="inline-flex items-center gap-0.5 rounded-md bg-black/55 px-1.5 py-0.5 font-mono text-[10px] font-semibold tabular-nums text-amber-300 backdrop-blur-md">
                          <Star className="h-2.5 w-2.5 fill-current" />
                          {Number(ani.score).toFixed(1)}
                        </span>
                      ) : null}
                    </div>

                    {/* 悬停播放图标 */}
                    {!batchMode && (
                      <div className="pointer-events-none absolute inset-0 flex items-center justify-center opacity-0 transition group-hover:opacity-100">
                        <div className="flex h-11 w-11 items-center justify-center rounded-full bg-indigo-500/90 text-white shadow-lg shadow-indigo-500/40 backdrop-blur-md">
                          <Play className="ml-0.5 h-5 w-5 fill-current" />
                        </div>
                      </div>
                    )}

                    {/* 底部标题与进度条 */}
                    <div className="absolute right-0 bottom-0 left-0 p-3">
                      <h3 className="line-clamp-2 text-xs font-semibold leading-snug text-white">
                        {ani.title}
                      </h3>
                      <div className="mt-1.5 flex items-center justify-between text-[10px] text-zinc-300">
                        <span className="truncate">{ani.subgroup || '默认字幕组'}</span>
                        <span className="shrink-0 font-mono tabular-nums">
                          {ani.currentEpisodeNumber}/{total || '?'}
                        </span>
                      </div>
                      <div className="mt-1.5 h-1 w-full overflow-hidden rounded-full bg-white/15">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-indigo-400 to-cyan-300"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  </div>
                </article>
              )
            })}
          </div>
        ) : (
          <div className="space-y-2">
            {filtered.map((ani) => {
              const cover = resolveCoverUrl(ani)
              const total = ani.totalEpisodeNumber || 0
              const checked = selectedIds.has(ani.id)
              return (
                <div
                  key={ani.id}
                  onClick={() => (batchMode ? toggleSelect(ani.id) : onSelectAni(ani))}
                  className={`flex cursor-pointer items-center gap-3.5 rounded-2xl border bg-[var(--prism-surface)] p-2.5 transition ${
                    checked
                      ? 'border-indigo-500 ring-1 ring-indigo-500/35'
                      : 'border-[var(--prism-border)] hover:border-indigo-500/45'
                  }`}
                >
                  {batchMode && (
                    <div onClick={(e) => e.stopPropagation()} className="pl-1">
                      <Checkbox checked={checked} onCheckedChange={() => toggleSelect(ani.id)} />
                    </div>
                  )}
                  <img
                    src={cover}
                    alt={ani.title}
                    loading="lazy"
                    className="h-14 w-10 shrink-0 rounded-lg object-cover"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-medium">{ani.title}</div>
                    <div className="mt-0.5 flex items-center gap-2 text-xs text-[var(--prism-muted)]">
                      <span>第 {ani.season} 季</span>
                      <span>·</span>
                      <span className="truncate">{ani.subgroup || '默认字幕组'}</span>
                      {(ani.standbyRssList?.length || 0) > 0 && (
                        <span className="shrink-0 rounded-md bg-indigo-500/15 px-1.5 py-0.5 text-[10px] font-medium text-indigo-400">
                          备用 RSS ×{ani.standbyRssList!.length}
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <span className="rounded-lg bg-[var(--prism-surface-2)] px-2.5 py-1 font-mono text-xs tabular-nums">
                      {ani.currentEpisodeNumber} / {total || '?'}
                    </span>
                    <span
                      className={`h-2 w-2 rounded-full ${ani.enable ? 'bg-emerald-400' : 'bg-zinc-500'}`}
                    />
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </section>

      {/* 批量操作悬浮栏 */}
      {batchMode && (
        <div className="fixed right-4 bottom-20 left-4 z-30 mx-auto max-w-3xl rounded-2xl border border-indigo-500/35 bg-[var(--prism-surface)]/95 p-3 shadow-2xl backdrop-blur-xl md:bottom-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs">
              <button
                type="button"
                onClick={selectAllFiltered}
                className="cursor-pointer rounded-lg border border-[var(--prism-border)] bg-[var(--prism-surface-2)] px-2.5 py-1 font-medium hover:border-indigo-500/45"
              >
                {allVisibleSelected ? '取消全选' : '全选当前'}
              </button>
              <span className="text-[var(--prism-muted)]">
                已选 <strong className="font-mono text-[var(--prism-text)]">{selectedItems.length}</strong> 项
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                disabled={batchBusy || !selectedItems.length}
                onClick={() => runBatchAction('enable')}
                className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-xl border border-[var(--prism-border)] bg-[var(--prism-surface-2)] px-2.5 text-xs font-medium hover:border-emerald-500/45 hover:text-emerald-400 disabled:opacity-40"
              >
                <Power className="h-3.5 w-3.5" />
                启用
              </button>
              <button
                type="button"
                disabled={batchBusy || !selectedItems.length}
                onClick={() => runBatchAction('disable')}
                className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-xl border border-[var(--prism-border)] bg-[var(--prism-surface-2)] px-2.5 text-xs font-medium hover:border-amber-500/45 hover:text-amber-400 disabled:opacity-40"
              >
                <Pause className="h-3.5 w-3.5" />
                暂停
              </button>
              <button
                type="button"
                disabled={batchBusy || !selectedItems.length}
                onClick={() => runBatchAction('scrape')}
                className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-xl border border-[var(--prism-border)] bg-[var(--prism-surface-2)] px-2.5 text-xs font-medium hover:border-indigo-500/45 hover:text-indigo-400 disabled:opacity-40"
              >
                <Sparkles className="h-3.5 w-3.5" />
                刮削
              </button>
              <button
                type="button"
                disabled={batchBusy || !selectedItems.length}
                onClick={() => runBatchAction('forceScrape')}
                className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-xl border border-amber-500/30 bg-[var(--prism-surface-2)] px-2.5 text-xs font-medium text-amber-600 hover:border-amber-500/60 disabled:opacity-40"
              >
                强制刮削
              </button>
              <button
                type="button"
                disabled={batchBusy || !selectedItems.length}
                onClick={() => runBatchAction('total')}
                className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-xl border border-[var(--prism-border)] bg-[var(--prism-surface-2)] px-2.5 text-xs font-medium hover:border-indigo-500/45 hover:text-indigo-400 disabled:opacity-40"
              >
                <Hash className="h-3.5 w-3.5" />
                更新集数
              </button>
              <button
                type="button"
                disabled={batchBusy || !selectedItems.length}
                onClick={() => {
                  setDeleteFiles(false)
                  setDeleteTargets(deleteTargets.length ? [] : selectedItems)
                }}
                className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-xl border border-rose-500/30 bg-rose-500/10 px-2.5 text-xs font-medium text-rose-400 hover:bg-rose-500/20 disabled:opacity-40"
              >
                <Trash2 className="h-3.5 w-3.5" />
                删除
              </button>
              <button
                type="button"
                onClick={exitBatchMode}
                aria-label="关闭批量栏"
                className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-xl text-[var(--prism-muted)] hover:text-[var(--prism-text)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          {deleteTargets.length > 0 && (
            <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--prism-border)] pt-2.5 text-xs">
              <p className="max-h-28 w-full overflow-y-auto break-words">
                {deleteTargets.map((item) => `${item.title}（第 ${item.season} 季）`).join('、')}
              </p>
              <label className="inline-flex cursor-pointer items-center gap-2 text-rose-400">
                <Checkbox
                  checked={deleteFiles}
                  onCheckedChange={(v) => setDeleteFiles(v === true)}
                />
                同时删除本地已下载文件
              </label>
              <button
                type="button"
                disabled={batchBusy}
                onClick={() => runBatchAction('delete')}
                className="cursor-pointer rounded-xl bg-rose-500 px-3.5 py-1.5 font-medium text-white hover:bg-rose-400 disabled:opacity-50"
              >
                确认删除 {deleteTargets.length} 项
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
