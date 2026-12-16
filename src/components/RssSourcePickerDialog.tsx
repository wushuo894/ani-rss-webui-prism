import { useEffect, useState } from 'react'
import { Check, Loader2, Plus, Repeat, Search, Sparkles } from 'lucide-react'
import type { RssSourceAnime, RssSourceGroup, RssSourceId, RssSubscriptionType } from '@/types/ani'
import { api, proxyImage } from '@/lib/api'
import { getRssMatchRules, RSS_SUBSCRIPTION_TYPES } from '@/lib/rss'
import { RssMatchSelect } from '@/components/RssMatchSelect'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Dialog, DialogContent, DialogHeader } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'

export type PickerSource = RssSourceId

export const PICKER_SOURCES: Array<{ id: PickerSource; label: string }> = [
  { id: 'anibt', label: 'AniBT' },
  { id: 'mikan', label: 'Mikan' },
  { id: 'ag', label: 'AnimeGarden' },
]

export interface SelectedRssGroup {
  url: string
  subgroup: string
  type: RssSubscriptionType
  matchRules: string[]
  keepOldAsStandby?: boolean
}

interface RssSourcePickerDialogProps {
  open: boolean
  mode: 'primary' | 'standby'
  initialSource?: PickerSource
  aniTitle?: string
  mikanTitle?: string
  bgmUrl?: string
  primaryUrl?: string
  existingStandbyUrls?: string[]
  onClose: () => void
  onSelect: (selected: SelectedRssGroup) => void
}

function cleanTitle(raw: string): string {
  return raw
    .replace(/\s*[（(](19|20)\d{2}[）)]/g, '')
    .replace(/\s*\[tmdbid=\d+]/gi, '')
    .trim()
}

function extractMikanId(urls: string[]): string {
  for (const raw of urls) {
    if (!raw?.trim()) continue
    try {
      const mikanId = new URL(raw.trim()).searchParams.get('bangumiId')
      if (mikanId) return mikanId
    } catch {
      // 忽略非法 URL
    }
  }
  return ''
}

function extractBgmId(bgmUrl: string): string {
  const m = bgmUrl.match(/subject\/(\d+)/)
  return m ? m[1] : ''
}

