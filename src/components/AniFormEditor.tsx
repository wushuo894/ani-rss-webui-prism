import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import {
  Check,
  ChevronDown,
  ExternalLink,
  Layers,
  Loader2,
  RefreshCw,
  Rss,
  Search,
  SlidersHorizontal,
} from 'lucide-react'
import { toast } from 'sonner'
import type { AniItem, StandbyRssItem, TmdbGroupItem } from '@/types/ani'
import { api } from '@/lib/api'
import { changedFields } from '@/lib/utils'
import { detectRssType, getInvalidRssRule, isRssUrl, scopeRssMatchRules } from '@/lib/rss'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogFooter, DialogHeader } from '@/components/ui/dialog'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { normalizeStandbyRssList, StandbyRssEditor } from '@/components/StandbyRssEditor'
import {
  PICKER_SOURCES,
  RssSourcePickerDialog,
  type PickerSource,
  type SelectedRssGroup,
} from '@/components/RssSourcePickerDialog'
import { Input } from '@/components/ui/input'
import { NumberInput } from '@/components/ui/number-input'
import { Switch } from '@/components/ui/switch'
import { TagListEditor } from '@/components/ui/tag-list-editor'

export interface AniDraft {
  title: string
  subgroup: string
  bgmUrl: string
  themoviedbName: string
  tmdbId: string
  tmdbGroupId: string
  tmdbRaw?: AniItem['tmdb']
  url: string
  type: AniItem['type']
  season: number
  offset: number
  totalEpisodeNumber: number
  year: number
  month: number
  date: number
  ova: boolean
  globalExclude: boolean
  match: string[]
  exclude: string[]
  customPriorityKeywordsEnable: boolean
  customPriorityKeywords: string[]
  notDownloadText: string
  customDownloadPath: boolean
  customDownloadPathTemplate: string
  customRenameTemplateEnable: boolean
  customRenameTemplate: string
  customEpisode: boolean
  customEpisodeStr: string
  customEpisodeGroupIndex: number
  customTagsEnable: boolean
  customTags: string[]
  customCompleted: boolean
  customCompletedPathTemplate: string
  downloadNew: boolean
  omit: boolean
  message: boolean
  procrastinating: boolean
  upload: boolean
  standbyRssList: StandbyRssItem[]
}

function parseReleaseDateParts(ani: AniItem): { year: number; month: number; date: number } {
  const raw = ani.releaseDate
  if (typeof raw === 'string' && raw.trim()) {
    const m = raw.trim().match(/^(\d{4})-(\d{1,2})-(\d{1,2})/)
    if (m) {
      return { year: Number(m[1]), month: Number(m[2]), date: Number(m[3]) }
    }
  } else if (typeof raw === 'number' && Number.isFinite(raw)) {
    const d = new Date(raw)
    if (!Number.isNaN(d.getTime())) {
      return { year: d.getFullYear(), month: d.getMonth() + 1, date: d.getDate() }
    }
  }
  return {
    year: ani.year ?? new Date().getFullYear(),
    month: ani.month ?? 1,
    date: ani.date ?? 1,
  }
}

/** 将后端订阅转换成编辑表单，同时保留原始 TMDB 元数据。 */
export function buildAniDraft(ani: AniItem): AniDraft {
  const { year, month, date } = parseReleaseDateParts(ani)
  return {
    title: ani.title || '',
    subgroup: ani.subgroup || '',
    bgmUrl: ani.bgmUrl || '',
    themoviedbName: ani.themoviedbName || '',
    tmdbId: ani.tmdb?.id ? String(ani.tmdb.id) : '',
    tmdbGroupId: ani.tmdb?.tmdbGroupId || '',
    tmdbRaw: ani.tmdb ? { ...ani.tmdb } : undefined,
    url: ani.url || '',
    type: ani.type,
    season: ani.season ?? 1,
    offset: ani.offset ?? 0,
    totalEpisodeNumber: ani.totalEpisodeNumber ?? 0,
    year,
    month,
    date,
    ova: Boolean(ani.ova),
    globalExclude: ani.globalExclude !== false,
    match: [...(ani.match || [])],
    exclude: [...(ani.exclude || [])],
    customPriorityKeywordsEnable: Boolean(ani.customPriorityKeywordsEnable),
    customPriorityKeywords: [...(ani.customPriorityKeywords || [])],
    notDownloadText: (ani.notDownload || []).join(', '),
    customDownloadPath: Boolean(ani.customDownloadPath),
    customDownloadPathTemplate: ani.customDownloadPathTemplate || '',
    customRenameTemplateEnable: Boolean(ani.customRenameTemplateEnable),
    customRenameTemplate: ani.customRenameTemplate || '',
    customEpisode: Boolean(ani.customEpisode),
    customEpisodeStr: ani.customEpisodeStr || '',
    customEpisodeGroupIndex: ani.customEpisodeGroupIndex ?? 0,
    customTagsEnable: Boolean(ani.customTagsEnable),
    customTags: [...(ani.customTags || [])],
    customCompleted: Boolean(ani.customCompleted),
    customCompletedPathTemplate: ani.customCompletedPathTemplate || '',
    downloadNew: Boolean(ani.downloadNew),
    omit: ani.omit !== false,
    message: ani.message !== false,
    procrastinating: Boolean(ani.procrastinating),
    upload: Boolean(ani.upload),
    standbyRssList: (ani.standbyRssList || []).map((item) => ({
      label: item.label || '',
      url: item.url || '',
      offset: item.offset ?? 0,
    })),
  }
}

