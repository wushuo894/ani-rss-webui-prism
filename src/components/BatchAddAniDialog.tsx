import { useEffect, useRef, useState } from 'react'
import {
  AlertCircle,
  Check,
  CheckCheck,
  Eye,
  Loader2,
  Plus,
  RefreshCw,
  Star,
  X,
} from 'lucide-react'
import { toast } from 'sonner'
import type { AniItem, RssSubscriptionType, StandbyRssItem } from '@/types/ani'
import { getSubscribedRssUrls, scopeRssMatchRules } from '@/lib/rss'
import { api, resolveCoverUrl } from '@/lib/api'
import {
  AniFormEditor,
  applyAniDraft,
  buildAniDraft,
  getAniDraftError,
  type AniDraft,
} from '@/components/AniFormEditor'
import { PreviewAniDialog } from '@/components/PreviewAniDialog'
import { Alert } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogFooter, DialogHeader } from '@/components/ui/dialog'

export interface BatchQueueGroup {
  animeKey: string
  title: string
  type: RssSubscriptionType
  primary: {
    rss: string
    bgmUrl: string
    subgroup: string
    match: string[]
  }
  standby: StandbyRssItem[]
  standbyMatch: string[]
}

interface BatchEntry {
  id: string
  group: BatchQueueGroup
  status: 'loading' | 'ready' | 'added' | 'error'
  error?: string
  baseAni?: AniItem
  draft?: AniDraft
  duplicateWarning?: boolean
}

interface BatchAddAniDialogProps {
  open: boolean
  groups: BatchQueueGroup[]
  onClose: () => void
  onItemAdded: (rssList: string[]) => void
}

