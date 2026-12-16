import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  ArrowUpRight,
  Check,
  Copy,
  Edit3,
  Plus,
  Repeat,
  Rss,
  Trash2,
} from 'lucide-react'
import { toast } from 'sonner'
import type { StandbyRssItem } from '@/types/ani'
import { api } from '@/lib/api'
import {
  PICKER_SOURCES,
  RssSourcePickerDialog,
  type PickerSource,
  type SelectedRssGroup,
} from '@/components/RssSourcePickerDialog'
import { Alert } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { NumberInput } from '@/components/ui/number-input'
import { Textarea } from '@/components/ui/textarea'
import { HintTooltip } from '@/components/ui/tooltip'

interface StandbyRssEditorProps {
  value: StandbyRssItem[]
  onChange: (next: StandbyRssItem[]) => void
  defaultOffset?: number
  aniTitle?: string
  mikanTitle?: string
  bgmUrl?: string
  primaryUrl?: string
  primarySubgroup?: string
  onPromoteToPrimary?: (index: number) => void
  onChangePrimary?: () => void
  onImportMatchRules?: (subgroup: string, rules: string[]) => void
  compact?: boolean
}

export function normalizeStandbyRssList(list: StandbyRssItem[] | undefined): StandbyRssItem[] {
  if (!Array.isArray(list)) return []
  return list
    .map((item) => ({
      label: (item.label || '').trim() || '未知字幕组',
      url: (item.url || '').trim(),
      offset: Number.isFinite(item.offset) ? item.offset : 0,
    }))
    .filter((item) => item.url !== '')
}

