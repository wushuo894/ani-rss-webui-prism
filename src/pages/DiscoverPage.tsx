import { useState, type FormEvent } from 'react'
import { useQuery } from '@tanstack/react-query'
import {
  Check,
  ChevronDown,
  Compass,
  Loader2,
  Plus,
  Search,
  Star,
  Trash2,
} from 'lucide-react'
import { toast } from 'sonner'
import type { AniItem, RssSourceAnime, RssSourceGroup, RssSourceId, RssSubscriptionType } from '@/types/ani'
import { api, proxyImage } from '@/lib/api'
import { getSubscribedRssUrls, RSS_SUBSCRIPTION_TYPES, scopeRssMatchRules } from '@/lib/rss'
import { AddAniDialog } from '@/components/AddAniDialog'
import { BatchAddAniDialog, type BatchQueueGroup } from '@/components/BatchAddAniDialog'
import { RssMatchDialog } from '@/components/RssMatchDialog'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Dialog, DialogContent, DialogHeader } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'

type SourceType = RssSourceId

const SOURCES: Array<{ id: SourceType; label: string }> = [
  { id: 'anibt', label: 'AniBT' },
  { id: 'mikan', label: 'Mikan' },
  { id: 'ag', label: 'AnimeGarden' },
]

interface QueuedSub {
  animeKey: string
  rss: string
  bgmUrl: string
  subgroup: string
  title: string
  type: RssSubscriptionType
  match: string[]
}

interface PendingGroupMatch {
  group: RssSourceGroup
  entry: Omit<QueuedSub, 'match'>
  action: 'queue' | 'subscribe'
}

interface SpecBadge {
  label: string
  tone: 'indigo' | 'emerald' | 'amber' | 'neutral'
}

/**
 * 从字幕组标签与最新种子标题中提取用户选源最关心的规格徽章（分辨率、字幕语言、编码封装）
 */
function extractGroupSpecs(group: RssSourceGroup): SpecBadge[] {
  const sample = [
    ...(group.groupRegex?.tags || []),
    ...(group.items || []).slice(0, 3).map((i) => i.title),
  ].join(' ')

  const badges: SpecBadge[] = []
  const push = (label: string, tone: SpecBadge['tone']) => {
    if (!badges.some((b) => b.label === label)) {
      badges.push({ label, tone })
    }
  }

  // 分辨率
  if (/2160p|4k/i.test(sample)) push('4K', 'indigo')
  else if (/1080p|1920x1080/i.test(sample)) push('1080P', 'indigo')
  else if (/720p|1280x720/i.test(sample)) push('720P', 'indigo')

  // 语言 / 字幕
  if (/简日|简繁日|CHS_JP|CHS&JP/i.test(sample)) push('简日', 'emerald')
  else if (/繁日|CHT_JP|CHT&JP/i.test(sample)) push('繁日', 'emerald')
  else if (/简繁|CHS&CHT|简中.*繁中/i.test(sample)) push('简繁', 'emerald')
  else if (/\bCHS\b|简体|简中|GB/i.test(sample)) push('简中', 'emerald')
  else if (/\bCHT\b|繁体|繁體|繁中|BIG5/i.test(sample)) push('繁中', 'emerald')

  if (/内封|外挂|ASS/i.test(sample)) push('软字幕', 'emerald')
  else if (/内嵌/i.test(sample)) push('内嵌', 'emerald')

  // 来源 / 编码 / 封装
  if (/HEVC|H\.?265|x265/i.test(sample)) push('HEVC', 'amber')
  else if (/AVC|H\.?264|x264/i.test(sample)) push('AVC', 'neutral')

  if (/WEB-DL/i.test(sample)) push('WEB-DL', 'neutral')
  else if (/WebRip/i.test(sample)) push('WebRip', 'neutral')
  else if (/BDRip|BluRay/i.test(sample)) push('BDRip', 'amber')

  if (/\bMKV\b/i.test(sample)) push('MKV', 'neutral')
  else if (/\bMP4\b/i.test(sample)) push('MP4', 'neutral')

  if (/Baha|巴哈/i.test(sample)) push('Baha', 'neutral')
  else if (/B-Global/i.test(sample)) push('B-Global', 'neutral')

  return badges.slice(0, 6)
}