export function BatchAddAniDialog({
  open,
  groups,
  onClose,
  onItemAdded,
}: BatchAddAniDialogProps) {
  const [entries, setEntries] = useState<BatchEntry[]>([])
  const [activeId, setActiveId] = useState('')
  const [submittingId, setSubmittingId] = useState('')
  const [submittingAll, setSubmittingAll] = useState(false)
  const [previewOpen, setPreviewOpen] = useState(false)
  const runTokenRef = useRef(0)
  const submitting = useRef(false)
  const submissionActive = submittingAll || Boolean(submittingId)

  /** 保留解析得到的偏移，并把每个字幕组选择的条件写入待保存订阅。 */
  const parseEntry = async (group: BatchQueueGroup): Promise<Partial<BatchEntry>> => {
    try {
      const res = await api.rssToAni({
        url: group.primary.rss,
        bgmUrl: group.primary.bgmUrl,
        subgroup: group.primary.subgroup,
        type: group.type,
        standbyRssList: group.standby,
      })
      if (!res.data) {
        return { status: 'error', error: '解析结果为空' }
      }
      const mergedAni: AniItem = {
        ...res.data,
        match: [
          ...(res.data.match || []),
          ...scopeRssMatchRules(res.data.subgroup || group.primary.subgroup, group.primary.match),
          ...group.standbyMatch,
        ],
        standbyRssList:
          res.data.standbyRssList && res.data.standbyRssList.length > 0
            ? res.data.standbyRssList
            : group.standby,
      }
      return {
        status: 'ready',
        error: '',
        baseAni: mergedAni,
        draft: buildAniDraft(mergedAni),
        duplicateWarning: false,
      }
    } catch (e) {
      return {
        status: 'error',
        error: e instanceof Error ? e.message : 'RSS 解析失败',
      }
    }
  }

  useEffect(() => {
    if (!open || groups.length === 0) {
      runTokenRef.current++
      setEntries([])
      setActiveId('')
      setPreviewOpen(false)
      return
    }

    const token = ++runTokenRef.current
    const initial: BatchEntry[] = groups.map((g, idx) => ({
      id: `${g.animeKey}-${idx}`,
      group: g,
      status: 'loading',
    }))
    setEntries(initial)
    setActiveId(initial[0]?.id || '')

    // 串行解析队列中的每部番剧，避免同时并发打爆数据源
    void (async () => {
      for (const item of initial) {
        if (runTokenRef.current !== token) return
        const patch = await parseEntry(item.group)
        if (runTokenRef.current !== token) return
        setEntries((prev) =>
          prev.map((e) => (e.id === item.id ? { ...e, ...patch } : e)),
        )
      }
    })()
    return () => { runTokenRef.current++ }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, groups])

  const activeEntry = entries.find((e) => e.id === activeId) || entries[0] || null
  const readyCount = entries.filter((e) => e.status === 'ready').length
  const addedCount = entries.filter((e) => e.status === 'added').length
  const loadingCount = entries.filter((e) => e.status === 'loading').length

  const updateEntry = (id: string, patch: Partial<BatchEntry>) => {
    setEntries((prev) => prev.map((e) => (e.id === id ? { ...e, ...patch } : e)))
  }

  const handleRetry = async (entry: BatchEntry) => {
    if (submitting.current) return
    const token = runTokenRef.current
    updateEntry(entry.id, { status: 'loading', error: '' })
    const patch = await parseEntry(entry.group)
    if (runTokenRef.current === token) updateEntry(entry.id, patch)
  }

  /** 提交期间冻结待处理项目，避免删除行后旧队列仍然提交。 */
  const handleRemoveTab = (id: string) => {
    if (submitting.current) return
    const next = entries.filter((entry) => entry.id !== id)
    setEntries(next)
    if (activeId === id) setActiveId(next[0]?.id || '')
    if (!next.length) onClose()
  }

  /** 以实际提交的主、备用 RSS 更新发现页和队列。 */
  const submitEntry = async (entry: BatchEntry, override: boolean) => {
    if (!entry.baseAni || !entry.draft) return false
    const error = getAniDraftError(entry.draft)
    if (error) {
      toast.warning(`${entry.draft.title}：${error}`)
      return false
    }
    setSubmittingId(entry.id)
    try {
      const payload = applyAniDraft(entry.baseAni, entry.draft)
      await api.addAni(payload, override)
      updateEntry(entry.id, { status: 'added', duplicateWarning: false })
      onItemAdded(getSubscribedRssUrls(payload))
      toast.success(`已添加订阅「${entry.draft.title || entry.baseAni.title}」`)
      return true
    } catch (e) {
      const msg = e instanceof Error ? e.message : '添加失败'
      if (!override && /已存在|重复|exists/i.test(msg)) {
        updateEntry(entry.id, { duplicateWarning: true })
        toast.warning(`${entry.draft.title || entry.group.title}：${msg}`)
      } else {
        toast.error(`${entry.draft.title || entry.group.title}：${msg}`)
      }
      return false
    } finally {
      setSubmittingId('')
    }
  }

  /** 单条、覆盖和批量共用提交锁，等待当前操作完成。 */
  const submitSingle = async (entry: BatchEntry, override = false) => {
    if (submitting.current) return
    submitting.current = true
    try {
      if (await submitEntry(entry, override)) {
        const next = entries.find((item) => item.id !== entry.id && item.status === 'ready')
        if (next) setActiveId(next.id)
      }
    } finally {
      submitting.current = false
    }
  }

  const submitAllReady = async () => {
    const targets = entries.filter((e) => e.status === 'ready' && e.baseAni && e.draft)
    if (submitting.current || targets.length === 0) return
    submitting.current = true
    setSubmittingAll(true)
    const token = runTokenRef.current
    try {
      for (const entry of targets) {
        // 离开发现页时只允许已经发出的请求完成。
        if (runTokenRef.current !== token) break
        await submitEntry(entry, false)
      }
    } finally {
      submitting.current = false
      setSubmittingAll(false)
    }
  }

  const handleClose = () => {
    if (!submitting.current) onClose()
  }

  return (
    <Dialog open={open} onOpenChange={(next) => !next && handleClose()}>
      <DialogContent className="flex max-h-[90vh] max-w-3xl flex-col">
        <DialogHeader
          title={`批量预览与确认订阅（${addedCount}/${entries.length}）`}
          description="逐一检查每部番剧的匹配剧集、规则与备用 RSS，可单独添加或一键全部确认"
          onClose={submissionActive ? undefined : handleClose}
        />

        {/* 番剧标签栏 */}
        <div className="flex shrink-0 items-center gap-1.5 overflow-x-auto border-b border-[var(--prism-border)] bg-[var(--prism-surface-2)]/35 px-4 py-2">
          {entries.map((entry) => {
            const isActive = activeEntry?.id === entry.id
            return (
              <div
                key={entry.id}
                onClick={() => setActiveId(entry.id)}
                className={`group flex shrink-0 cursor-pointer items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs transition ${
                  isActive
                    ? 'border-indigo-500/60 bg-indigo-500/15 text-[var(--prism-text)]'
                    : 'border-[var(--prism-border)] bg-[var(--prism-surface)] text-[var(--prism-muted)] hover:border-indigo-500/35 hover:text-[var(--prism-text)]'
                }`}
              >
                {entry.status === 'loading' && (
                  <Loader2 className="h-3 w-3 shrink-0 animate-spin text-indigo-400" />
                )}
                {entry.status === 'ready' && (
                  <span className="h-2 w-2 shrink-0 rounded-full bg-indigo-400" />
                )}
                {entry.status === 'added' && (
                  <Check className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                )}
                {entry.status === 'error' && (
                  <AlertCircle className="h-3.5 w-3.5 shrink-0 text-rose-400" />
                )}
                <span className="max-w-36 truncate font-medium">
                  {entry.draft?.title || entry.group.title}
                </span>
                {entry.group.standby.length > 0 && (
                  <span className="rounded bg-indigo-500/15 px-1 font-mono text-[10px] text-indigo-400">
                    +{entry.group.standby.length}
                  </span>
                )}
                <button
                  type="button"
                  disabled={submissionActive}
                  onClick={(e) => {
                    e.stopPropagation()
                    handleRemoveTab(entry.id)
                  }}
                  aria-label="移出批量列表"
                  className="ml-0.5 flex h-4 w-4 cursor-pointer items-center justify-center rounded text-[var(--prism-muted)] opacity-60 transition hover:bg-black/15 hover:text-[var(--prism-text)] hover:opacity-100"
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
            )
          })}
        </div>

        {/* 内容区 */}
        <div className="flex-1 overflow-y-auto p-5">
          {!activeEntry ? null : activeEntry.status === 'loading' ? (
            <div className="flex flex-col items-center justify-center gap-2.5 py-16 text-xs text-[var(--prism-muted)]">
              <Loader2 className="h-6 w-6 animate-spin text-indigo-400" />
              <span>正在解析「{activeEntry.group.title}」的 RSS 与元数据…</span>
            </div>
          ) : activeEntry.status === 'error' ? (
            <div className="space-y-3 rounded-2xl border border-rose-500/30 bg-rose-500/10 p-6 text-center">
              <AlertCircle className="mx-auto h-7 w-7 text-rose-400" />
              <div className="text-sm font-medium text-rose-300">
                {activeEntry.group.title} 解析失败
              </div>
              <div className="text-xs text-rose-300/85">{activeEntry.error}</div>
              <Button variant="primary" size="sm" onClick={() => handleRetry(activeEntry)}>
                <RefreshCw className="h-3.5 w-3.5" />
                重新解析
              </Button>
            </div>
          ) : activeEntry.baseAni && activeEntry.draft ? (
            <div className="space-y-4">
              {activeEntry.status === 'added' && (
                <Alert variant="success" className="items-center">
                  <Check className="h-4 w-4 shrink-0" />
                  <span>该番剧已成功添加到订阅列表</span>
                </Alert>
              )}

              {/* 封面摘要头卡 */}
              <div className="flex items-center gap-3.5 rounded-2xl border border-[var(--prism-border)] bg-[var(--prism-surface-2)]/50 p-3">
                <img
                  src={resolveCoverUrl(activeEntry.baseAni)}
                  alt={activeEntry.draft.title || activeEntry.baseAni.title}
                  className="h-20 w-14 shrink-0 rounded-lg object-cover shadow"
                />
                <div className="min-w-0 flex-1">
                  <div className="line-clamp-2 text-sm font-semibold leading-snug">
                    {activeEntry.draft.title || activeEntry.baseAni.title}
                  </div>
                  <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                    <Badge variant="default">第 {activeEntry.draft.season} 季</Badge>
                    {activeEntry.draft.subgroup && (
                      <Badge variant="muted">{activeEntry.draft.subgroup}</Badge>
                    )}
                    {activeEntry.draft.standbyRssList.length > 0 && (
                      <Badge variant="primary">
                        含 {activeEntry.draft.standbyRssList.length} 个备用 RSS
                      </Badge>
                    )}
                    {activeEntry.baseAni.score ? (
                      <Badge variant="warning" className="font-mono">
                        <Star className="h-3 w-3 fill-current" />
                        {Number(activeEntry.baseAni.score).toFixed(1)}
                      </Badge>
                    ) : null}
                  </div>
                </div>
                <Button variant="soft" size="sm" onClick={() => setPreviewOpen(true)}>
                  <Eye className="h-3.5 w-3.5" />
                  剧集预览
                </Button>
              </div>

              {/* 复用同一套订阅表单 */}
              <div inert={submissionActive || activeEntry.status === 'added'} className={activeEntry.status === 'added' ? 'opacity-60' : ''}>
                <AniFormEditor
                  key={activeEntry.id}
                  baseAni={activeEntry.baseAni}
                  draft={activeEntry.draft}
                  onChange={(update) => {
                    if (submitting.current) return
                    setEntries((prev) => prev.map((entry) => entry.id === activeEntry.id && entry.draft
                      ? { ...entry, draft: update(entry.draft) }
                      : entry))
                  }}
                  defaultCollapseAdvanced
                />
              </div>

              {activeEntry.duplicateWarning && (
                <Alert variant="warning" className="items-center justify-between">
                  <span>检测到同名订阅已存在，是否覆盖原订阅配置？</span>
                  <Button
                    variant="warning"
                    size="xs"
                    disabled={submissionActive}
                    onClick={() => submitSingle(activeEntry, true)}
                  >
                    确认覆盖
                  </Button>
                </Alert>
              )}
            </div>
          ) : null}
        </div>

        {/* 底部操作栏 */}
        <DialogFooter className="justify-between">
          <div className="text-xs text-[var(--prism-muted)]">
            {loadingCount > 0 ? (
              <span className="inline-flex items-center gap-1.5">
                <Loader2 className="h-3.5 w-3.5 animate-spin text-indigo-400" />
                还有 {loadingCount} 部番剧正在解析…
              </span>
            ) : (
              <span>
                待确认 <strong className="font-mono text-[var(--prism-text)]">{readyCount}</strong> 部 ·
                已添加 <strong className="font-mono text-emerald-400">{addedCount}</strong> 部
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            {activeEntry?.baseAni && activeEntry.draft && (
              <Button variant="soft" size="md" onClick={() => setPreviewOpen(true)}>
                <Eye className="h-3.5 w-3.5" />
                预览
              </Button>
            )}
            <Button variant="outline" size="md" disabled={submissionActive} onClick={handleClose}>
              {readyCount === 0 && loadingCount === 0 ? '完成' : '关闭'}
            </Button>

            {activeEntry && activeEntry.status === 'ready' && (
              <Button
                variant="soft"
                size="md"
                disabled={submissionActive}
                onClick={() => submitSingle(activeEntry, false)}
              >
                {submittingId === activeEntry.id ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Plus className="h-3.5 w-3.5" />
                )}
                添加当前番剧
              </Button>
            )}

            {readyCount > 1 && (
              <Button
                variant="primary"
                size="md"
                disabled={submittingAll || Boolean(submittingId)}
                onClick={submitAllReady}
              >
                {submittingAll ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <CheckCheck className="h-3.5 w-3.5" />
                )}
                {submittingAll ? '正在提交…' : `全部确认添加 (${readyCount})`}
              </Button>
            )}
          </div>
        </DialogFooter>

        <PreviewAniDialog
          open={previewOpen}
          ani={
            activeEntry?.baseAni && activeEntry.draft
              ? applyAniDraft(activeEntry.baseAni, activeEntry.draft)
              : null
          }
          onClose={() => setPreviewOpen(false)}
        />
      </DialogContent>
    </Dialog>
  )
}
