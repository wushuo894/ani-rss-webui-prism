import { useEffect, useRef, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import {
  ChevronDown,
  Copy,
  ExternalLink,
  Eye,
  FastForward,
  Film,
  Image as ImageIcon,
  Loader2,
  Pause,
  Play,
  Power,
  RefreshCw,
  Rss,
  Save,
  SlidersHorizontal,
  Sparkles,
  Star,
  Trash2,
  X,
  Zap,
} from 'lucide-react'
import { toast } from 'sonner'
import type { AniItem, PlayItem } from '@/types/ani'
import { api, resolveCoverUrl, toApiFile, type AniMovePaths } from '@/lib/api'
import {
  AniFormEditor,
  buildAniDraft,
  getAniDraftChanges,
  getAniDraftError,
  type AniDraft,
} from '@/components/AniFormEditor'
import { PreviewAniDialog } from '@/components/PreviewAniDialog'
import { CoverPickerDialog } from '@/components/CoverPickerDialog'
import { BgmRateDialog } from '@/components/BgmRateDialog'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, SheetContent } from '@/components/ui/dialog'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { HintTooltip } from '@/components/ui/tooltip'

interface AniDetailDrawerProps {
  ani: AniItem | null
  onClose: () => void
  onUpdated: () => void
}

const WEEK_LABELS: Record<number, string> = {
  1: '周日',
  2: '周一',
  3: '周二',
  4: '周三',
  5: '周四',
  6: '周五',
  7: '周六',
}