/** 某些来源只提供条目 ID，用它补齐 RSS 解析所需的 Bangumi 地址。 */
function resolveGroupBgmUrl(group: RssSourceGroup, anime: RssSourceAnime): string {
  const id = group.bgmId || anime.bgmId
  return group.bgmUrl || anime.bgmUrl || (id ? `https://bgm.tv/subject/${id}` : '')
}

const BADGE_CLASS: Record<SpecBadge['tone'], string> = {
  indigo: 'border-indigo-500/30 bg-indigo-500/12 text-indigo-600 dark:text-indigo-300',
  emerald: 'border-emerald-500/30 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300',
  amber: 'border-amber-500/30 bg-amber-500/12 text-amber-700 dark:text-amber-300',
  neutral: 'border-[var(--prism-border)] bg-[var(--prism-surface)] text-[var(--prism-muted)]',
}

interface DiscoverPageProps {
  onSubscribed: () => void
}

export function DiscoverPage({ onSubscribed }: DiscoverPageProps) {
  const [source, setSource] = useState<SourceType>('anibt')
  const [inputText, setInputText] = useState('')
  const [searchText, setSearchText] = useState('')
  const [seasonKey, setSeasonKey] = useState<string>('default')
  const [activeWeekIdx, setActiveWeekIdx] = useState(0)

  const [selectedAnime, setSelectedAnime] = useState<RssSourceAnime | null>(null)
  const [groups, setGroups] = useState<RssSourceGroup[]>([])
  const [groupsLoading, setGroupsLoading] = useState(false)
  const [pendingMatch, setPendingMatch] = useState<PendingGroupMatch | null>(null)
  const [expandedGroups, setExpandedGroups] = useState<Set<string>>(new Set())
  const [addingRss, setAddingRss] = useState('')
  const [subscribedRss, setSubscribedRss] = useState<Set<string>>(new Set())
  const [previewAni, setPreviewAni] = useState<AniItem | null>(null)

  // 跨番剧批量订阅队列
  const [queue, setQueue] = useState<QueuedSub[]>([])
  const [batchGroups, setBatchGroups] = useState<BatchQueueGroup[]>([])
  const [batchDialogOpen, setBatchDialogOpen] = useState(false)

  const { data, isLoading, isFetching } = useQuery({
    queryKey: ['rssSource', source, searchText, seasonKey],
    queryFn: async () => {
      const res = await api.rssSourceList({
        source,
        text: searchText || undefined,
        season: seasonKey === 'default' ? undefined : seasonKey,
      })
      return res.data
    },
  })

  const seasons = data?.seasons || []
  const weeks = data?.weeks || []
  const currentWeek = weeks[Math.min(activeWeekIdx, Math.max(0, weeks.length - 1))]

  const handleSearch = (e: FormEvent) => {
    e.preventDefault()
    setActiveWeekIdx(0)
    setSearchText(inputText.trim())
  }

  const openAnimeGroups = async (anime: RssSourceAnime) => {
    setSelectedAnime(anime)
    setGroups([])
    setExpandedGroups(new Set())
    setGroupsLoading(true)
    try {
      const res = await api.rssSourceGroups(source, anime.id)
      setGroups(Array.isArray(res.data) ? res.data : [])
    } finally {
      setGroupsLoading(false)
    }
  }

  const toggleExpand = (key: string) => {
    setExpandedGroups((prev) => {
      const next = new Set(prev)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })
  }

  /** 记录用户点选的字幕组，确认匹配方式前不改队列或发起解析。 */
  const openGroupMatch = (group: RssSourceGroup, action: PendingGroupMatch['action']) => {
    if (!selectedAnime || !group.rss?.trim() || subscribedRss.has(group.rss)) return
    setPendingMatch({
      group,
      action,
      entry: {
        animeKey: group.animeKey || selectedAnime.bgmId || selectedAnime.bgmUrl || selectedAnime.id,
        rss: group.rss,
        bgmUrl: resolveGroupBgmUrl(group, selectedAnime),
        subgroup: group.name || '未知字幕组',
        title: selectedAnime.title,
        type: data?.rssType || RSS_SUBSCRIPTION_TYPES[source],
      },
    })
  }

  /** 解析元数据后回填匹配条件，解析接口只接收订阅来源等字段。 */
  const subscribeGroup = async (entry: QueuedSub) => {
    setAddingRss(entry.rss)
    try {
      const parsed = await api.rssToAni({
        url: entry.rss,
        bgmUrl: entry.bgmUrl,
        subgroup: entry.subgroup,
        type: entry.type,
      })
      if (parsed.data) {
        const match = scopeRssMatchRules(parsed.data.subgroup || entry.subgroup, entry.match)
        setPreviewAni({ ...parsed.data, match: [...(parsed.data.match || []), ...match] })
      }
    } finally {
      setAddingRss('')
    }
  }

  /** 只应用确认的匹配方式，修改已勾选字幕组时保留队列顺序。 */
  const confirmGroupMatch = (match: string[]) => {
    if (!pendingMatch) return
    const entry = { ...pendingMatch.entry, match }
    setPendingMatch(null)
    if (pendingMatch.action === 'subscribe') {
      void subscribeGroup(entry)
      return
    }
    setQueue((prev) => prev.some((item) => item.rss === entry.rss)
      ? prev.map((item) => item.rss === entry.rss ? entry : item)
      : [...prev, entry])
  }

  const openBatchPreview = () => {
    if (!queue.length) return

    // 按番剧分组：同番剧首个字幕组为主 RSS，其余自动作为备用 RSS
    const grouped = new Map<string, QueuedSub[]>()
    for (const item of queue) {
      const list = grouped.get(item.animeKey) || []
      list.push(item)
      grouped.set(item.animeKey, list)
    }

    const nextGroups: BatchQueueGroup[] = Array.from(grouped.entries()).map(([animeKey, items]) => {
      const [primary, ...rest] = items
      return {
        animeKey,
        title: primary.title,
        type: primary.type,
        primary: {
          rss: primary.rss,
          bgmUrl: primary.bgmUrl,
          subgroup: primary.subgroup,
          match: primary.match,
        },
        standby: rest.map((r) => ({
          label: r.subgroup || '未知字幕组',
          url: r.rss,
          offset: 0,
        })),
        standbyMatch: rest.flatMap((item) => scopeRssMatchRules(item.subgroup, item.match)),
      }
    })

    setBatchGroups(nextGroups)
    setBatchDialogOpen(true)
  }

  /** 只标记实际保存的源，用户在预览里移除的源继续留在队列。 */
  const markSubscribed = (urls: string[]) => {
    const added = new Set(urls)
    setSubscribedRss((prev) => new Set([...prev, ...added]))
    setQueue((prev) => prev.filter((item) => !added.has(item.rss)))
    onSubscribed()
  }

  return (
    <div className="space-y-5">
      {/* 顶部数据源切换 + 季度选择 + 搜索栏 */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <Tabs
            value={source}
            onValueChange={(v) => {
              setSource(v as SourceType)
              setSeasonKey('default')
              setActiveWeekIdx(0)
            }}
          >
            <TabsList className="bg-[var(--prism-surface)]">
              {SOURCES.map((s) => (
                <TabsTrigger key={s.id} value={s.id}>
                  {s.label}
                </TabsTrigger>
              ))}
            </TabsList>
          </Tabs>

          {seasons.length > 0 && (
            <div className="w-36">
              <Select
                value={seasonKey}
                onValueChange={(v) => {
                  setSeasonKey(v)
                  setActiveWeekIdx(0)
                }}
              >
                <SelectTrigger className="bg-[var(--prism-surface)]">
                  <SelectValue placeholder="当前季度" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="default">当前季度</SelectItem>
                  {seasons.map((s) => (
                    <SelectItem key={s.value} value={s.value}>
                      {s.label || `${s.year || ''} ${s.season || ''}`.trim()}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}
        </div>

        <form onSubmit={handleSearch} className="flex flex-1 gap-2 lg:max-w-md">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[var(--prism-muted)]" />
            <Input
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              placeholder="输入番剧关键词搜索…"
              className="bg-[var(--prism-surface)] pr-3 pl-8"
            />
          </div>
          <button
            type="submit"
            disabled={isFetching}
            className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl bg-indigo-500 px-4 text-xs font-medium text-white transition hover:bg-indigo-400 disabled:opacity-60"
          >
            {isFetching ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Search className="h-3.5 w-3.5" />}
            搜索
          </button>
        </form>
      </div>

      {/* 周分组胶囊 */}
      {weeks.length > 1 && (
        <div className="flex items-center gap-1 overflow-x-auto rounded-2xl border border-[var(--prism-border)] bg-[var(--prism-surface)] p-1">
          {weeks.map((w, idx) => (
            <button
              key={w.weekLabel}
              type="button"
              onClick={() => setActiveWeekIdx(idx)}
              className={`shrink-0 cursor-pointer rounded-xl px-3 py-1.5 text-xs font-medium transition ${
                idx === activeWeekIdx
                  ? 'bg-[var(--prism-surface-2)] text-[var(--prism-text)]'
                  : 'text-[var(--prism-muted)] hover:text-[var(--prism-text)]'
              }`}
            >
              {w.weekLabel} ({w.items.length})
            </button>
          ))}
        </div>
      )}

      {/* 海报网格 */}
      {isLoading ? (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
          {Array.from({ length: 12 }).map((_, i) => (
            <div
              key={i}
              className="aspect-[2/3] animate-pulse rounded-2xl border border-[var(--prism-border)] bg-[var(--prism-surface)]"
            />
          ))}
        </div>
      ) : !currentWeek || currentWeek.items.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[var(--prism-border)] py-20 text-center">
          <Compass className="mx-auto mb-2.5 h-8 w-8 text-[var(--prism-muted)]/60" />
          <div className="text-sm font-medium">暂无匹配的番剧结果</div>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
          {currentWeek.items.map((anime) => (
            <article
              key={anime.id}
              onClick={() => openAnimeGroups(anime)}
              className="group relative cursor-pointer overflow-hidden rounded-2xl border border-[var(--prism-border)] bg-[var(--prism-surface)] transition hover:-translate-y-1 hover:border-indigo-500/45"
            >
              <div className="relative aspect-[2/3] w-full overflow-hidden bg-[var(--prism-surface-2)]">
                {anime.cover ? (
                  <img
                    src={proxyImage(anime.cover)}
                    alt={anime.title}
                    loading="lazy"
                    className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center text-xs text-[var(--prism-muted)]">
                    无封面
                  </div>
                )}
                <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/90 via-black/15 to-transparent" />

                <div className="absolute top-2 right-2 left-2 flex items-center justify-between gap-1">
                  {anime.exists ? (
                    <span className="inline-flex items-center gap-0.5 rounded-md bg-emerald-500/85 px-1.5 py-0.5 text-[10px] font-medium text-white backdrop-blur-md">
                      <Check className="h-2.5 w-2.5" />
                      已订阅
                    </span>
                  ) : (
                    <span />
                  )}
                  {anime.score && anime.score > 0 ? (
                    <span className="inline-flex items-center gap-0.5 rounded-md bg-black/55 px-1.5 py-0.5 font-mono text-[10px] font-semibold tabular-nums text-amber-300 backdrop-blur-md">
                      <Star className="h-2.5 w-2.5 fill-current" />
                      {anime.score.toFixed(1)}
                    </span>
                  ) : null}
                </div>

                <div className="absolute right-0 bottom-0 left-0 p-3">
                  <h3 className="line-clamp-2 text-xs font-semibold leading-snug text-white">
                    {anime.title}
                  </h3>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      {/* 底部批量待订阅悬浮栏 */}
      {queue.length > 0 && (() => {
        const uniqueAnimes = new Set(queue.map((q) => q.animeKey)).size
        const standbyCount = Math.max(0, queue.length - uniqueAnimes)
        return (
          <div className="fixed right-4 bottom-[calc(5rem+var(--prism-safe-bottom))] left-4 z-30 mx-auto flex max-w-2xl flex-wrap items-center justify-between gap-2 rounded-2xl border border-indigo-500/40 bg-[var(--prism-surface)]/95 px-4 py-3 shadow-2xl backdrop-blur-xl md:bottom-6">
            <div className="text-xs">
              已选
              <strong className="mx-1 font-mono text-indigo-400">{uniqueAnimes}</strong>
              部番剧 ·
              <strong className="mx-1 font-mono text-indigo-400">{queue.length}</strong>
              个字幕组
              {standbyCount > 0 && (
                <Badge variant="primary" className="ml-1.5">
                  含 {standbyCount} 个备用 RSS
                </Badge>
              )}
            </div>
            <div className="flex items-center gap-2">
              <Button variant="outline" size="sm" onClick={() => setQueue([])}>
                <Trash2 className="h-3.5 w-3.5" />
                清空
              </Button>
              <Button variant="primary" size="sm" onClick={openBatchPreview}>
                <Plus className="h-3.5 w-3.5" />
                {uniqueAnimes === 1 ? '解析并预览' : `预览并批量订阅 (${uniqueAnimes} 部)`}
              </Button>
            </div>
          </div>
        )
      })()}

      {/* 选择字幕组弹窗 */}
      <Dialog open={Boolean(selectedAnime)} onOpenChange={(open) => !open && setSelectedAnime(null)}>
        <DialogContent className="flex max-h-[84vh] max-w-2xl flex-col">
          <DialogHeader
            title={selectedAnime?.title || ''}
            description="点击「订阅」预览并确认；勾选同一番剧的多个字幕组将自动合并为主 / 备用 RSS"
            onClose={() => setSelectedAnime(null)}
          />

          <div className="flex-1 space-y-2.5 overflow-y-auto p-4">
            {groupsLoading ? (
              <div className="space-y-2">
                {[1, 2, 3].map((i) => (
                  <Skeleton key={i} className="h-16" />
                ))}
              </div>
            ) : groups.length === 0 ? (
              <div className="py-12 text-center text-xs text-[var(--prism-muted)]">
                未获取到可用字幕组 RSS
              </div>
            ) : (
              groups.map((g) => {
                const key = g.rss || g.name
                const inQueue = queue.some((q) => q.rss === g.rss)
                const done = subscribedRss.has(g.rss)
                const specs = extractGroupSpecs(g)
                const expanded = expandedGroups.has(key)
                const itemCount = g.items?.length || 0

                return (
                  <div
                    key={key}
                    className={`rounded-xl border p-3.5 transition ${
                      inQueue
                        ? 'border-indigo-500/50 bg-indigo-500/8'
                        : 'border-[var(--prism-border)] bg-[var(--prism-surface-2)]/60'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex min-w-0 flex-1 items-start gap-2.5">
                        <div className="pt-0.5">
                          <Checkbox
                            checked={inQueue}
                            disabled={done || !g.rss?.trim()}
                            aria-label={`勾选${g.name || '该字幕组'}`}
                            onCheckedChange={(checked) => {
                              if (checked === true) openGroupMatch(g, 'queue')
                              else setQueue((prev) => prev.filter((item) => item.rss !== g.rss))
                            }}
                          />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-semibold">{g.name}</span>
                            {g.updateDay && (
                              <span className="font-mono text-[11px] tabular-nums text-[var(--prism-muted)]">
                                {g.updateDay}
                              </span>
                            )}
                          </div>

                          {/* 自动提取的规格徽章 + 展开查看种子按钮 */}
                          <div className="mt-2 flex flex-wrap items-center gap-1.5">
                            {specs.map((badge) => (
                              <span
                                key={badge.label}
                                className={`rounded-md border px-1.5 py-0.5 font-mono text-[10px] font-medium ${BADGE_CLASS[badge.tone]}`}
                              >
                                {badge.label}
                              </span>
                            ))}
                            {itemCount > 0 && (
                              <button
                                type="button"
                                onClick={() => toggleExpand(key)}
                                className="inline-flex cursor-pointer items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] text-[var(--prism-muted)] transition hover:bg-[var(--prism-surface)] hover:text-[var(--prism-text)]"
                              >
                                <span>{expanded ? '收起种子' : `查看 ${itemCount} 条种子`}</span>
                                <ChevronDown
                                  className={`h-3 w-3 transition-transform ${expanded ? 'rotate-180' : ''}`}
                                />
                              </button>
                            )}
                          </div>
                          {inQueue && !done && (
                            <button
                              type="button"
                              onClick={() => openGroupMatch(g, 'queue')}
                              className="mt-1.5 cursor-pointer text-xs text-indigo-400 hover:underline"
                            >
                              修改匹配方式
                            </button>
                          )}
                        </div>
                      </div>

                      {done ? (
                        <span className="inline-flex h-8 shrink-0 items-center gap-1 rounded-xl bg-emerald-500/15 px-3 text-xs font-medium text-emerald-400">
                          <Check className="h-3.5 w-3.5" />
                          已订阅
                        </span>
                      ) : (
                        <button
                          type="button"
                          disabled={Boolean(addingRss) || !g.rss?.trim()}
                          onClick={() => openGroupMatch(g, 'subscribe')}
                          className="inline-flex h-8 shrink-0 cursor-pointer items-center gap-1 rounded-xl bg-indigo-500 px-3 text-xs font-medium text-white transition hover:bg-indigo-400 disabled:opacity-50"
                        >
                          {addingRss === g.rss ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Plus className="h-3.5 w-3.5" />
                          )}
                          订阅
                        </button>
                      )}
                    </div>

                    {/* 展开后的完整种子列表（不截断，清晰可读） */}
                    {expanded && g.items && g.items.length > 0 && (
                      <div className="mt-3 max-h-52 space-y-1.5 overflow-y-auto border-t border-[var(--prism-border)] pt-2.5">
                        {g.items.map((ep, i) => (
                          <div
                            key={i}
                            className="rounded-lg border border-[var(--prism-border)] bg-[var(--prism-surface)]/80 px-2.5 py-2 text-[11px] leading-relaxed"
                          >
                            <div className="break-all text-[var(--prism-text)]">{ep.title}</div>
                            {(ep.formatSize || ep.publishedAt) && (
                              <div className="mt-1 flex items-center gap-2 font-mono text-[10px] tabular-nums text-[var(--prism-muted)]">
                                {ep.formatSize && <span>{ep.formatSize}</span>}
                                {ep.publishedAt && <span>{String(ep.publishedAt)}</span>}
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )
              })
            )}
          </div>
          {pendingMatch && (
            <RssMatchDialog
              group={pendingMatch.group}
              initialRules={queue.find((item) => item.rss === pendingMatch.entry.rss)?.match}
              confirmLabel={pendingMatch.action === 'queue' ? '确认匹配方式' : '下一步'}
              onCancel={() => setPendingMatch(null)}
              onConfirm={confirmGroupMatch}
            />
          )}
        </DialogContent>
      </Dialog>

      {/* 订阅预览与确认弹窗 */}
      <AddAniDialog
        open={Boolean(previewAni)}
        initialParsed={previewAni}
        onClose={() => setPreviewAni(null)}
        onAdded={(ani) => markSubscribed(getSubscribedRssUrls(ani))}
      />

      {/* 批量预览与确认弹窗 */}
      <BatchAddAniDialog
        open={batchDialogOpen}
        groups={batchGroups}
        onClose={() => setBatchDialogOpen(false)}
        onItemAdded={markSubscribed}
      />
    </div>
  )
}
