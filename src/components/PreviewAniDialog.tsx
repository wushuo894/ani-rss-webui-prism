import { useEffect, useMemo, useState } from 'react'
import {
  AlertTriangle,
  CheckCircle2,
  Copy,
  FolderOpen,
  Loader2,
  RefreshCw,
  Trash2,
} from 'lucide-react'
import { toast } from 'sonner'
import type { AniItem, PreviewAniItem, PreviewAniResponse } from '@/types/ani'
import { api } from '@/lib/api'
import { Alert } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Dialog, DialogContent, DialogFooter, DialogHeader } from '@/components/ui/dialog'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'

interface PreviewAniDialogProps {
  open: boolean
  ani: AniItem | null
  onClose: () => void
}

type PreviewFilter = 'all' | 'master' | 'standby' | 'downloaded' | 'pending'

export function PreviewAniDialog({ open, ani, onClose }: PreviewAniDialogProps) {
  const [loading, setLoading] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [data, setData] = useState<PreviewAniResponse>({ items: [], omitList: [] })
  const [filter, setFilter] = useState<PreviewFilter>('all')
  const [selectedHashes, setSelectedHashes] = useState<Set<string>>(new Set())

  const loadPreview = async (target: AniItem) => {
    setLoading(true)
    try {
      const res = await api.previewAni(target)
      const raw = res.data
      if (Array.isArray(raw)) {
        setData({ items: raw, omitList: [] })
      } else if (raw && typeof raw === 'object') {
        setData({
          downloadPath: raw.downloadPath || '',
          items: Array.isArray(raw.items) ? raw.items : [],
          omitList: Array.isArray(raw.omitList) ? raw.omitList : [],
        })
      } else {
        setData({ items: [], omitList: [] })
      }
    } catch {
      setData({ items: [], omitList: [] })
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (!open || !ani) {
      setData({ items: [], omitList: [] })
      setFilter('all')
      setSelectedHashes(new Set())
      return
    }
    setFilter('all')
    setSelectedHashes(new Set())
    void loadPreview(ani)
  }, [open, ani])

  const items = useMemo(() => data.items || [], [data.items])
  const notDownloadSet = useMemo(() => new Set(ani?.notDownload || []), [ani?.notDownload])

  const filteredItems = useMemo(() => {
    return items.filter((item) => {
      if (filter === 'master') return item.master !== false
      if (filter === 'standby') return item.master === false
      if (filter === 'downloaded') return Boolean(item.hasDownloaded)
      if (filter === 'pending') return !item.hasDownloaded
      return true
    })
  }, [items, filter])

  const counts = useMemo(() => {
    let master = 0
    let standby = 0
    let downloaded = 0
    for (const item of items) {
      if (item.master === false) standby++
      else master++
      if (item.hasDownloaded) downloaded++
    }
    return {
      all: items.length,
      master,
      standby,
      downloaded,
      pending: items.length - downloaded,
    }
  }, [items])

  const toggleHash = (hash: string) => {
    setSelectedHashes((prev) => {
      const next = new Set(prev)
      if (next.has(hash)) next.delete(hash)
      else next.add(hash)
      return next
    })
  }

  const handleDeleteTorrentCache = async () => {
    if (!ani?.id || selectedHashes.size === 0) return
    setDeleting(true)
    try {
      const hashes = Array.from(selectedHashes).join(',')
      await api.deleteTorrent(ani.id, hashes)
      toast.success(`已清理 ${selectedHashes.size} 条种子缓存`)
      setSelectedHashes(new Set())
      await loadPreview(ani)
    } finally {
      setDeleting(false)
    }
  }

  const copyText = async (value: string, label = '已复制') => {
    try {
      await navigator.clipboard.writeText(value)
      toast.success(label)
    } catch {
      toast.error('复制失败')
    }
  }

  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="flex max-h-[88vh] max-w-3xl flex-col">
        <DialogHeader
          title={`剧集匹配预览${ani?.title ? ` · ${ani.title}` : ''}`}
          description="实时解析主 RSS 与备用 RSS，核对重命名结果与过滤命中情况"
          onClose={onClose}
          extra={
            ani && (
              <Button variant="secondary" size="sm" disabled={loading} onClick={() => loadPreview(ani)}>
                <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
                刷新
              </Button>
            )
          }
        />

        {/* 保存路径 + 遗漏提示 + 筛选条 */}
        <div className="space-y-2.5 border-b border-[var(--prism-border)] bg-[var(--prism-surface-2)]/30 px-5 py-3">
          {data.downloadPath && (
            <button
              type="button"
              onClick={() => copyText(data.downloadPath!, '已复制保存路径')}
              className="flex w-full cursor-pointer items-center gap-2 rounded-xl border border-[var(--prism-border)] bg-[var(--prism-surface)] px-3 py-2 text-left text-xs transition hover:border-indigo-500/40"
            >
              <FolderOpen className="h-3.5 w-3.5 shrink-0 text-indigo-400" />
              <span className="shrink-0 text-[var(--prism-muted)]">保存位置</span>
              <code className="min-w-0 flex-1 truncate font-mono text-[11px] text-[var(--prism-text)]">
                {data.downloadPath}
              </code>
              <Copy className="h-3.5 w-3.5 shrink-0 text-[var(--prism-muted)]" />
            </button>
          )}

          {data.omitList && data.omitList.length > 0 && (
            <Alert variant="warning">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>
                检测到可能遗漏的集数：
                <strong className="ml-1 font-mono">{data.omitList.join(', ')}</strong>
              </span>
            </Alert>
          )}

          <Tabs value={filter} onValueChange={(v) => setFilter(v as PreviewFilter)}>
            <TabsList className="flex-wrap">
              <TabsTrigger value="all">
                全部 <span className="font-mono text-[10px] opacity-80">{counts.all}</span>
              </TabsTrigger>
              <TabsTrigger value="master">
                主 RSS <span className="font-mono text-[10px] opacity-80">{counts.master}</span>
              </TabsTrigger>
              <TabsTrigger value="standby">
                备用 RSS <span className="font-mono text-[10px] opacity-80">{counts.standby}</span>
              </TabsTrigger>
              <TabsTrigger value="downloaded">
                已下载 <span className="font-mono text-[10px] opacity-80">{counts.downloaded}</span>
              </TabsTrigger>
              <TabsTrigger value="pending">
                未下载 <span className="font-mono text-[10px] opacity-80">{counts.pending}</span>
              </TabsTrigger>
            </TabsList>
          </Tabs>
        </div>

        {/* 剧集列表 */}
        <div className="flex-1 overflow-y-auto p-5">
          {loading ? (
            <div className="flex flex-col items-center justify-center gap-2.5 py-16 text-xs text-[var(--prism-muted)]">
              <Loader2 className="h-6 w-6 animate-spin text-indigo-400" />
              <span>正在拉取并解析 RSS 剧集列表…</span>
            </div>
          ) : filteredItems.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[var(--prism-border)] py-14 text-center text-xs text-[var(--prism-muted)]">
              当前筛选条件下暂无匹配的剧集条目
            </div>
          ) : (
            <div className="space-y-2">
              {filteredItems.map((item: PreviewAniItem, idx: number) => {
                const skipped = item.episode !== undefined && notDownloadSet.has(item.episode)
                const isStandby = item.master === false
                const canDeleteCache = Boolean(ani?.id && item.hasDownloaded && item.infoHash)
                const checked = Boolean(item.infoHash && selectedHashes.has(item.infoHash))
                return (
                  <div
                    key={item.infoHash || `${item.title}-${idx}`}
                    className={`rounded-xl border p-3 transition ${
                      checked
                        ? 'border-rose-500/45 bg-rose-500/8'
                        : skipped
                          ? 'border-[var(--prism-border)] bg-[var(--prism-surface-2)]/25 opacity-55'
                          : 'border-[var(--prism-border)] bg-[var(--prism-surface-2)]/50'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {canDeleteCache && item.infoHash && (
                          <Checkbox
                            checked={checked}
                            onCheckedChange={() => toggleHash(item.infoHash!)}
                          />
                        )}
                        <Badge variant={isStandby ? 'warning' : 'primary'}>
                          {isStandby ? '备用' : '主 RSS'}
                        </Badge>
                        {item.subgroup && <Badge variant="muted">{item.subgroup}</Badge>}
                        {item.hasDownloaded && (
                          <Badge variant="success">
                            <CheckCircle2 className="h-2.5 w-2.5" />
                            已下载
                          </Badge>
                        )}
                        {skipped && <Badge variant="muted">已跳过</Badge>}
                      </div>

                      <div className="flex items-center gap-2 font-mono text-[10px] text-[var(--prism-muted)]">
                        {item.formatSize && <span>{item.formatSize}</span>}
                        {item.pubDate && <span>{item.pubDate}</span>}
                      </div>
                    </div>

                    <div className="mt-2 text-xs font-semibold break-all text-[var(--prism-text)]">
                      {item.reName || item.title}
                    </div>
                    {item.reName && item.reName !== item.title && (
                      <div className="mt-0.5 text-[11px] break-all text-[var(--prism-muted)]">
                        {item.title}
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          )}
        </div>

        {/* 底部清理种子缓存操作栏 */}
        {ani?.id && counts.downloaded > 0 && (
          <DialogFooter className="justify-between">
            <span className="text-xs text-[var(--prism-muted)]">
              勾选「已下载」条目可删除种子缓存以重新触发下载
            </span>
            <Button
              variant="danger"
              size="sm"
              disabled={deleting || selectedHashes.size === 0}
              onClick={handleDeleteTorrentCache}
            >
              {deleting ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Trash2 className="h-3.5 w-3.5" />
              )}
              删除选中缓存 {selectedHashes.size > 0 ? `(${selectedHashes.size})` : ''}
            </Button>
          </DialogFooter>
        )}
      </DialogContent>
    </Dialog>
  )
}
