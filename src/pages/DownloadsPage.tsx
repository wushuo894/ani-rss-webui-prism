import { useMemo, useState } from 'react'
import { Download, RefreshCw } from 'lucide-react'
import type { TorrentInfo } from '@/types/ani'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'

interface DownloadsPageProps {
  torrents: TorrentInfo[]
  loading: boolean
  onRefresh: () => void
}

const STATE_LABEL: Record<string, string> = {
  unknown: '未知状态',
  downloading: '下载中',
  forcedDL: '强制下载',
  forcedMetaDL: '强制获取元数据',
  metaDL: '获取元数据',
  stalledDL: '下载停滞',
  queuedDL: '等待下载',
  uploading: '做种中',
  forcedUP: '强制做种',
  stalledUP: '做种等待',
  queuedUP: '等待做种',
  stoppedUP: '已完成',
  pausedUP: '已完成（暂停）',
  stoppedDL: '已暂停',
  pausedDL: '已暂停',
  checkingDL: '校验中',
  checkingUP: '校验中',
  checkingResumeData: '恢复校验',
  moving: '移动中',
  missingFiles: '文件缺失',
  allocating: '分配空间',
  error: '异常',
}

function getTone(state: string): 'primary' | 'success' | 'warning' | 'danger' {
  if (['uploading', 'forcedUP', 'stalledUP', 'stoppedUP', 'pausedUP', 'queuedUP'].includes(state)) {
    return 'success'
  }
  if (['downloading', 'forcedDL', 'metaDL', 'forcedMetaDL'].includes(state)) {
    return 'primary'
  }
  if (['error', 'missingFiles'].includes(state)) {
    return 'danger'
  }
  return 'warning'
}

function formatBytes(bytes?: number): string {
  if (bytes === undefined || bytes === null || !Number.isFinite(bytes) || bytes < 0) return '0 B'
  const units = ['B', 'KiB', 'MiB', 'GiB', 'TiB']
  let val = bytes
  let idx = 0
  while (val >= 1024 && idx < units.length - 1) {
    val /= 1024
    idx++
  }
  return `${val >= 100 || idx === 0 ? val.toFixed(0) : val.toFixed(2)} ${units[idx]}`
}

export function DownloadsPage({ torrents, loading, onRefresh }: DownloadsPageProps) {
  const [filter, setFilter] = useState<'all' | 'downloading' | 'completed'>('all')

  const isCompleted = (t: TorrentInfo) =>
    ['uploading', 'forcedUP', 'stalledUP', 'stoppedUP', 'pausedUP', 'queuedUP'].includes(t.state)

  const stats = useMemo(() => {
    const completed = torrents.filter(isCompleted).length
    const downloading = torrents.length - completed
    return { total: torrents.length, downloading, completed }
  }, [torrents])

  const filtered = useMemo(() => {
    if (filter === 'downloading') return torrents.filter((t) => !isCompleted(t))
    if (filter === 'completed') return torrents.filter(isCompleted)
    return torrents
  }, [torrents, filter])

  return (
    <div className="space-y-5">
      {/* 顶部概览卡片 */}
      <div className="grid grid-cols-3 gap-3">
        <div className="rounded-2xl border border-[var(--prism-border)] bg-[var(--prism-surface)] p-4">
          <div className="text-xs text-[var(--prism-muted)]">全部任务</div>
          <div className="mt-1 font-mono text-2xl font-semibold tabular-nums">{stats.total}</div>
        </div>
        <div className="rounded-2xl border border-[var(--prism-border)] bg-[var(--prism-surface)] p-4">
          <div className="text-xs text-[var(--prism-muted)]">进行中</div>
          <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-indigo-400">
            {stats.downloading}
          </div>
        </div>
        <div className="rounded-2xl border border-[var(--prism-border)] bg-[var(--prism-surface)] p-4">
          <div className="text-xs text-[var(--prism-muted)]">已完成 / 做种</div>
          <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-emerald-400">
            {stats.completed}
          </div>
        </div>
      </div>

      {/* 筛选栏 */}
      <div className="flex items-center justify-between gap-2">
        <Tabs value={filter} onValueChange={(v) => setFilter(v as 'all' | 'downloading' | 'completed')}>
          <TabsList className="bg-[var(--prism-surface)]">
            <TabsTrigger value="all">全部 ({stats.total})</TabsTrigger>
            <TabsTrigger value="downloading">下载中 ({stats.downloading})</TabsTrigger>
            <TabsTrigger value="completed">已完成 ({stats.completed})</TabsTrigger>
          </TabsList>
        </Tabs>

        <Button variant="outline" size="sm" onClick={onRefresh}>
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          刷新
        </Button>
      </div>

      {/* 任务列表 */}
      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[var(--prism-border)] py-20 text-center">
          <Download className="mx-auto mb-2.5 h-8 w-8 text-[var(--prism-muted)]/60" />
          <div className="text-sm font-medium">当前没有下载任务</div>
        </div>
      ) : (
        <div className="space-y-2.5">
          {filtered.map((item) => {
            const pct = Math.max(0, Math.min(100, Math.round(Number(item.progress) || 0)))
            const tone = getTone(item.state)
            const toneBar =
              tone === 'success'
                ? 'bg-emerald-500'
                : tone === 'primary'
                  ? 'bg-indigo-500'
                  : tone === 'danger'
                    ? 'bg-rose-500'
                    : 'bg-amber-500'

            return (
              <div
                key={item.hash || item.id || item.name}
                className="rounded-2xl border border-[var(--prism-border)] bg-[var(--prism-surface)] p-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0 flex-1 text-sm font-medium leading-snug break-all">
                    {item.name}
                  </div>
                  <Badge variant={tone} className="rounded-full px-2.5 py-0.5 text-[11px]">
                    {STATE_LABEL[item.state] || item.state || '未知'}
                  </Badge>
                </div>

                <div className="mt-3 flex items-center gap-3">
                  <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-[var(--prism-surface-2)]">
                    <div
                      className={`h-full rounded-full transition-all ${toneBar}`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <span className="w-11 text-right font-mono text-xs font-medium tabular-nums">
                    {pct}%
                  </span>
                </div>

                <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {item.category && <Badge variant="primary">{item.category}</Badge>}
                    {(item.tagList || []).map((tag) => (
                      <Badge key={tag} variant="muted">
                        {tag}
                      </Badge>
                    ))}
                  </div>
                  <div className="font-mono text-[11px] tabular-nums text-[var(--prism-muted)]">
                    {item.size ? (
                      <>
                        {formatBytes(item.completed)} / {formatBytes(item.size)}
                      </>
                    ) : item.formatSize ? (
                      <span>{item.formatSize}</span>
                    ) : null}
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