/** 兼容中英文分隔符和小数集号，拒绝无穷值及非十进制输入。 */
function parseEpisodeList(value: string): Array<number | null> {
  return value.split(/[,，、\s]+/).filter(Boolean).map((token) => {
    const number = Number(token)
    return /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(token) && Number.isFinite(number) ? number : null
  })
}

/** 保存前检查输入，保留用户可以修改的原始文本。 */
function hasInvalidEpisodeList(draft: AniDraft): boolean {
  return parseEpisodeList(draft.notDownloadText).includes(null)
}

/** 新增和编辑使用相同的保存校验。 */
export function getAniDraftError(draft: AniDraft, base?: AniItem): string | undefined {
  if ((!base || draft.url.trim() !== base.url?.trim()) && !isRssUrl(draft.url)) {
    return '请输入有效的主 RSS 链接'
  }
  if (draft.standbyRssList.some((item) => item.url.trim() && !isRssUrl(item.url))) {
    return '请输入有效的备用 RSS 链接'
  }
  const invalid = getInvalidRssRule([...draft.match, ...draft.exclude, ...(draft.customEpisode ? [draft.customEpisodeStr] : [])])
  if (invalid !== undefined) return `正则语法有误：${invalid}`
  if (hasInvalidEpisodeList(draft)) return '请修正跳过指定集数中的无效数字'
}

/** 将表单字段映射回后端订阅结构。 */
export function applyAniDraft(ani: AniItem, draft: AniDraft): AniItem {
  const notDownload = parseEpisodeList(draft.notDownloadText).filter((value) => value !== null)

  const pad = (n: number) => String(Math.max(1, n)).padStart(2, '0')
  const releaseDate = `${draft.year}-${pad(draft.month)}-${pad(draft.date)}`

  const baseTmdb = draft.tmdbRaw || ani.tmdb
  const nextTmdb = draft.tmdbId.trim()
    ? {
        ...(baseTmdb || {}),
        id: draft.tmdbId.trim(),
        name: draft.themoviedbName.trim() || baseTmdb?.name || '',
        tmdbGroupId: draft.tmdbGroupId.trim(),
      }
    : baseTmdb

  return {
    ...ani,
    title: draft.title.trim() || ani.title,
    subgroup: draft.subgroup.trim(),
    bgmUrl: draft.bgmUrl.trim(),
    themoviedbName: draft.themoviedbName.trim(),
    tmdb: nextTmdb,
    url: draft.url.trim(),
    type: draft.type,
    season: draft.season,
    offset: draft.offset,
    totalEpisodeNumber: draft.totalEpisodeNumber,
    releaseDate,
    ova: draft.ova,
    globalExclude: draft.globalExclude,
    match: draft.match,
    exclude: draft.exclude,
    customPriorityKeywordsEnable: draft.customPriorityKeywordsEnable,
    customPriorityKeywords: draft.customPriorityKeywords,
    notDownload,
    customDownloadPath: draft.customDownloadPath,
    customDownloadPathTemplate: draft.customDownloadPathTemplate.trim(),
    customRenameTemplateEnable: draft.customRenameTemplateEnable,
    customRenameTemplate: draft.customRenameTemplate.trim(),
    customEpisode: draft.customEpisode,
    customEpisodeStr: draft.customEpisodeStr.trim(),
    customEpisodeGroupIndex: draft.customEpisodeGroupIndex,
    customTagsEnable: draft.customTagsEnable,
    customTags: draft.customTags,
    customCompleted: draft.customCompleted,
    customCompletedPathTemplate: draft.customCompletedPathTemplate.trim(),
    downloadNew: draft.downloadNew,
    omit: draft.omit,
    message: draft.message,
    procrastinating: draft.procrastinating,
    upload: draft.upload,
    standbyRssList: normalizeStandbyRssList(draft.standbyRssList),
  }
}

/** 使用同一份表单基线比较，避免把显示默认值或后来更新的后台字段补写回去。 */
export function getAniDraftChanges(ani: AniItem, draft: AniDraft): Pick<AniItem, 'id'> & Partial<AniItem> {
  return { ...changedFields(applyAniDraft(ani, buildAniDraft(ani)), applyAniDraft(ani, draft)), id: ani.id }
}