export function RssSourcePickerDialog({
  open,
  mode,
  initialSource = 'anibt',
  aniTitle = '',
  mikanTitle = '',
  bgmUrl = '',
  primaryUrl = '',
  existingStandbyUrls = [],
  onClose,
  onSelect,
}: RssSourcePickerDialogProps) {
  const [source, setSource] = useState<PickerSource>(initialSource)
  const [searchInput, setSearchInput] = useState('')
  const [matchHint, setMatchHint] = useState('')
  const [searching, setSearching] = useState(false)
  const [animeResults, setAnimeResults] = useState<RssSourceAnime[]>([])
  const [selectedAnime, setSelectedAnime] = useState<RssSourceAnime | null>(null)
  const [groups, setGroups] = useState<RssSourceGroup[]>([])
  const [groupsLoading, setGroupsLoading] = useState(false)
  const [keepOldAsStandby, setKeepOldAsStandby] = useState(false)
  const [matchChoices, setMatchChoices] = useState<Record<string, number>>({})

  const loadGroups = async (src: PickerSource, anime: RssSourceAnime) => {
    setSelectedAnime(anime)
    setGroups([])
    setMatchChoices({})
    setGroupsLoading(true)
    try {
      const res = await api.rssSourceGroups(src, anime.id)
      setGroups(Array.isArray(res.data) ? res.data : [])
    } finally {
      setGroupsLoading(false)
    }
  }

  /**
   * 参照官方 RssSourceView：
   * - Mikan 优先使用主/备用 URL 中的 bangumiId（id: xxx）精准匹配，其次 mikanTitle / title
   * - AniBT / AnimeGarden 优先使用 bgmUrl（bgmId）精准匹配；若 AniBT 精准无果则自动回退标题搜索
   */
  const runSmartQuery = async (src: PickerSource) => {
    setSearching(true)
    setSelectedAnime(null)
    setGroups([])
    setMatchHint('')

    const fallbackKeyword = cleanTitle(mikanTitle || aniTitle)

    try {
      if (src === 'mikan') {
        const mikanId = extractMikanId([primaryUrl, ...existingStandbyUrls])
        const keyword = mikanId ? `id: ${mikanId}` : fallbackKeyword
        setSearchInput(keyword)
        if (mikanId) {
          setMatchHint(`Mikan ID #${mikanId} 精准匹配`)
        }
        const res = await api.rssSourceList({ source: 'mikan', text: keyword })
        let flat = (res.data?.weeks || []).flatMap((w) => w.items || [])

        // 若 id 匹配无结果且存在标题，回退一次标题搜索
        if (flat.length === 0 && mikanId && fallbackKeyword) {
          setMatchHint('')
          setSearchInput(fallbackKeyword)
          const fbRes = await api.rssSourceList({ source: 'mikan', text: fallbackKeyword })
          flat = (fbRes.data?.weeks || []).flatMap((w) => w.items || [])
        }

        setAnimeResults(flat)
        if (flat.length === 1) {
          void loadGroups('mikan', flat[0])
        }
        return
      }

      // AniBT / AnimeGarden：优先用 bgmUrl 精准定位
      const cleanBgmUrl = bgmUrl.trim()
      if (cleanBgmUrl) {
        const bgmId = extractBgmId(cleanBgmUrl)
        setSearchInput('')
        setMatchHint(bgmId ? `Bangumi #${bgmId} 精准匹配` : 'Bangumi 链接精准匹配')
        const res = await api.rssSourceList({ source: src, bgmUrl: cleanBgmUrl })
        const flat = (res.data?.weeks || []).flatMap((w) => w.items || [])
        if (flat.length > 0) {
          setAnimeResults(flat)
          if (flat.length === 1) {
            void loadGroups(src, flat[0])
          }
          return
        }
        setMatchHint('')
      }

      // 回退：AniBT 支持标题搜索；AnimeGarden 展示当前列表
      const text = src === 'anibt' ? fallbackKeyword : ''
      setSearchInput(text)
      const res = await api.rssSourceList({ source: src, text })
      const flat = (res.data?.weeks || []).flatMap((w) => w.items || [])
      setAnimeResults(flat)
      if (flat.length === 1) {
        void loadGroups(src, flat[0])
      }
    } catch {
      setAnimeResults([])
    } finally {
      setSearching(false)
    }
  }

  const runManualSearch = async (src: PickerSource, keyword: string) => {
    const text = keyword.trim()
    setSearching(true)
    setSelectedAnime(null)
    setGroups([])
    setMatchHint(/^id:\s*\d+$/i.test(text) ? 'Mikan ID 精准匹配' : '')
    try {
      const res = await api.rssSourceList({ source: src, text })
      const flat = (res.data?.weeks || []).flatMap((w) => w.items || [])
      setAnimeResults(flat)
      if (flat.length === 1) {
        void loadGroups(src, flat[0])
      }
    } catch {
      setAnimeResults([])
    } finally {
      setSearching(false)
    }
  }

  useEffect(() => {
    if (!open) {
      setSelectedAnime(null)
      setGroups([])
      setAnimeResults([])
      setMatchHint('')
      return
    }
    setSource(initialSource)
    setKeepOldAsStandby(false)
    void runSmartQuery(initialSource)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initialSource, aniTitle, mikanTitle, bgmUrl, primaryUrl])

  /** 将所选 RSS 和同一组匹配条件一起交给编辑表单。 */
  const handleChoose = (group: RssSourceGroup) => {
    const url = (group.rss || '').trim()
    if (!url) return
    const subgroup = (group.name || '').trim() || '未知字幕组'
    onSelect({
      url,
      subgroup,
      type: RSS_SUBSCRIPTION_TYPES[source],
      matchRules: getRssMatchRules(group, matchChoices[group.rss] ?? -1),
      keepOldAsStandby: mode === 'primary' ? keepOldAsStandby : undefined,
    })

    if (mode === 'primary') {
      onClose()
    }
  }

  const standbySet = new Set(existingStandbyUrls.map((u) => u.trim()).filter(Boolean))

  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="flex max-h-[82vh] max-w-2xl flex-col">
        <DialogHeader
          title={mode === 'primary' ? '从数据源更换主 RSS' : '从数据源导入备用 RSS'}
          description={
            mode === 'primary'
              ? '自动通过 Bangumi ID / Mikan ID 精准定位番剧，也可手动搜索更换'
              : '自动通过 Bangumi ID / Mikan ID 精准定位番剧，选择其他字幕组加入备用源'
          }
          onClose={onClose}
        />

        <div className="space-y-2.5 border-b border-[var(--prism-border)] px-5 py-3">
          <div className="flex flex-wrap items-center gap-2">
            <Tabs
              value={source}
              onValueChange={(val) => {
                const next = val as PickerSource
                setSource(next)
                void runSmartQuery(next)
              }}
            >
              <TabsList>
                {PICKER_SOURCES.map((src) => (
                  <TabsTrigger key={src.id} value={src.id}>
                    {src.label}
                  </TabsTrigger>
                ))}
              </TabsList>
            </Tabs>

            {source !== 'ag' ? (
              <div className="flex min-w-0 flex-1 gap-2">
                <div className="relative flex-1">
                  <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[var(--prism-muted)]" />
                  <Input
                    value={searchInput}
                    onChange={(e) => setSearchInput(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && runManualSearch(source, searchInput)}
                    placeholder={
                      source === 'mikan'
                        ? '输入番剧关键词或 id: 1234…'
                        : '输入番剧关键词手动搜索…'
                    }
                    className="pl-8"
                  />
                </div>
                <Button
                  variant="primary"
                  size="md"
                  disabled={searching}
                  onClick={() => runManualSearch(source, searchInput)}
                >
                  {searching && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  搜索
                </Button>
              </div>
            ) : (
              <div className="flex flex-1 items-center justify-end text-[11px] text-[var(--prism-muted)]">
                AnimeGarden 通过 Bangumi ID 精准匹配当前番剧
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            {mode === 'primary' && primaryUrl.trim() ? (
              <label className="inline-flex cursor-pointer select-none items-center gap-2 text-xs text-[var(--prism-muted)] hover:text-[var(--prism-text)]">
                <Checkbox
                  checked={keepOldAsStandby}
                  onCheckedChange={(v) => setKeepOldAsStandby(v === true)}
                />
                更换时将当前主 RSS 自动保留到备用 RSS 列表
              </label>
            ) : (
              <span />
            )}

            {matchHint && (
              <Badge variant="success" className="rounded-full px-2.5 py-0.5 text-[11px]">
                <Sparkles className="h-3 w-3" />
                {matchHint}
              </Badge>
            )}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-5">
          {searching ? (
            <div className="flex items-center justify-center gap-2 py-12 text-xs text-[var(--prism-muted)]">
              <Loader2 className="h-4 w-4 animate-spin text-indigo-400" />
              正在匹配数据源…
            </div>
          ) : selectedAnime ? (
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="truncate text-xs font-semibold">{selectedAnime.title}</div>
                  <div className="text-[11px] text-[var(--prism-muted)]">
                    {mode === 'primary'
                      ? '选择目标字幕组替换主 RSS（将自动同步其推荐匹配规则）'
                      : '点击字幕组右侧按钮即可加入备用 RSS 列表'}
                  </div>
                </div>
                {animeResults.length > 1 && (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedAnime(null)
                      setGroups([])
                    }}
                    className="shrink-0 cursor-pointer rounded-lg border border-[var(--prism-border)] px-2.5 py-1 text-xs text-[var(--prism-muted)] hover:text-[var(--prism-text)]"
                  >
                    返回结果列表
                  </button>
                )}
              </div>

              {groupsLoading ? (
                <div className="flex items-center justify-center gap-2 py-10 text-xs text-[var(--prism-muted)]">
                  <Loader2 className="h-4 w-4 animate-spin text-indigo-400" />
                  正在加载字幕组列表…
                </div>
              ) : groups.length === 0 ? (
                <div className="rounded-xl border border-dashed border-[var(--prism-border)] py-10 text-center text-xs text-[var(--prism-muted)]">
                  未找到该番剧的字幕组 RSS
                </div>
              ) : (
                <div className="space-y-2">
                  {groups.map((g, i) => {
                    const rssUrl = (g.rss || '').trim()
                    const isPrimary = Boolean(primaryUrl && primaryUrl.trim() === rssUrl)
                    const isStandby = standbySet.has(rssUrl)
                    const disabled = !rssUrl || isPrimary || (mode === 'standby' && isStandby)

                    return (
                      <div
                        key={`${g.name}-${i}`}
                        className="flex items-center justify-between gap-3 rounded-xl border border-[var(--prism-border)] bg-[var(--prism-surface-2)]/45 px-3.5 py-2.5"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="truncate text-xs font-medium">{g.name || '未知字幕组'}</span>
                            {isStandby && mode === 'primary' && (
                              <span className="rounded-md bg-amber-500/15 px-1.5 py-0.5 text-[10px] text-amber-400">
                                已在备用中
                              </span>
                            )}
                            {g.groupRegex?.tags?.slice(0, 3).map((tag) => (
                              <span
                                key={tag}
                                className="rounded-md bg-indigo-500/12 px-1.5 py-0.5 text-[10px] text-indigo-400"
                              >
                                {tag}
                              </span>
                            ))}
                          </div>
                          {g.items?.[0]?.title && (
                            <div className="mt-1 truncate text-[11px] text-[var(--prism-muted)]">
                              最新：{g.items[0].title}
                            </div>
                          )}
                          {!disabled && (
                            <RssMatchSelect
                              group={g}
                              value={matchChoices[g.rss] ?? -1}
                              onChange={(value) => setMatchChoices((prev) => ({ ...prev, [g.rss]: value }))}
                            />
                          )}
                        </div>
                        <button
                          type="button"
                          disabled={disabled}
                          onClick={() => handleChoose(g)}
                          className={`inline-flex h-8 shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap rounded-xl px-3 text-xs font-medium transition disabled:cursor-default ${
                            isPrimary
                              ? 'border border-indigo-500/30 bg-indigo-500/10 text-indigo-400'
                              : mode === 'standby' && isStandby
                                ? 'border border-emerald-500/30 bg-emerald-500/10 text-emerald-400'
                                : 'bg-indigo-500 text-white hover:bg-indigo-400 disabled:opacity-45'
                          }`}
                        >
                          {isPrimary ? (
                            '当前主源'
                          ) : mode === 'standby' && isStandby ? (
                            <>
                              <Check className="h-3.5 w-3.5" />
                              已加入
                            </>
                          ) : mode === 'primary' ? (
                            <>
                              <Repeat className="h-3.5 w-3.5" />
                              设为主 RSS
                            </>
                          ) : (
                            <>
                              <Plus className="h-3.5 w-3.5" />
                              设为备用
                            </>
                          )}
                        </button>
                      </div>
                    )
                  })}
                </div>
              )}
            </div>
          ) : animeResults.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[var(--prism-border)] py-12 text-center text-xs text-[var(--prism-muted)]">
              没有匹配到相关番剧，请尝试切换数据源或缩短关键词重新搜索
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {animeResults.slice(0, 30).map((anime) => (
                <button
                  key={anime.id}
                  type="button"
                  onClick={() => loadGroups(source, anime)}
                  className="flex cursor-pointer items-center gap-3 rounded-xl border border-[var(--prism-border)] bg-[var(--prism-surface-2)]/40 p-2.5 text-left transition hover:border-indigo-500/45 hover:bg-indigo-500/5"
                >
                  {anime.cover ? (
                    <img
                      src={proxyImage(anime.cover)}
                      alt={anime.title}
                      className="h-14 w-10 shrink-0 rounded-md object-cover"
                    />
                  ) : (
                    <div className="flex h-14 w-10 shrink-0 items-center justify-center rounded-md bg-[var(--prism-surface)] text-[10px] text-[var(--prism-muted)]">
                      无图
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="line-clamp-2 text-xs font-medium leading-snug">{anime.title}</div>
                    <div className="mt-1 text-[10px] text-indigo-400">查看字幕组 →</div>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}