export function AniDetailDrawer({ ani, onClose, onUpdated }: AniDetailDrawerProps) {
  const queryClient = useQueryClient()
  const [tab, setTab] = useState<'episodes' | 'edit' | 'standby'>('episodes')
  const [activePlay, setActivePlay] = useState<(PlayItem & { src: string }) | null>(null)
  const [busy, setBusy] = useState<string>('')
  const [deleteConfirm, setDeleteConfirm] = useState(false)
  const [deleteFiles, setDeleteFiles] = useState(false)
  const [pendingMove, setPendingMove] = useState<{
    changes: ReturnType<typeof getAniDraftChanges>
    paths: AniMovePaths
  } | null>(null)
  const [coverVersion, setCoverVersion] = useState(0)
  const [previewOpen, setPreviewOpen] = useState(false)
  const [coverOpen, setCoverOpen] = useState(false)
  const [rateOpen, setRateOpen] = useState(false)
  const [draft, setDraft] = useState<AniDraft | null>(null)
  const editingBase = useRef<AniItem | null>(null)
  const videoRef = useRef<HTMLVideoElement | null>(null)
  const titleRef = useRef<HTMLHeadingElement>(null)

  useEffect(() => {
    if (!ani) {
      setActivePlay(null)
      setDeleteConfirm(false)
      setDraft(null)
      setPendingMove(null)
      editingBase.current = null
      return
    }
    // 后台列表刷新时保留同一订阅的编辑基线和草稿。
    if (editingBase.current?.id === ani.id) return
    editingBase.current = ani
    setTab('episodes')
    setActivePlay(null)
    setDeleteConfirm(false)
    setDeleteFiles(false)
    setPendingMove(null)
    setDraft(buildAniDraft(ani))
  }, [ani])

  const { data: episodes = [], isLoading: episodesLoading } = useQuery({
    queryKey: ['playList', ani?.id],
    queryFn: async () => {
      if (!ani) return []
      const res = await api.playList(ani)
      return Array.isArray(res.data) ? res.data : []
    },
    enabled: Boolean(ani),
  })

  if (!ani) return null

  const coverUrl = `${resolveCoverUrl(ani)}${coverVersion ? `&v=${coverVersion}` : ''}`
  const total = ani.totalEpisodeNumber || 0
  const current = ani.currentEpisodeNumber || 0
  const progress = total > 0 ? Math.min(100, Math.round((current / total) * 100)) : 0
  const base = editingBase.current
  const draftChanges = draft && base?.id === ani.id ? getAniDraftChanges(base, draft) : null
  const hasDraftChanges = Boolean(draftChanges && Object.keys(draftChanges).length > 1)

  const handleToggleEnable = async () => {
    setBusy('toggle')
    try {
      await api.batchEnable(!ani.enable, [ani.id])
      toast.success(ani.enable ? '已暂停订阅' : '已启用订阅')
      onUpdated()
    } finally {
      setBusy('')
    }
  }

  const handleRefresh = async () => {
    setBusy('refresh')
    try {
      await api.refreshAni(ani)
      toast.success('已触发 RSS 刷新')
      queryClient.invalidateQueries({ queryKey: ['playList', ani.id] })
      onUpdated()
    } finally {
      setBusy('')
    }
  }

  /** 只有显式选择强制刮削时才覆盖本地元数据。 */
  const handleScrape = async (force: boolean) => {
    setBusy('scrape')
    try {
      await api.scrape(force, ani)
      toast.success('已触发媒体元数据刮削')
    } finally {
      setBusy('')
    }
  }

  /** 成功后更新编辑基线，保留请求期间继续编辑的字段。 */
  const saveChanges = async (changes: ReturnType<typeof getAniDraftChanges>, move?: AniMovePaths) => {
    const previous = editingBase.current
    await api.setAni(changes, move)
    if (previous?.id === changes.id && editingBase.current === previous) {
      editingBase.current = { ...previous, ...changes }
    }
    queryClient.invalidateQueries({ queryKey: ['playList', changes.id] })
    toast.success(move ? '订阅已保存，已提交文件移动' : '订阅配置已保存')
    onUpdated()
  }

  /** 下载位置变更时先展示路径，再由用户决定是否迁移文件。 */
  const handleSave = async () => {
    if (busy === 'save' || !draft || !base || !draftChanges || !hasDraftChanges) return
    const error = getAniDraftError(draft, base)
    if (error) {
      toast.warning(error)
      return
    }
    setBusy('save')
    try {
      const paths = await api.getAniMovePaths(draftChanges)
      if (editingBase.current !== base) return
      if (paths.from !== paths.to) {
        setPendingMove({ changes: draftChanges, paths })
        return
      }
      await saveChanges(draftChanges)
    } finally {
      setBusy('')
    }
  }

  /** 保存确认弹窗展示的草稿，并将已确认的路径交给请求层复核。 */
  const confirmMove = async (move: boolean) => {
    if (busy === 'save' || pendingMove?.changes.id !== ani.id) return
    setBusy('save')
    try {
      await saveChanges(pendingMove.changes, move ? pendingMove.paths : undefined)
    } finally {
      setPendingMove(null)
      setBusy('')
    }
  }

  const handleDelete = async () => {
    setBusy('delete')
    try {
      await api.deleteAni(deleteFiles, [ani.id])
      toast.success('订阅已删除')
      onUpdated()
      onClose()
    } finally {
      setBusy('')
    }
  }

  const openEpisode = (ep: PlayItem) => {
    setActivePlay({ ...ep, src: toApiFile(ep.filename) })
  }

  const copyStreamUrl = async (src: string) => {
    try {
      await navigator.clipboard.writeText(src)
      toast.success('已复制直链地址')
    } catch {
      toast.error('复制失败，请手动复制')
    }
  }

  const skipOp = () => {
    if (videoRef.current) {
      videoRef.current.currentTime += 85
      toast.info('已快进 85 秒')
    }
  }

  const externalPlayers = activePlay
    ? [
        { name: 'PotPlayer', href: `potplayer://${activePlay.src}` },
        { name: 'IINA', href: `iina://weblink?url=${encodeURIComponent(activePlay.src)}` },
        { name: 'VLC', href: `vlc://${activePlay.src}` },
        { name: 'MPV', href: `mpvplay://${activePlay.src}` },
        { name: 'Infuse', href: `infuse://x-callback-url/play?url=${encodeURIComponent(activePlay.src)}` },
        { name: '弹弹Play', href: `ddplay:${encodeURIComponent(activePlay.src)}|filePath=${activePlay.name}` },
      ]
    : []

  return (
    <Dialog open={Boolean(ani)} onOpenChange={(open) => !open && onClose()}>
      <SheetContent
        onOpenAutoFocus={(event) => {
          // 打开详情时聚焦标题，避免焦点落到更换封面按钮并触发提示。
          const title = titleRef.current
          if (!title) return
          event.preventDefault()
          title.focus({ preventScroll: true })
        }}
      >
        <DialogDescription className="sr-only">番剧详情、剧集播放与订阅配置</DialogDescription>

        {/* 封面环境光头部 */}
        <div className="relative shrink-0 overflow-hidden border-b border-[var(--prism-border)] p-5">
          <img
            src={coverUrl}
            alt=""
            aria-hidden
            className="pointer-events-none absolute inset-0 h-full w-full scale-125 object-cover opacity-25 blur-3xl saturate-150"
          />
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-transparent via-[var(--prism-surface)]/70 to-[var(--prism-surface)]" />

          <div className="relative flex items-start gap-4">
            <div className="group relative shrink-0">
              <img
                src={coverUrl}
                alt={ani.title}
                className="h-32 w-24 rounded-xl border border-white/10 object-cover shadow-xl"
              />
              <HintTooltip content="更换封面（链接拉取 / 本地上传）">
                <button
                  type="button"
                  onClick={() => setCoverOpen(true)}
                  aria-label="更换封面"
                  className="absolute right-1.5 bottom-1.5 flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg bg-black/65 text-white opacity-0 backdrop-blur-md transition group-hover:opacity-100 hover:bg-indigo-500 focus-visible:opacity-100"
                >
                  <ImageIcon className="h-3.5 w-3.5" />
                </button>
              </HintTooltip>
            </div>

            <div className="min-w-0 flex-1 pt-0.5">
              <div className="flex items-start justify-between gap-2">
                <DialogTitle
                  ref={titleRef}
                  tabIndex={-1}
                  className="line-clamp-2 text-lg font-semibold leading-snug outline-none"
                >
                  {ani.title}
                </DialogTitle>
                <button
                  type="button"
                  onClick={onClose}
                  className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-[var(--prism-border)] bg-[var(--prism-surface)]/80 text-[var(--prism-muted)] transition hover:text-[var(--prism-text)]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-[var(--prism-muted)]">
                <span className="rounded-md bg-[var(--prism-surface-2)]/90 px-2 py-0.5 font-medium text-[var(--prism-text)]">
                  第 {ani.season} 季
                </span>
                {WEEK_LABELS[ani.week] && (
                  <span className="rounded-md bg-[var(--prism-surface-2)]/90 px-2 py-0.5">
                    {WEEK_LABELS[ani.week]}更新
                  </span>
                )}
                {ani.subgroup && (
                  <span className="rounded-md bg-[var(--prism-surface-2)]/90 px-2 py-0.5">
                    {ani.subgroup}
                  </span>
                )}
                {ani.score ? (
                  <span className="inline-flex items-center gap-0.5 rounded-md bg-amber-500/15 px-2 py-0.5 font-mono font-medium text-amber-400">
                    <Star className="h-3 w-3 fill-current" />
                    {Number(ani.score).toFixed(1)}
                  </span>
                ) : null}
              </div>

              {/* 集数进度条 */}
              <div className="mt-3">
                <div className="mb-1 flex items-center justify-between text-[11px] text-[var(--prism-muted)]">
                  <span>追番进度</span>
                  <span className="font-mono tabular-nums text-[var(--prism-text)]">
                    {current} / {total || '?'} 集
                  </span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--prism-surface-2)]">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-indigo-500 to-cyan-400 transition-all"
                    style={{ width: `${progress}%` }}
                  />
                </div>
              </div>
            </div>
          </div>

          {/* 快捷操作按钮组 */}
          <div className="relative mt-4 flex flex-wrap items-center gap-2">
            <Button
              variant={ani.enable ? 'success' : 'secondary'}
              size="sm"
              disabled={busy === 'toggle'}
              onClick={handleToggleEnable}
            >
              {ani.enable ? <Pause className="h-3.5 w-3.5" /> : <Power className="h-3.5 w-3.5" />}
              {ani.enable ? '暂停订阅' : '启用订阅'}
            </Button>

            <Button
              variant="secondary"
              size="sm"
              disabled={busy === 'refresh'}
              onClick={handleRefresh}
            >
              <RefreshCw className={`h-3.5 w-3.5 ${busy === 'refresh' ? 'animate-spin' : ''}`} />
              立即刷新
            </Button>

            {/* 刮削元数据 / 强制刮削融合按钮 */}
            <div className="inline-flex items-center">
              <Button
                variant="secondary"
                size="sm"
                disabled={busy === 'scrape'}
                onClick={() => handleScrape(false)}
                className="rounded-r-none border-r-0 pr-2.5"
              >
                {busy === 'scrape' ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Sparkles className="h-3.5 w-3.5" />
                )}
                刮削元数据
              </Button>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={busy === 'scrape'}
                    aria-label="更多刮削选项"
                    className="rounded-l-none border-l border-[var(--prism-border)] px-2"
                  >
                    <ChevronDown className="h-3.5 w-3.5 text-[var(--prism-muted)]" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="start">
                  <DropdownMenuItem onSelect={() => handleScrape(false)}>
                    <Sparkles className="h-3.5 w-3.5 text-indigo-400" />
                    <div>
                      <div className="font-medium">刮削元数据</div>
                      <div className="text-[10px] text-[var(--prism-muted)]">仅补全缺失的 NFO 与海报</div>
                    </div>
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onSelect={() => handleScrape(true)}
                    className="text-amber-400 data-[highlighted]:bg-amber-500/15 data-[highlighted]:text-amber-300"
                  >
                    <Zap className="h-3.5 w-3.5 shrink-0" />
                    <div>
                      <div className="font-medium">强制刮削</div>
                      <div className="text-[10px] text-amber-400/75">重新拉取并覆盖已有元数据</div>
                    </div>
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>

            {ani.bgmUrl && (
              <>
                <Button variant="warning-soft" size="sm" onClick={() => setRateOpen(true)}>
                  <Star className="h-3.5 w-3.5" />
                  评分
                </Button>
                <a
                  href={ani.bgmUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex h-8 items-center gap-1.5 rounded-xl border border-[var(--prism-border)] bg-[var(--prism-surface-2)] px-3 text-xs font-medium transition hover:border-indigo-500/40"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  Bangumi
                </a>
              </>
            )}

            <Button
              variant="danger"
              size="sm"
              className="ml-auto"
              onClick={() => setDeleteConfirm((v) => !v)}
            >
              <Trash2 className="h-3.5 w-3.5" />
              删除
            </Button>
          </div>

          {deleteConfirm && (
            <div className="relative mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2.5 text-xs">
              <label className="flex cursor-pointer items-center gap-2 text-rose-300">
                <Checkbox
                  checked={deleteFiles}
                  onCheckedChange={(val) => setDeleteFiles(val === true)}
                />
                同时删除本地已下载文件
              </label>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setDeleteConfirm(false)}
                  className="cursor-pointer rounded-lg px-2.5 py-1 text-[var(--prism-muted)] hover:text-[var(--prism-text)]"
                >
                  取消
                </button>
                <button
                  type="button"
                  disabled={busy === 'delete'}
                  onClick={handleDelete}
                  className="cursor-pointer rounded-lg bg-rose-500 px-3 py-1 font-medium text-white hover:bg-rose-400"
                >
                  {busy === 'delete' ? '删除中…' : '确认删除'}
                </button>
              </div>
            </div>
          )}
        </div>

        {/* 抽屉内 Radix Tabs 栏 */}
        <div className="shrink-0 border-b border-[var(--prism-border)] px-5 py-2">
          <Tabs value={tab} onValueChange={(v) => setTab(v as 'episodes' | 'edit' | 'standby')}>
            <TabsList>
              <TabsTrigger value="episodes">
                <Film className="h-3.5 w-3.5" />
                剧集播放 ({episodes.length})
              </TabsTrigger>
              <TabsTrigger value="edit">
                <SlidersHorizontal className="h-3.5 w-3.5" />
                订阅配置
              </TabsTrigger>
              <TabsTrigger value="standby">
                <Rss className="h-3.5 w-3.5" />
                备用 RSS
                {draft && draft.standbyRssList.length > 0 && (
                  <Badge variant="primary" className="rounded-full font-mono">
                    {draft.standbyRssList.length}
                  </Badge>
                )}
              </TabsTrigger>
            </TabsList>
          </Tabs>
        </div>

        {/* 内容滚动区 */}
        <div className="flex-1 overflow-y-auto p-5">
          {tab === 'episodes' && (
            <div className="space-y-4">
              {activePlay && (
                <div className="overflow-hidden rounded-2xl border border-[var(--prism-border)] bg-black">
                  <video
                    ref={videoRef}
                    key={activePlay.src}
                    src={activePlay.src}
                    controls
                    playsInline
                    className="aspect-video w-full bg-black"
                  />
                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 bg-[var(--prism-surface-2)] px-3 py-2.5">
                    <div className="min-w-0 flex-1 truncate text-xs font-medium">{activePlay.title}</div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={skipOp}
                        className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-indigo-500/15 px-2.5 py-1 text-xs font-medium text-indigo-400 hover:bg-indigo-500/25"
                      >
                        <FastForward className="h-3 w-3" />
                        +85s
                      </button>
                      <button
                        type="button"
                        onClick={() => copyStreamUrl(activePlay.src)}
                        className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[var(--prism-border)] px-2.5 py-1 text-xs text-[var(--prism-muted)] hover:text-[var(--prism-text)]"
                      >
                        <Copy className="h-3 w-3" />
                        复制直链
                      </button>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-1.5 border-t border-[var(--prism-border)] bg-[var(--prism-surface)] px-3 py-2">
                    {externalPlayers.map((p) => (
                      <a
                        key={p.name}
                        href={p.href}
                        className="rounded-lg border border-[var(--prism-border)] bg-[var(--prism-surface-2)] px-2.5 py-1 text-[11px] font-medium text-[var(--prism-muted)] transition hover:border-indigo-500/40 hover:text-[var(--prism-text)]"
                      >
                        {p.name}
                      </a>
                    ))}
                  </div>
                </div>
              )}

              {episodesLoading ? (
                <div className="space-y-2">
                  {[1, 2, 3, 4].map((i) => (
                    <div
                      key={i}
                      className="h-14 animate-pulse rounded-xl border border-[var(--prism-border)] bg-[var(--prism-surface-2)]"
                    />
                  ))}
                </div>
              ) : episodes.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-[var(--prism-border)] py-14 text-center">
                  <Film className="mx-auto mb-2 h-8 w-8 text-[var(--prism-muted)]/60" />
                  <div className="text-sm font-medium">暂无可播放的本地剧集</div>
                  <div className="mt-1 text-xs text-[var(--prism-muted)]">
                    等待下载完成后即可在此直接在线播放或调用外部播放器
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {episodes.map((ep) => {
                    const isPlaying = activePlay?.filename === ep.filename
                    return (
                      <button
                        key={ep.filename}
                        type="button"
                        onClick={() => openEpisode(ep)}
                        className={`group flex cursor-pointer items-center justify-between gap-3 rounded-xl border p-3 text-left transition ${
                          isPlaying
                            ? 'border-indigo-500/60 bg-indigo-500/12'
                            : 'border-[var(--prism-border)] bg-[var(--prism-surface-2)]/50 hover:border-indigo-500/40'
                        }`}
                      >
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-xs font-semibold">{ep.title || ep.name}</div>
                          <div className="mt-1 font-mono text-[11px] tabular-nums text-[var(--prism-muted)]">
                            {ep.formatSize}
                          </div>
                        </div>
                        <span
                          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition ${
                            isPlaying
                              ? 'bg-indigo-500 text-white'
                              : 'bg-indigo-500/15 text-indigo-400 group-hover:bg-indigo-500 group-hover:text-white'
                          }`}
                        >
                          <Play className="h-3.5 w-3.5 fill-current" />
                        </span>
                      </button>
                    )
                  })}
                </div>
              )}
            </div>
          )}

          {(tab === 'edit' || tab === 'standby') && draft && (
            <AniFormEditor
              key={ani.id}
              baseAni={ani}
              draft={draft}
              onChange={(update) => setDraft((current) => current ? update(current) : current)}
              activeSection={tab === 'standby' ? 'standby' : 'config'}
            />
          )}
        </div>

        {/* 编辑页与备用 RSS 页底部吸顶保存栏 */}
        {(tab === 'edit' || tab === 'standby') && draft && (
          <DialogFooter>
            <div className="flex items-center gap-2">
              <Button variant="soft" size="md" onClick={() => setPreviewOpen(true)}>
                <Eye className="h-3.5 w-3.5" />
                预览
              </Button>
              <Button variant="primary" size="md" disabled={busy === 'save' || !hasDraftChanges} onClick={handleSave}>
                {busy === 'save' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
                {busy === 'save' ? '保存中…' : '保存修改'}
              </Button>
            </div>
          </DialogFooter>
        )}

        <PreviewAniDialog
          open={previewOpen}
          ani={draftChanges ? { ...ani, ...draftChanges } : ani}
          allowCacheDeletion={!hasDraftChanges}
          onClose={() => setPreviewOpen(false)}
        />
        <Dialog open={Boolean(pendingMove)} onOpenChange={(open) => { if (!open && busy !== 'save') setPendingMove(null) }}>
          <DialogContent>
            <DialogHeader title="下载位置已变化" description="移动会迁移原目录中的文件，目标目录的同名文件可能被覆盖。" />
            <dl className="space-y-2 px-5 py-4 text-xs">
              <dt className="text-[var(--prism-muted)]">原目录</dt>
              <dd className="break-all font-mono">{pendingMove?.paths.from}</dd>
              <dt className="text-[var(--prism-muted)]">目标目录</dt>
              <dd className="break-all font-mono">{pendingMove?.paths.to}</dd>
            </dl>
            <DialogFooter>
              <Button variant="outline" disabled={busy === 'save'} onClick={() => setPendingMove(null)}>返回编辑</Button>
              <Button variant="secondary" disabled={busy === 'save'} onClick={() => confirmMove(false)}>仅保存</Button>
              <Button variant="danger" disabled={busy === 'save'} onClick={() => confirmMove(true)}>保存并移动文件</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
        <CoverPickerDialog
          open={coverOpen}
          ani={ani}
          onClose={() => setCoverOpen(false)}
          onSaved={() => {
            setCoverVersion((v) => v + 1)
            onUpdated()
          }}
        />
        <BgmRateDialog
          open={rateOpen}
          ani={ani}
          onClose={() => setRateOpen(false)}
          onRated={onUpdated}
        />
      </SheetContent>
    </Dialog>
  )
}
