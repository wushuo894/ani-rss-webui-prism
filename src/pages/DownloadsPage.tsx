import { useMemo, useState } from 'react'
import { Download, RefreshCw } from 'lucide-react'
import type { TorrentInfo } from '@/types/ani'

interface DownloadsPageProps {
  torrents: TorrentInfo[]
  loading: boolean
  onRefresh: () => void
}

const STATE_LABEL: Record<string, string> = {
  downloading: '下载中',
  forcedDL: '强制下载',
  metaDL: '获取元数据',
  stalledDL: '等待做种',
  queuedDL: '队列中',
  uploading: '做种中',
  forcedUP: '强制做种',
  stalledUP: '做种等待',
  stoppedUP: '已完成',
  pausedUP: '已暂停',
  pausedDL: '已暂停',
  checkingDL: '校验中',
  checkingUP: '校验中',
  moving: '移动中',
  error: '异常',
}

function getTone(state: string): 'indigo' | 'emerald' | 'amber' | 'rose' {
  if (['uploading', 'forcedUP', 'stalledUP', 'stoppedUP'].includes(state)) return 'emerald'
  if (['downloading', 'forcedDL', 'metaDL'].includes(state)) return 'indigo'
  if (['error', 'missingFiles'].includes(state)) return 'rose'
  return 'amber'
}

export function DownloadsPage({ torrents, loading, onRefresh }: DownloadsPageProps) {
  const [filter, setFilter] = useState<'all' | 'downloading' | 'completed'>('all')

  const stats = useMemo(() => {
    const downloading = torrents.filter((t) =>
      ['downloading', 'forcedDL', 'metaDL', 'stalledDL', 'queuedDL'].includes(t.state),
    ).length
    const completed = torrents.filter((t) =>
      ['uploading', 'forcedUP', 'stalledUP', 'stoppedUP', 'pausedUP'].includes(t.state),
    ).length
    return { total: torrents.length, downloading, completed }
  }, [torrents])

  const filtered = useMemo(() => {
    if (filter === 'downloading') {
      return torrents.filter((t) =>
        ['downloading', 'forcedDL', 'metaDL', 'stalledDL', 'queuedDL'].includes(t.state),
      )
    }
    if (filter === 'completed') {
      return torrents.filter((t) =>
        ['uploading', 'forcedUP', 'stalledUP', 'stoppedUP', 'pausedUP'].includes(t.state),
      )
    }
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
          <div className="text-xs text-[var(--prism-muted)]">活跃下载</div>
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
        <div className="flex items-center gap-1 rounded-xl border border-[var(--prism-border)] bg-[var(--prism-surface)] p-1 text-xs">
          {(
            [
              { id: 'all', label: '全部' },
              { id: 'downloading', label: '下载中' },
              { id: 'completed', label: '已完成' },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setFilter(item.id)}
              className={`cursor-pointer rounded-lg px-3 py-1 font-medium transition ${
                filter === item.id
                  ? 'bg-[var(--prism-surface-2)] text-[var(--prism-text)]'
                  : 'text-[var(--prism-muted)] hover:text-[var(--prism-text)]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={onRefresh}
          className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--prism-border)] bg-[var(--prism-surface)] px-3 text-xs text-[var(--prism-muted)] transition hover:text-[var(--prism-text)]"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          刷新
        </button>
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
            const pct = Math.max(0, Math.min(100, Math.round(item.progress || 0)))
            const tone = getTone(item.state)
            const toneBar =
              tone === 'emerald'
                ? 'bg-emerald-500'
                : tone === 'indigo'
                  ? 'bg-indigo-500'
                  : tone === 'rose'
                    ? 'bg-rose-500'
                    : 'bg-amber-500'
            const tonePill =
              tone === 'emerald'
                ? 'bg-emerald-500/15 text-emerald-400'
                : tone === 'indigo'
                  ? 'bg-indigo-500/15 text-indigo-400'
                  : tone === 'rose'
                    ? 'bg-rose-500/15 text-rose-400'
                    : 'bg-amber-500/15 text-amber-400'

            return (
              <div
                key={item.hash || item.id || item.name}
                className="rounded-2xl border border-[var(--prism-border)] bg-[var(--prism-surface)] p-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0 flex-1 text-sm font-medium leading-snug">{item.name}</div>
                  <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-medium ${tonePill}`}>
                    {STATE_LABEL[item.state] || item.state || '未知'}
                  </span>
                </div>

                <div className="mt-3 flex items-center gap-3">
                  <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-[var(--prism-surface-2)]">
                    <div className={`h-full rounded-full transition-all ${toneBar}`} style={{ width: `${pct}%` }} />
                  </div>
                  <span className="w-11 text-right font-mono text-xs font-medium tabular-nums">
                    {pct}%
                  </span>
                </div>

                <div className="mt-2 flex flex-wrap items-center gap-3 font-mono text-[11px] tabular-nums text-[var(--prism-muted)]">
                  {item.sizeStr && <span>大小 {item.sizeStr}</span>}
                  {item.dlspeed && <span>↓ {item.dlspeed}</span>}
                  {item.upspeed && <span>↑ {item.upspeed}</span>}
                  {item.eta && <span>剩余 {item.eta}</span>}
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