export function StandbyRssEditor({
  value,
  onChange,
  defaultOffset = 0,
  aniTitle = '',
  mikanTitle = '',
  bgmUrl = '',
  primaryUrl = '',
  primarySubgroup = '',
  onPromoteToPrimary,
  onChangePrimary,
  onImportMatchRules,
  compact = false,
}: StandbyRssEditorProps) {
  const [editIndex, setEditIndex] = useState<number>(-1)
  const [importOpen, setImportOpen] = useState(false)
  const [importSource, setImportSource] = useState<PickerSource>('anibt')

  const { data: configData } = useQuery({
    queryKey: ['config'],
    queryFn: async () => (await api.config()).data,
    staleTime: 30_000,
  })

  const standbyEnabled = configData ? Boolean(configData.standbyRss) : true

  const openImport = (source: PickerSource) => {
    setImportSource(source)
    setImportOpen(true)
  }

  const handleAddManual = () => {
    const next = [
      ...value,
      {
        label: '未知字幕组',
        url: '',
        offset: defaultOffset,
      },
    ]
    onChange(next)
    setEditIndex(next.length - 1)
  }

  const handleSelectStandby = (selected: SelectedRssGroup) => {
    if (primaryUrl && primaryUrl.trim() === selected.url) {
      toast.info('该 RSS 已是当前订阅的主源')
      return
    }
    if (value.some((it) => it.url.trim() === selected.url)) {
      toast.info('该 RSS 已在备用源列表中')
      return
    }
    onChange([
      ...value,
      {
        label: selected.subgroup,
        url: selected.url,
        offset: defaultOffset,
      },
    ])
    setEditIndex(-1)
    if (selected.matchRules.length > 0 && onImportMatchRules) {
      onImportMatchRules(selected.subgroup, selected.matchRules)
    }
    toast.success(`已添加备用源「${selected.subgroup}」`)
  }

  const handleCopyUrl = async (url: string) => {
    if (!url.trim()) return
    try {
      await navigator.clipboard.writeText(url.trim())
      toast.success('已复制 RSS 地址')
    } catch {
      toast.error('复制失败')
    }
  }

  const handleUpdate = (index: number, patch: Partial<StandbyRssItem>) => {
    onChange(value.map((item, i) => (i === index ? { ...item, ...patch } : item)))
  }

  const handleDoneEdit = () => {
    setEditIndex(-1)
    onChange(normalizeStandbyRssList(value))
  }

  const handleDelete = (index: number) => {
    setEditIndex(-1)
    onChange(value.filter((_, i) => i !== index))
  }

  const handleMove = (index: number, delta: -1 | 1) => {
    const target = index + delta
    if (target < 0 || target >= value.length) return
    const next = [...value]
    const tmp = next[index]
    next[index] = next[target]
    next[target] = tmp
    onChange(next)
    if (editIndex === index) setEditIndex(target)
    else if (editIndex === target) setEditIndex(index)
  }

  return (
    <div className="space-y-3">
      {!standbyEnabled && (
        <Alert variant="warning">
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span>
            当前全局尚未开启备用 RSS 功能，请前往 <strong>设置 → 常规与 RSS</strong> 开启「启用备用 RSS」使其生效。
          </span>
        </Alert>
      )}

      {/* 当前主 RSS 参照条（仅完整模式下展示） */}
      {!compact && primaryUrl && (
        <div className="flex items-center justify-between gap-2 rounded-xl border border-indigo-500/25 bg-indigo-500/5 px-3 py-2.5">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5 text-[11px]">
              <Badge variant="primary-solid">主源</Badge>
              <span className="truncate font-medium text-[var(--prism-text)]">
                {primarySubgroup || '默认字幕组'}
              </span>
            </div>
            <div className="mt-1 truncate font-mono text-[11px] text-[var(--prism-muted)]">
              {primaryUrl}
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-1">
            {onChangePrimary && (
              <Button variant="soft" size="xs" onClick={onChangePrimary}>
                <Repeat className="h-3 w-3" />
                更换主源
              </Button>
            )}
            <HintTooltip content="复制主 RSS 地址">
              <Button
                variant="outline"
                size="icon-sm"
                onClick={() => handleCopyUrl(primaryUrl)}
                aria-label="复制主 RSS 地址"
              >
                <Copy className="h-3.5 w-3.5" />
              </Button>
            </HintTooltip>
          </div>
        </div>
      )}

      {/* 工具栏 */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <Button variant="primary" size="sm" onClick={handleAddManual}>
            <Plus className="h-3.5 w-3.5" />
            手动添加
          </Button>

          <div className="flex items-center gap-1 rounded-xl border border-[var(--prism-border)] bg-[var(--prism-surface-2)]/65 p-0.5">
            {PICKER_SOURCES.map((src) => (
              <Button
                key={src.id}
                variant="ghost"
                size="xs"
                onClick={() => openImport(src.id)}
                className="hover:bg-[var(--prism-surface)] hover:text-indigo-400"
              >
                + {src.label}
              </Button>
            ))}
          </div>
        </div>

        <span className="font-mono text-[11px] text-[var(--prism-muted)]">
          {value.length} 个备用源
        </span>
      </div>

      {/* 备用源列表 */}
      {value.length === 0 ? (
        <div
          className={`rounded-xl border border-dashed border-[var(--prism-border)] bg-[var(--prism-surface-2)]/30 text-center ${
            compact ? 'px-4 py-5' : 'px-5 py-10'
          }`}
        >
          <Rss className="mx-auto mb-2 h-6 w-6 text-[var(--prism-muted)]/60" />
          <div className="text-xs font-medium text-[var(--prism-text)]">暂无备用 RSS 源</div>
          <div className="mt-1 text-[11px] text-[var(--prism-muted)]">
            主字幕组延迟或缺失剧集时将按顺序回退，可点击「手动添加」或从 AniBT / Mikan / AnimeGarden 导入
          </div>
        </div>
      ) : (
        <div className="space-y-2">
          {value.map((item, idx) => {
            const isEditing = editIndex === idx
            return (
              <div
                key={`${idx}-${item.url}`}
                className={`rounded-xl border p-3 transition ${
                  isEditing
                    ? 'border-indigo-500/45 bg-indigo-500/5'
                    : 'border-[var(--prism-border)] bg-[var(--prism-surface-2)]/45'
                }`}
              >
                {!isEditing ? (
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2">
                        <span className="rounded-md bg-indigo-500/15 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-indigo-400">
                          #{idx + 1}
                        </span>
                        <span className="truncate text-xs font-medium">
                          {item.label || '未知字幕组'}
                        </span>
                        <span className="shrink-0 rounded-md border border-[var(--prism-border)] bg-[var(--prism-surface)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--prism-muted)]">
                          偏移 {item.offset ?? 0}
                        </span>
                      </div>

                      <div className="flex shrink-0 items-center gap-1">
                        {onPromoteToPrimary && item.url.trim() && (
                          <HintTooltip content="设为主 RSS（与当前主源互换）">
                            <button
                              type="button"
                              onClick={() => {
                                setEditIndex(-1)
                                onPromoteToPrimary(idx)
                              }}
                              aria-label="设为主 RSS"
                              className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg border border-[var(--prism-border)] bg-[var(--prism-surface)] text-[var(--prism-muted)] transition hover:border-emerald-500/45 hover:text-emerald-400"
                            >
                              <ArrowUpRight className="h-3.5 w-3.5" />
                            </button>
                          </HintTooltip>
                        )}
                        {item.url.trim() && (
                          <HintTooltip content="复制 RSS 地址">
                            <button
                              type="button"
                              onClick={() => handleCopyUrl(item.url)}
                              aria-label="复制 RSS 地址"
                              className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg border border-[var(--prism-border)] bg-[var(--prism-surface)] text-[var(--prism-muted)] transition hover:text-[var(--prism-text)]"
                            >
                              <Copy className="h-3.5 w-3.5" />
                            </button>
                          </HintTooltip>
                        )}
                        <HintTooltip content="上移优先级">
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => handleMove(idx, -1)}
                            aria-label="上移优先级"
                            className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg border border-[var(--prism-border)] bg-[var(--prism-surface)] text-[var(--prism-muted)] transition hover:text-[var(--prism-text)] disabled:cursor-not-allowed disabled:opacity-35"
                          >
                            <ArrowUp className="h-3.5 w-3.5" />
                          </button>
                        </HintTooltip>
                        <HintTooltip content="下移优先级">
                          <button
                            type="button"
                            disabled={idx === value.length - 1}
                            onClick={() => handleMove(idx, 1)}
                            aria-label="下移优先级"
                            className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg border border-[var(--prism-border)] bg-[var(--prism-surface)] text-[var(--prism-muted)] transition hover:text-[var(--prism-text)] disabled:cursor-not-allowed disabled:opacity-35"
                          >
                            <ArrowDown className="h-3.5 w-3.5" />
                          </button>
                        </HintTooltip>
                        <HintTooltip content="编辑">
                          <button
                            type="button"
                            onClick={() => setEditIndex(idx)}
                            aria-label="编辑备用源"
                            className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg border border-[var(--prism-border)] bg-[var(--prism-surface)] text-[var(--prism-muted)] transition hover:border-indigo-500/40 hover:text-indigo-400"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                          </button>
                        </HintTooltip>
                        <HintTooltip content="删除">
                          <button
                            type="button"
                            onClick={() => handleDelete(idx)}
                            aria-label="删除备用源"
                            className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg border border-rose-500/25 bg-rose-500/10 text-rose-400 transition hover:bg-rose-500/20"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </HintTooltip>
                      </div>
                    </div>

                    <HintTooltip content={item.url || '未填写 RSS 地址'}>
                      <div className="truncate rounded-lg bg-[var(--prism-surface)]/75 px-2.5 py-1.5 font-mono text-[11px] text-[var(--prism-muted)]">
                        {item.url || '（未填写 RSS 地址）'}
                      </div>
                    </HintTooltip>
                  </div>
                ) : (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="rounded-md bg-indigo-500/20 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-indigo-400">
                          #{idx + 1}
                        </span>
                        <span className="text-xs font-semibold text-indigo-400">编辑备用源</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={handleDoneEdit}
                          className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-lg bg-indigo-500 px-2.5 text-[11px] font-medium text-white transition hover:bg-indigo-400"
                        >
                          <Check className="h-3 w-3" />
                          完成
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(idx)}
                          className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg border border-rose-500/25 bg-rose-500/10 text-rose-400 transition hover:bg-rose-500/20"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                      <div>
                        <label className="mb-1 block text-[11px] text-[var(--prism-muted)]">字幕组名称</label>
                        <Input
                          value={item.label}
                          onChange={(e) => handleUpdate(idx, { label: e.target.value })}
                          placeholder="例如：LoliHouse"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-[11px] text-[var(--prism-muted)]">集数偏移</label>
                        <NumberInput
                          value={item.offset ?? 0}
                          onChange={(offset) => handleUpdate(idx, { offset })}
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label className="mb-1 block text-[11px] text-[var(--prism-muted)]">RSS 地址</label>
                        <Textarea
                          rows={2}
                          value={item.url}
                          onChange={(e) => handleUpdate(idx, { url: e.target.value })}
                          placeholder="https://mikanani.me/RSS/Bangumi?bangumiId=...&subgroupid=..."
                          className="font-mono text-xs"
                        />
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}

      <RssSourcePickerDialog
        open={importOpen}
        mode="standby"
        initialSource={importSource}
        aniTitle={aniTitle}
        mikanTitle={mikanTitle}
        bgmUrl={bgmUrl}
        primaryUrl={primaryUrl}
        existingStandbyUrls={value.map((v) => v.url)}
        onClose={() => setImportOpen(false)}
        onSelect={handleSelectStandby}
      />
    </div>
  )
}