function CompactSwitch({
  label,
  checked,
  onChange,
}: {
  label: string
  checked: boolean
  onChange: (val: boolean) => void
}) {
  return (
    <div
      onClick={() => onChange(!checked)}
      className="flex cursor-pointer items-center justify-between gap-2 rounded-xl border border-[var(--prism-border)] bg-[var(--prism-surface-2)]/55 px-3 py-2 transition hover:border-indigo-500/35"
    >
      <span className="text-xs font-medium">{label}</span>
      <div onClick={(e) => e.stopPropagation()}>
        <Switch checked={checked} onCheckedChange={onChange} />
      </div>
    </div>
  )
}

interface AniFormEditorProps {
  baseAni: AniItem
  draft: AniDraft
  onChange: (update: (current: AniDraft) => AniDraft) => void
  /** 外部控制显示哪一部分（详情抽屉使用）；不传则内置「订阅配置 / 备用 RSS」两标签切换（添加弹窗使用） */
  activeSection?: 'config' | 'standby'
  /** 默认折叠高级配置（路径、重命名、行为选项），保持添加弹窗简洁 */
  defaultCollapseAdvanced?: boolean
}

export function AniFormEditor({
  baseAni,
  draft,
  onChange,
  activeSection,
  defaultCollapseAdvanced = false,
}: AniFormEditorProps) {
  const [internalTab, setInternalTab] = useState<'config' | 'standby'>('config')
  const [advancedOpen, setAdvancedOpen] = useState(!defaultCollapseAdvanced)
  const [busy, setBusy] = useState<'' | 'tmdb' | 'bgm'>('')
  const [primaryPickerOpen, setPrimaryPickerOpen] = useState(false)
  const [primaryPickerSource, setPrimaryPickerSource] = useState<PickerSource>('anibt')
  const [tmdbIdDialogOpen, setTmdbIdDialogOpen] = useState(false)
  const [tmdbIdInput, setTmdbIdInput] = useState('')
  const [tmdbMatching, setTmdbMatching] = useState(false)
  const [tmdbGroupDialogOpen, setTmdbGroupDialogOpen] = useState(false)
  const [tmdbGroupLoading, setTmdbGroupLoading] = useState(false)
  const [tmdbGroups, setTmdbGroups] = useState<TmdbGroupItem[]>([])
  const tmdbGroupRequest = useRef(0)

  const currentSection = activeSection ?? internalTab
  const active = useRef(false)
  useLayoutEffect(() => {
    active.current = true
    return () => { active.current = false }
  }, [])

  // 切换不同番剧时重置状态
  useEffect(() => {
    setInternalTab('config')
    setAdvancedOpen(!defaultCollapseAdvanced)
  }, [baseAni.id, baseAni.url, defaultCollapseAdvanced])

  /** 合并到响应到达时的草稿，并丢弃输入条件已经变化的同步结果。 */
  const updateDraft = (patch: Partial<AniDraft> | ((current: AniDraft) => Partial<AniDraft>)) => {
    if (!active.current) return
    onChange((current) => ({ ...current, ...(typeof patch === 'function' ? patch(current) : patch) }))
  }

  const handleSyncTmdb = async () => {
    setBusy('tmdb')
    try {
      const res = await api.getThemoviedbName({
        title: draft.title.trim() || baseAni.title,
        ova: draft.ova,
      })
      const result = res.data
      if (active.current && result) {
        // 只有剧集仍是同一个 TMDB 条目时，旧剧集组才有效。
        updateDraft((current) => {
          if (current.title !== draft.title || current.ova !== draft.ova || current.tmdbId !== draft.tmdbId) return {}
          const tmdbId = result.tmdb?.id ? String(result.tmdb.id) : current.tmdbId
          return {
            themoviedbName: current.themoviedbName === draft.themoviedbName
              ? result.themoviedbName || current.themoviedbName : current.themoviedbName,
            title: result.themoviedbName || current.title,
            tmdbId,
            tmdbGroupId: tmdbId === current.tmdbId ? current.tmdbGroupId : '',
            tmdbRaw: result.tmdb ? { ...result.tmdb } : current.tmdbRaw,
          }
        })
      }
    } finally {
      setBusy('')
    }
  }

  const parsedTmdbIdInput = (() => {
    const raw = tmdbIdInput.trim()
    if (!raw) return ''
    if (/^\d+$/.test(raw)) return raw
    const m = raw.match(/\/(?:tv|movie)\/(\d+)/)
    return m ? m[1] : ''
  })()

  const handleMatchTmdbById = async () => {
    if (tmdbMatching) return
    if (!parsedTmdbIdInput) {
      toast.warning('请输入有效的 TMDB 数字 ID 或详情页链接')
      return
    }
    setTmdbMatching(true)
    try {
      const res = await api.getThemoviedbName({
        tmdbId: parsedTmdbIdInput,
        ova: draft.ova,
      })
      const result = res.data
      if (active.current && result) {
        updateDraft((current) => current.ova !== draft.ova || current.tmdbId !== draft.tmdbId ? {} : {
          tmdbId: result.tmdb?.id ? String(result.tmdb.id) : parsedTmdbIdInput,
          themoviedbName: current.themoviedbName === draft.themoviedbName
            ? result.themoviedbName || result.tmdb?.name || current.themoviedbName : current.themoviedbName,
          tmdbRaw: result.tmdb ? { ...result.tmdb } : current.tmdbRaw,
          tmdbGroupId: '',
        })
        setTmdbIdDialogOpen(false)
      }
    } finally {
      setTmdbMatching(false)
    }
  }

  const handleOpenTmdbGroups = async () => {
    const request = ++tmdbGroupRequest.current
    setTmdbGroupDialogOpen(true)
    setTmdbGroupLoading(true)
    setTmdbGroups([])
    try {
      const res = await api.getThemoviedbGroup(applyAniDraft(baseAni, draft))
      if (active.current && tmdbGroupRequest.current === request) {
        setTmdbGroups(Array.isArray(res.data) ? res.data : [])
      }
    } finally {
      if (tmdbGroupRequest.current === request) setTmdbGroupLoading(false)
    }
  }

  /** 关闭剧集组时废弃请求，重新打开只使用当前 TMDB 的结果。 */
  const closeTmdbGroups = () => {
    tmdbGroupRequest.current++
    setTmdbGroupDialogOpen(false)
  }

  const handleSyncBgm = async () => {
    setBusy('bgm')
    try {
      const res = await api.getBgmTitle(applyAniDraft(baseAni, draft))
      const title = res.data
      if (title) {
        updateDraft((current) => current.bgmUrl === draft.bgmUrl && current.title === draft.title &&
          current.tmdbId === draft.tmdbId ? { title } : {})
      }
    } finally {
      setBusy('')
    }
  }

  const handleReplacePrimaryRss = (selected: SelectedRssGroup) => {
    const nextStandby = draft.standbyRssList.filter((it) => it.url.trim() !== selected.url)
    if (
      selected.keepOldAsStandby &&
      draft.url.trim() &&
      draft.url.trim() !== selected.url &&
      !nextStandby.some((it) => it.url.trim() === draft.url.trim())
    ) {
      nextStandby.unshift({
        label: draft.subgroup.trim() || '原主字幕组',
        url: draft.url.trim(),
        offset: draft.offset,
      })
    }

    // 用户选择「全部资源」时也要清掉该字幕组之前的限制。
    const prefix = `{{${selected.subgroup}}}:`
    const nextMatch = [...draft.match.filter((it) => !it.startsWith(prefix)), ...scopeRssMatchRules(selected.subgroup, selected.matchRules)]

    const nextDraft: AniDraft = {
      ...draft,
      url: selected.url,
      type: selected.type,
      subgroup: selected.subgroup,
      standbyRssList: nextStandby,
      match: nextMatch,
    }
    updateDraft(nextDraft)
    toast.success(
      selected.keepOldAsStandby
        ? `已更换主 RSS 为「${selected.subgroup}」，原主源已移入备用列表`
        : `已更换主 RSS 为「${selected.subgroup}」`,
    )
  }

  return (
    <div className="space-y-4">
      {/* 内置 Tab 切换（Radix Tabs，仅未由外层接管时展示，如添加弹窗） */}
      {!activeSection && (
        <Tabs value={internalTab} onValueChange={(v) => setInternalTab(v as 'config' | 'standby')}>
          <TabsList className="grid w-full grid-cols-2">
            <TabsTrigger value="config">
              <SlidersHorizontal className="h-3.5 w-3.5" />
              订阅配置
            </TabsTrigger>
            <TabsTrigger value="standby">
              <Rss className="h-3.5 w-3.5" />
              备用 RSS
              {draft.standbyRssList.length > 0 && (
                <Badge variant="primary" className="rounded-full font-mono">
                  {draft.standbyRssList.length}
                </Badge>
              )}
            </TabsTrigger>
          </TabsList>
        </Tabs>
      )}

      {currentSection === 'config' && (
        <div className="space-y-4">
          {/* 1. 基本信息与数据源 */}
          <section className="space-y-3 rounded-2xl border border-[var(--prism-border)] bg-[var(--prism-surface-2)]/30 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="text-xs font-semibold">基本信息与数据源</h4>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={Boolean(busy)}
                  onClick={handleSyncTmdb}
                  className="cursor-pointer rounded-lg border border-[var(--prism-border)] bg-[var(--prism-surface)] px-2 py-1 text-[11px] text-[var(--prism-muted)] hover:border-indigo-500/45 hover:text-[var(--prism-text)] disabled:opacity-50"
                >
                  {busy === 'tmdb' ? '获取中…' : '同步 TMDB 标题'}
                </button>
                <button
                  type="button"
                  disabled={Boolean(busy)}
                  onClick={handleSyncBgm}
                  className="cursor-pointer rounded-lg border border-[var(--prism-border)] bg-[var(--prism-surface)] px-2 py-1 text-[11px] text-[var(--prism-muted)] hover:border-indigo-500/45 hover:text-[var(--prism-text)] disabled:opacity-50"
                >
                  {busy === 'bgm' ? '获取中…' : '同步 BGM 标题'}
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs text-[var(--prism-muted)]">番剧标题</label>
                <Input
                  value={draft.title}
                  onChange={(e) => updateDraft({ title: e.target.value })}
                />
              </div>
              <div className="sm:col-span-2">
                <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
                  <label className="text-xs text-[var(--prism-muted)]">TMDB 条目</label>
                  <div className="flex items-center gap-1.5">
                    {draft.tmdbId && (
                      <a
                        href={`https://www.themoviedb.org/${draft.ova ? 'movie' : 'tv'}/${draft.tmdbId}`}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 rounded-md bg-indigo-500/12 px-2 py-0.5 font-mono text-[10px] text-indigo-400 hover:bg-indigo-500/20"
                      >
                        #{draft.tmdbId}
                        <ExternalLink className="h-2.5 w-2.5" />
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setTmdbIdInput(draft.tmdbId)
                        setTmdbIdDialogOpen(true)
                      }}
                      className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-[var(--prism-border)] bg-[var(--prism-surface)] px-2 py-0.5 text-[11px] text-[var(--prism-muted)] hover:border-indigo-500/45 hover:text-[var(--prism-text)]"
                    >
                      <Search className="h-3 w-3" />
                      指定 ID
                    </button>
                    {!draft.ova && draft.tmdbId && (
                      <button
                        type="button"
                        onClick={handleOpenTmdbGroups}
                        className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-[var(--prism-border)] bg-[var(--prism-surface)] px-2 py-0.5 text-[11px] text-[var(--prism-muted)] hover:border-indigo-500/45 hover:text-[var(--prism-text)]"
                      >
                        <Layers className="h-3 w-3" />
                        剧集组{draft.tmdbGroupId ? ' (已选)' : ''}
                      </button>
                    )}
                  </div>
                </div>
                <Input
                  value={draft.themoviedbName}
                  onChange={(e) => updateDraft({ themoviedbName: e.target.value })}
                  placeholder="TMDB 标题"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs text-[var(--prism-muted)]">Bangumi 链接</label>
                <Input
                  value={draft.bgmUrl}
                  onChange={(e) => updateDraft({ bgmUrl: e.target.value })}
                  className="font-mono"
                />
              </div>
              {/* 主 RSS 与字幕组组合块 */}
              <div className="space-y-2.5 rounded-xl border border-[var(--prism-border)] bg-[var(--prism-surface)]/70 p-3 sm:col-span-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs font-medium text-[var(--prism-text)]">
                    <Rss className="h-3.5 w-3.5 text-indigo-400" />
                    <span>主RSS</span>
                  </div>
                  <div className="flex items-center gap-1 rounded-lg border border-[var(--prism-border)] bg-[var(--prism-surface-2)]/70 p-0.5">
                    <span className="px-1.5 text-[10px] text-[var(--prism-muted)]">更换源</span>
                    {PICKER_SOURCES.map((src) => (
                      <button
                        key={src.id}
                        type="button"
                        onClick={() => {
                          setPrimaryPickerSource(src.id)
                          setPrimaryPickerOpen(true)
                        }}
                        className="cursor-pointer rounded-md px-2 py-0.5 text-[11px] font-medium text-[var(--prism-muted)] transition hover:bg-indigo-500/15 hover:text-indigo-400"
                      >
                        {src.label}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-12">
                  <div className="sm:col-span-8">
                    <label className="mb-1 block text-[11px] text-[var(--prism-muted)]">主 RSS 链接</label>
                    <Input
                      value={draft.url}
                      onChange={(e) => updateDraft({ url: e.target.value })}
                      className="font-mono"
                    />
                  </div>
                  <div className="sm:col-span-4">
                    <label className="mb-1 block text-[11px] text-[var(--prism-muted)]">字幕组</label>
                    <Input
                      value={draft.subgroup}
                      onChange={(e) => updateDraft({ subgroup: e.target.value })}
                      placeholder="例如 LoliHouse"
                    />
                  </div>
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs text-[var(--prism-muted)]">季度 (Season)</label>
                <NumberInput
                  min={0}
                  value={draft.season}
                  onChange={(v) => updateDraft({ season: v })}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-[var(--prism-muted)]">集数偏移 (Offset)</label>
                <NumberInput
                  value={draft.offset}
                  onChange={(v) => updateDraft({ offset: v })}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-[var(--prism-muted)]">总集数</label>
                <NumberInput
                  min={0}
                  value={draft.totalEpisodeNumber}
                  onChange={(v) => updateDraft({ totalEpisodeNumber: v })}
                />
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                <div>
                  <label className="mb-1 block text-xs text-[var(--prism-muted)]">年</label>
                  <NumberInput
                    min={1970}
                    max={2100}
                    value={draft.year}
                    onChange={(v) => updateDraft({ year: v })}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-[var(--prism-muted)]">月</label>
                  <NumberInput
                    min={1}
                    max={12}
                    value={draft.month}
                    onChange={(v) => updateDraft({ month: v })}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-[var(--prism-muted)]">日</label>
                  <NumberInput
                    min={1}
                    max={31}
                    value={draft.date}
                    onChange={(v) => updateDraft({ date: v })}
                  />
                </div>
              </div>
            </div>
          </section>

          {/* 2. 匹配、排除与优先级 */}
          <section className="space-y-3 rounded-2xl border border-[var(--prism-border)] bg-[var(--prism-surface-2)]/30 p-4">
            <h4 className="text-xs font-semibold">匹配、排除与优先级</h4>

            <div className="space-y-3">
              <div>
                <label className="mb-1.5 block text-xs text-[var(--prism-muted)]">
                  匹配规则（命中才下载，留空则匹配全部）
                </label>
                <TagListEditor
                  value={draft.match}
                  regex
                  onChange={(match) => updateDraft({ match })}
                  tone="indigo"
                  placeholder="输入匹配关键词或正则，按回车添加…"
                  presets={['1080P', '2160P', '简日', 'CHS', 'HEVC', 'WebRip']}
                  emptyText="未设置匹配规则（默认匹配全部）"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs text-[var(--prism-muted)]">
                  排除规则（命中任意一条则跳过）
                </label>
                <TagListEditor
                  value={draft.exclude}
                  regex
                  onChange={(exclude) => updateDraft({ exclude })}
                  tone="rose"
                  placeholder="输入排除关键词或正则，按回车添加…"
                  presets={['720P', '繁日', 'BIG5', 'CHT', '合集', 'HEVC']}
                  emptyText="未设置排除规则"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-[var(--prism-muted)]">
                  跳过指定集数（如 0，12.5）
                </label>
                <Input
                  value={draft.notDownloadText}
                  onChange={(e) => updateDraft({ notDownloadText: e.target.value })}
                  placeholder="0, 12.5"
                  className="font-mono"
                />
                {hasInvalidEpisodeList(draft) && <p className="mt-1 text-xs text-rose-500">请输入有效的集数，可用逗号或空格分隔。</p>}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <CompactSwitch
                label="应用全局排除规则"
                checked={draft.globalExclude}
                onChange={(v) => updateDraft({ globalExclude: v })}
              />
              <CompactSwitch
                label="独立关键词优先级"
                checked={draft.customPriorityKeywordsEnable}
                onChange={(v) => updateDraft({ customPriorityKeywordsEnable: v })}
              />
            </div>

            {draft.customPriorityKeywordsEnable && (
              <div>
                <label className="mb-1.5 block text-xs text-[var(--prism-muted)]">
                  独立优先级关键词（越靠前优先级越高）
                </label>
                <TagListEditor
                  value={draft.customPriorityKeywords}
                  onChange={(customPriorityKeywords) => updateDraft({ customPriorityKeywords })}
                  tone="amber"
                  sortable
                  placeholder="输入优先级关键词，按回车添加…"
                  presets={['简日双语', '简中', '1080P', '2160P', 'HEVC']}
                  emptyText="未设置优先级关键词"
                />
              </div>
            )}
          </section>

          {/* 3. 高级配置（自定义路径、重命名、行为选项；添加模式默认折叠） */}
          {defaultCollapseAdvanced && (
            <button
              type="button"
              onClick={() => setAdvancedOpen((v) => !v)}
              className="flex w-full cursor-pointer items-center justify-between rounded-2xl border border-[var(--prism-border)] bg-[var(--prism-surface-2)]/30 px-4 py-2.5 text-xs font-medium text-[var(--prism-muted)] transition hover:border-indigo-500/40 hover:text-[var(--prism-text)]"
            >
              <span>高级配置（自定义路径、重命名模板、行为选项）</span>
              <ChevronDown
                className={`h-4 w-4 transition ${advancedOpen ? 'rotate-180' : ''}`}
              />
            </button>
          )}

          {advancedOpen && (
            <>
              <section className="space-y-3 rounded-2xl border border-[var(--prism-border)] bg-[var(--prism-surface-2)]/30 p-4">
                <h4 className="text-xs font-semibold">自定义路径、命名与解析</h4>

                <div className="space-y-2.5">
                  <CompactSwitch
                    label="自定义下载路径"
                    checked={draft.customDownloadPath}
                    onChange={(v) => updateDraft({ customDownloadPath: v })}
                  />
                  {draft.customDownloadPath && (
                    <Input
                      value={draft.customDownloadPathTemplate}
                      onChange={(e) => updateDraft({ customDownloadPathTemplate: e.target.value })}
                      placeholder="例如：/Media/Anime/${title}/Season ${season}"
                      className="font-mono"
                    />
                  )}

                  <CompactSwitch
                    label="自定义重命名模板"
                    checked={draft.customRenameTemplateEnable}
                    onChange={(v) => updateDraft({ customRenameTemplateEnable: v })}
                  />
                  {draft.customRenameTemplateEnable && (
                    <Input
                      value={draft.customRenameTemplate}
                      onChange={(e) => updateDraft({ customRenameTemplate: e.target.value })}
                      placeholder="例如：${title} S${seasonFormat}E${episodeFormat}"
                      className="font-mono"
                    />
                  )}

                  <CompactSwitch
                    label="自定义集数解析正则"
                    checked={draft.customEpisode}
                    onChange={(v) => updateDraft({ customEpisode: v })}
                  />
                  {draft.customEpisode && (
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-4">
                      <div className="sm:col-span-3">
                        <Input
                          value={draft.customEpisodeStr}
                          onChange={(e) => updateDraft({ customEpisodeStr: e.target.value })}
                          placeholder="集数提取正则，例如：\[(\d{2})\]"
                          className="font-mono"
                        />
                      </div>
                      <NumberInput
                        min={0}
                        value={draft.customEpisodeGroupIndex}
                        onChange={(v) => updateDraft({ customEpisodeGroupIndex: v })}
                      />
                    </div>
                  )}

                  <CompactSwitch
                    label="自定义下载器标签"
                    checked={draft.customTagsEnable}
                    onChange={(v) => updateDraft({ customTagsEnable: v })}
                  />
                  {draft.customTagsEnable && (
                    <TagListEditor
                      value={draft.customTags}
                      onChange={(customTags) => updateDraft({ customTags })}
                      tone="indigo"
                      placeholder="输入标签名按回车添加…"
                      emptyText="未设置自定义标签"
                    />
                  )}

                  <CompactSwitch
                    label="下载完成后移动目录"
                    checked={draft.customCompleted}
                    onChange={(v) => updateDraft({ customCompleted: v })}
                  />
                  {draft.customCompleted && (
                    <Input
                      value={draft.customCompletedPathTemplate}
                      onChange={(e) => updateDraft({ customCompletedPathTemplate: e.target.value })}
                      placeholder="完成后移动到的目标路径模板"
                      className="font-mono"
                    />
                  )}
                </div>
              </section>

              <section className="space-y-3 rounded-2xl border border-[var(--prism-border)] bg-[var(--prism-surface-2)]/30 p-4">
                <h4 className="text-xs font-semibold">行为选项</h4>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <CompactSwitch
                    label="剧场版 / OVA"
                    checked={draft.ova}
                    onChange={(v) => updateDraft({ ova: v })}
                  />
                  <CompactSwitch
                    label="仅下载最新一集"
                    checked={draft.downloadNew}
                    onChange={(v) => updateDraft({ downloadNew: v })}
                  />
                  <CompactSwitch
                    label="启用遗漏检测"
                    checked={draft.omit}
                    onChange={(v) => updateDraft({ omit: v })}
                  />
                  <CompactSwitch
                    label="启用推送通知"
                    checked={draft.message}
                    onChange={(v) => updateDraft({ message: v })}
                  />
                  <CompactSwitch
                    label="摸鱼 / 断更提醒"
                    checked={draft.procrastinating}
                    onChange={(v) => updateDraft({ procrastinating: v })}
                  />
                  <CompactSwitch
                    label="启用自动上传"
                    checked={draft.upload}
                    onChange={(v) => updateDraft({ upload: v })}
                  />
                </div>
              </section>
            </>
          )}
        </div>
      )}

      {currentSection === 'standby' && (
        <StandbyRssEditor
          value={draft.standbyRssList}
          onChange={(standbyRssList) => updateDraft({ standbyRssList })}
          defaultOffset={draft.offset}
          aniTitle={draft.title || baseAni.title}
          mikanTitle={baseAni.mikanTitle}
          bgmUrl={draft.bgmUrl || baseAni.bgmUrl}
          primaryUrl={draft.url}
          primarySubgroup={draft.subgroup}
          onChangePrimary={() => {
            setPrimaryPickerSource('anibt')
            setPrimaryPickerOpen(true)
          }}
          onPromoteToPrimary={(index) => {
            const target = draft.standbyRssList[index]
            if (!target || !target.url.trim()) return
            const nextList = [...draft.standbyRssList]
            if (draft.url.trim()) {
              nextList[index] = {
                label: draft.subgroup.trim() || '原主字幕组',
                url: draft.url.trim(),
                offset: draft.offset,
              }
            } else {
              nextList.splice(index, 1)
            }
            const nextDraft: AniDraft = {
              ...draft,
              url: target.url.trim(),
              type: URL.canParse(target.url.trim()) ? detectRssType(new URL(target.url.trim())) : draft.type,
              subgroup: target.label.trim() || draft.subgroup,
              offset: target.offset ?? draft.offset,
              standbyRssList: nextList,
            }
            updateDraft(nextDraft)
            toast.success(`已将「${target.label || '该源'}」设为主 RSS，原主源已移入备用列表`)
          }}
          onImport={(standbyRssList, selected) => {
            const prefix = `{{${selected.subgroup}}}:`
            const filtered = draft.match.filter((it) => !it.startsWith(prefix))
            updateDraft({ standbyRssList, match: [...filtered, ...scopeRssMatchRules(selected.subgroup, selected.matchRules)] })
          }}
        />
      )}

      <RssSourcePickerDialog
        open={primaryPickerOpen}
        mode="primary"
        initialSource={primaryPickerSource}
        aniTitle={draft.title || baseAni.title}
        mikanTitle={baseAni.mikanTitle}
        bgmUrl={draft.bgmUrl || baseAni.bgmUrl}
        primaryUrl={draft.url}
        existingStandbyUrls={draft.standbyRssList.map((v) => v.url)}
        onClose={() => setPrimaryPickerOpen(false)}
        onSelect={handleReplacePrimaryRss}
      />

      {/* 指定 TMDB ID 弹窗 */}
      <Dialog open={tmdbIdDialogOpen} onOpenChange={(open) => !open && !tmdbMatching && setTmdbIdDialogOpen(false)}>
        <DialogContent className="max-w-md">
          <DialogHeader
            title="指定 TMDB 条目"
            description="支持输入数字 ID 或直接粘贴 themoviedb.org 链接"
            onClose={tmdbMatching ? undefined : () => setTmdbIdDialogOpen(false)}
          />
          <div className="space-y-3 p-5">
            <div className="flex items-center gap-2 text-xs">
              <Badge variant="primary">{draft.ova ? '电影 (Movie)' : '剧集 (TV)'}</Badge>
              {draft.tmdbId && (
                <span className="font-mono text-[var(--prism-muted)]">当前 #{draft.tmdbId}</span>
              )}
            </div>
            <Input
              value={tmdbIdInput}
              disabled={tmdbMatching}
              onChange={(e) => setTmdbIdInput(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleMatchTmdbById()}
              placeholder="例如 242143 或 https://www.themoviedb.org/tv/242143"
              className="font-mono"
            />
          </div>
          <DialogFooter>
            <Button variant="outline" size="sm" disabled={tmdbMatching} onClick={() => setTmdbIdDialogOpen(false)}>
              取消
            </Button>
            <Button
              variant="primary"
              size="sm"
              disabled={!parsedTmdbIdInput || tmdbMatching}
              onClick={handleMatchTmdbById}
            >
              {tmdbMatching ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <RefreshCw className="h-3.5 w-3.5" />
              )}
              匹配并应用
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* 选择 TMDB 剧集组弹窗 */}
      <Dialog open={tmdbGroupDialogOpen} onOpenChange={(open) => !open && closeTmdbGroups()}>
        <DialogContent className="flex max-h-[80vh] max-w-lg flex-col">
          <DialogHeader
            title="选择 TMDB 剧集组"
            description={`为当前 TMDB #${draft.tmdbId} 条目应用自定义剧集分组`}
            onClose={closeTmdbGroups}
          />
          <div className="flex-1 overflow-y-auto p-5">
            {tmdbGroupLoading ? (
              <div className="flex items-center justify-center gap-2 py-10 text-xs text-[var(--prism-muted)]">
                <Loader2 className="h-4 w-4 animate-spin text-indigo-400" />
                正在获取 TMDB 剧集组…
              </div>
            ) : tmdbGroups.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[var(--prism-border)] py-10 text-center text-xs text-[var(--prism-muted)]">
                当前 TMDB 条目未配置自定义剧集组
              </div>
            ) : (
              <div className="space-y-2">
                {tmdbGroups.map((g) => {
                  const selected = draft.tmdbGroupId === g.id
                  return (
                    <button
                      key={g.id}
                      type="button"
                      onClick={() => {
                        updateDraft({ tmdbGroupId: g.id })
                        closeTmdbGroups()
                        toast.success(`已选择剧集组「${g.name}」`)
                      }}
                      className={`flex w-full cursor-pointer items-center justify-between gap-3 rounded-xl border p-3 text-left transition ${
                        selected
                          ? 'border-indigo-500/60 bg-indigo-500/12'
                          : 'border-[var(--prism-border)] bg-[var(--prism-surface-2)]/50 hover:border-indigo-500/40'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="truncate text-xs font-semibold">{g.name}</div>
                        <div className="mt-1 flex items-center gap-2 text-[11px] text-[var(--prism-muted)]">
                          {g.typeName && <span>{g.typeName}</span>}
                          <span>{g.groupCount ?? 0} 组</span>
                          <span>{g.episodeCount ?? 0} 集</span>
                        </div>
                      </div>
                      <Badge variant={selected ? 'primary-solid' : 'muted'}>
                        <Check className="h-3 w-3" />
                        {selected ? '当前' : '选择'}
                      </Badge>
                    </button>
                  )
                })}
              </div>
            )}
          </div>
          <DialogFooter className="justify-between">
            {draft.tmdbGroupId ? (
              <Button
                variant="danger"
                size="sm"
                onClick={() => {
                  updateDraft({ tmdbGroupId: '' })
                  closeTmdbGroups()
                  toast.info('已清除 TMDB 剧集组')
                }}
              >
                清除剧集组
              </Button>
            ) : (
              <span className="text-[11px] text-[var(--prism-muted)]">点击卡片应用剧集组</span>
            )}
            <Button variant="outline" size="sm" onClick={closeTmdbGroups}>
              关闭
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
