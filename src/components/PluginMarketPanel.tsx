import { useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowUpDown,
  Bell,
  Download,
  HardDriveDownload,
  LayoutGrid,
  Link2,
  Loader2,
  Package,
  RefreshCw,
  RotateCw,
  Search,
  Settings,
  Trash2,
  Upload,
  X,
} from 'lucide-react'
import type { PluginInfo, PluginSource } from '@/types/ani'
import { cn } from '@/lib/utils'
import { Badge } from '@/components/ui/badge'
import { Button, buttonVariants } from '@/components/ui/button'
import { Dialog, DialogContent, DialogFooter, DialogHeader } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { HintTooltip } from '@/components/ui/tooltip'
import { PluginSourceDialog } from '@/components/PluginSourceDialog'

interface PluginMarketPanelProps {
  pluginSource?: PluginSource
  loading: boolean
  refreshing: boolean
  pluginOp: string
  needRestart: boolean
  serviceAction: boolean
  onInstall: (item: PluginInfo) => void
  onDelete: (item: PluginInfo) => void
  onUpdateAll: () => void
  onUpload: (file: File) => void
  onRefresh: () => void
  onRestart: () => void
}

const PLUGIN_SORT_KEY = 'ani-rss-plugin-sort'

const TYPE_META: Record<
  string,
  {
    label: string
    icon: typeof Package
    iconBoxClass: string
    badgeVariant: 'info' | 'primary' | 'warning' | 'default'
  }
> = {
  download: {
    label: '下载器',
    icon: HardDriveDownload,
    iconBoxClass: 'border-sky-500/25 bg-sky-500/12 text-sky-400',
    badgeVariant: 'info',
  },
  webui: {
    label: 'WebUI',
    icon: LayoutGrid,
    iconBoxClass: 'border-indigo-500/25 bg-indigo-500/12 text-indigo-400',
    badgeVariant: 'primary',
  },
  notification: {
    label: '通知',
    icon: Bell,
    iconBoxClass: 'border-amber-500/25 bg-amber-500/12 text-amber-400',
    badgeVariant: 'warning',
  },
}

const DEFAULT_TYPE_META = {
  label: '扩展',
  icon: Package,
  iconBoxClass: 'border-[var(--prism-border)] bg-[var(--prism-surface-2)] text-[var(--prism-muted)]',
  badgeVariant: 'default' as const,
}

export function PluginMarketPanel({
  pluginSource,
  loading,
  refreshing,
  pluginOp,
  needRestart,
  serviceAction,
  onInstall,
  onDelete,
  onUpdateAll,
  onUpload,
  onRefresh,
  onRestart,
}: PluginMarketPanelProps) {
  const uploadInputRef = useRef<HTMLInputElement | null>(null)
  const [sourceDialogOpen, setSourceDialogOpen] = useState(false)
  const [thirdPartyInstallTarget, setThirdPartyInstallTarget] = useState<PluginInfo | null>(null)
  const [activeFilter, setActiveFilter] = useState('all')
  const [search, setSearch] = useState('')
  const [sortMode, setSortMode] = useState<'default' | 'name'>(() => {
    try {
      return localStorage.getItem(PLUGIN_SORT_KEY) === 'name' ? 'name' : 'default'
    } catch {
      return 'default'
    }
  })

  useEffect(() => {
    try {
      localStorage.setItem(PLUGIN_SORT_KEY, sortMode)
    } catch {
      // 忽略隐私模式存储异常
    }
  }, [sortMode])

  const allPlugins = pluginSource?.plugins || []
  const installedCount = useMemo(() => allPlugins.filter((p) => p.installed).length, [allPlugins])
  const updateCount = useMemo(() => allPlugins.filter((p) => p.hasUpdate).length, [allPlugins])
  const updatableCount = useMemo(
    () => allPlugins.filter((p) => p.installed && p.hasUpdate && p.compatible !== false).length,
    [allPlugins],
  )

  // 参照原版 PluginView：全部、已安装、可更新 + 各分类标签（均附带数量）
  const filterChips = useMemo(() => {
    const chips: Array<{ id: string; label: string; count: number }> = [
      { id: 'all', label: '全部', count: allPlugins.length },
      { id: '__installed__', label: '已安装', count: installedCount },
      { id: '__update__', label: '可更新', count: updateCount },
    ]
    for (const tag of pluginSource?.tags || []) {
      chips.push({
        id: `tag:${tag}`,
        label: tag,
        count: allPlugins.filter((p) => (p.tags || []).includes(tag)).length,
      })
    }
    return chips
  }, [allPlugins, installedCount, updateCount, pluginSource?.tags])

  const filteredPlugins = useMemo(() => {
    const q = search.trim().toLowerCase()
    const result = allPlugins.filter((p) => {
      if (activeFilter === '__installed__' && !p.installed) return false
      if (activeFilter === '__update__' && !p.hasUpdate) return false
      if (activeFilter.startsWith('tag:')) {
        const tag = activeFilter.slice(4)
        if (!(p.tags || []).includes(tag)) return false
      }
      if (!q) return true
      return [p.name, p.description, p.author, p.id, p.filename, p.sourceName]
        .filter(Boolean)
        .some((text) => String(text).toLowerCase().includes(q))
    })

    // 已安装始终置顶，组内按默认源顺序或名称自然排序
    return result.sort((a, b) => {
      const aInstalled = Boolean(a.installed)
      const bInstalled = Boolean(b.installed)
      if (aInstalled !== bInstalled) return aInstalled ? -1 : 1
      if (sortMode !== 'name') return 0
      return String(a.name || a.id || '').localeCompare(String(b.name || b.id || ''), 'zh-CN', {
        numeric: true,
        sensitivity: 'base',
      })
    })
  }, [allPlugins, activeFilter, search, sortMode])

  return (
    <div className="space-y-4">
      {needRestart && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-500/35 bg-amber-500/10 px-4 py-3 text-xs">
          <div>
            <div className="font-semibold text-amber-300">插件已变更，需要重启 ANI-RSS 后生效</div>
            <div className="mt-0.5 text-[11px] text-amber-200/75">
              新安装、更新或卸载的插件将在服务重启后自动加载或移除。
            </div>
          </div>
          <Button
            size="xs"
            disabled={serviceAction}
            onClick={onRestart}
            className="bg-amber-500 text-black hover:bg-amber-400"
          >
            <RotateCw className="h-3.5 w-3.5" />
            立即重启
          </Button>
        </div>
      )}

      {/* 顶部标题与全局操作栏 */}
      <div className="flex flex-wrap items-start justify-between gap-3 rounded-2xl border border-[var(--prism-border)] bg-[var(--prism-surface)] p-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-base font-semibold text-[var(--prism-text)]">插件市场</h3>
            {pluginSource?.currentAniVersion && (
              <Badge variant="muted" className="font-mono">
                ANI-RSS v{pluginSource.currentAniVersion}
              </Badge>
            )}
            {updateCount > 0 && (
              <Badge variant="warning">{updateCount} 个可更新</Badge>
            )}
          </div>
          <p className="mt-1 text-xs text-[var(--prism-muted)]">
            浏览官方与社区插件源，支持一键安装、版本检测与在线更新
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {updatableCount > 0 && (
            <Button
              variant="warning"
              size="sm"
              disabled={Boolean(pluginOp) || loading}
              onClick={onUpdateAll}
            >
              {pluginOp === '__all__' ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Download className="h-3.5 w-3.5" />
              )}
              一键更新全部 ({updatableCount})
            </Button>
          )}
          <input
            ref={uploadInputRef}
            type="file"
            accept=".jar"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0]
              if (file) onUpload(file)
              if (uploadInputRef.current) uploadInputRef.current.value = ''
            }}
          />
          <Button
            variant="outline"
            size="sm"
            disabled={Boolean(pluginOp)}
            onClick={() => uploadInputRef.current?.click()}
          >
            {pluginOp === '__upload__' ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Upload className="h-3.5 w-3.5" />
            )}
            上传插件
          </Button>
          <Button
            variant="outline"
            size="sm"
            disabled={Boolean(pluginOp)}
            onClick={() => setSourceDialogOpen(true)}
          >
            <Settings className="h-3.5 w-3.5" />
            插件源
          </Button>
          <Button
            variant="outline"
            size="sm"
            disabled={Boolean(pluginOp) || refreshing}
            onClick={onRefresh}
          >
            <RefreshCw className={cn('h-3.5 w-3.5', refreshing && 'animate-spin')} />
            刷新插件源
          </Button>
        </div>
      </div>

      {/* 搜索、排序与分类筛选条 */}
      <div className="space-y-3 rounded-2xl border border-[var(--prism-border)] bg-[var(--prism-surface)] p-3.5">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-[200px] flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[var(--prism-muted)]" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="搜索插件名称、简介或作者…"
              className="h-8.5 pr-8 pl-8.5"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                aria-label="清空搜索"
                className="absolute top-1/2 right-2 flex h-5 w-5 -translate-y-1/2 cursor-pointer items-center justify-center rounded-md text-[var(--prism-muted)] hover:text-[var(--prism-text)]"
              >
                <X className="h-3 w-3" />
              </button>
            )}
          </div>

          <div className="w-28 shrink-0">
            <Select value={sortMode} onValueChange={(v) => setSortMode(v as 'default' | 'name')}>
              <SelectTrigger className="h-8.5">
                <div className="flex items-center gap-1.5">
                  <ArrowUpDown className="h-3.5 w-3.5 text-[var(--prism-muted)]" />
                  <SelectValue />
                </div>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="default">默认</SelectItem>
                <SelectItem value="name">名称</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {filterChips.map((chip) => {
            const active = activeFilter === chip.id
            return (
              <button
                key={chip.id}
                type="button"
                onClick={() => setActiveFilter(chip.id)}
                className={cn(
                  'inline-flex cursor-pointer items-center gap-1.5 rounded-xl border px-2.5 py-1 text-xs font-medium transition',
                  active
                    ? 'border-indigo-500/50 bg-indigo-500 text-white shadow-sm shadow-indigo-500/25'
                    : 'border-[var(--prism-border)] bg-[var(--prism-surface-2)]/65 text-[var(--prism-muted)] hover:border-indigo-500/35 hover:text-[var(--prism-text)]',
                )}
              >
                <span>{chip.label}</span>
                {chip.count > 0 && (
                  <span
                    className={cn(
                      'rounded-md px-1.5 py-0.5 font-mono text-[10px] leading-none',
                      active
                        ? 'bg-white/20 text-white'
                        : 'bg-[var(--prism-surface)] text-[var(--prism-muted)]',
                    )}
                  >
                    {chip.count}
                  </span>
                )}
              </button>
            )
          })}
        </div>
      </div>

      {/* 插件卡片网格 */}
      {loading ? (
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <div
              key={i}
              className="space-y-3 rounded-2xl border border-[var(--prism-border)] bg-[var(--prism-surface)] p-4"
            >
              <div className="flex items-start gap-3">
                <Skeleton className="h-10 w-10 shrink-0 rounded-xl" />
                <div className="flex-1 space-y-2">
                  <Skeleton className="h-4 w-32" />
                  <Skeleton className="h-3 w-44" />
                </div>
              </div>
              <Skeleton className="h-8 w-full" />
              <div className="flex justify-between pt-2">
                <Skeleton className="h-5 w-20 rounded-md" />
                <Skeleton className="h-7 w-16 rounded-lg" />
              </div>
            </div>
          ))}
        </div>
      ) : filteredPlugins.length === 0 ? (
        <div className="flex flex-col items-center justify-center gap-2.5 rounded-2xl border border-dashed border-[var(--prism-border)] bg-[var(--prism-surface)]/50 py-14 text-center">
          <Package className="h-8 w-8 text-[var(--prism-muted)]/60" />
          <div className="text-sm font-medium text-[var(--prism-text)]">没有匹配的插件</div>
          <p className="text-xs text-[var(--prism-muted)]">尝试更换关键词或切换其他分类标签</p>
          {(search || activeFilter !== 'all') && (
            <Button
              variant="outline"
              size="xs"
              onClick={() => {
                setSearch('')
                setActiveFilter('all')
              }}
              className="mt-1"
            >
              重置筛选
            </Button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
          {filteredPlugins.map((p) => {
            const meta = TYPE_META[String(p.type || '').toLowerCase()] || DEFAULT_TYPE_META
            const Icon = meta.icon
            const repoUrl =
              p.homepage || (p.owner && p.repo ? `https://github.com/${p.owner}/${p.repo}` : '')
            // 过滤掉与类型徽章同名的重复标签，避免底部标签栏冗余
            const extraTags = (p.tags || []).filter((t) => t !== meta.label)
            const busy = pluginOp === p.filename

            return (
              <article
                key={p.filename || p.id || p.name}
                className={cn(
                  'group flex flex-col justify-between rounded-2xl border bg-[var(--prism-surface)] p-4 transition-all hover:border-indigo-500/40 hover:shadow-md hover:shadow-indigo-500/5',
                  p.hasUpdate
                    ? 'border-amber-500/35'
                    : p.installed
                      ? 'border-emerald-500/25'
                      : 'border-[var(--prism-border)]',
                )}
              >
                <div>
                  {/* 卡片头部：图标 + 标题/状态/作者/版本 + 右上角仓库外链按钮 */}
                  <div className="flex items-start justify-between gap-2.5">
                    <div className="flex min-w-0 flex-1 items-start gap-3">
                      <div
                        className={cn(
                          'flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border',
                          meta.iconBoxClass,
                        )}
                      >
                        <Icon className="h-4.5 w-4.5" />
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <h4
                            title={p.name}
                            className="truncate text-sm font-semibold text-[var(--prism-text)]"
                          >
                            {p.name}
                          </h4>
                          {p.hasUpdate ? (
                            <Badge variant="warning">有更新</Badge>
                          ) : p.installed ? (
                            <Badge variant="success">已安装</Badge>
                          ) : null}
                          {p.compatible === false && <Badge variant="danger">不兼容</Badge>}
                        </div>

                        {p.author && (
                          <div className="mt-0.5 truncate text-[11px] text-[var(--prism-muted)]">
                            @{p.author}
                          </div>
                        )}

                        <div className="mt-0.5 flex flex-wrap items-center gap-1 font-mono text-[11px] text-[var(--prism-muted)]">
                          {p.hasUpdate ? (
                            <span className="text-amber-400">
                              v{p.installedVersion || '?'} → v{p.version}
                            </span>
                          ) : p.installed && p.installedVersion ? (
                            <span>v{p.installedVersion}</span>
                          ) : p.version ? (
                            <span>v{p.version}</span>
                          ) : null}
                          {p.minVersion && (
                            <>
                              {(p.version || p.installedVersion) && (
                                <span className="opacity-40">·</span>
                              )}
                              <span className={p.compatible === false ? 'text-rose-400' : ''}>
                                ≥ {p.minVersion}
                              </span>
                            </>
                          )}
                        </div>
                      </div>
                    </div>

                    {repoUrl && (
                      <HintTooltip
                        content={p.owner && p.repo ? `查看仓库：${p.owner}/${p.repo}` : '查看 GitHub 仓库'}
                      >
                        <a
                          href={repoUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label="查看 GitHub 仓库"
                          className={buttonVariants({ variant: 'outline', size: 'icon-sm' })}
                        >
                          <Link2 className="h-3.5 w-3.5" />
                        </a>
                      </HintTooltip>
                    )}
                  </div>

                  {/* 简介 */}
                  <p
                    title={p.description || '暂无简介'}
                    className="mt-3 line-clamp-2 min-h-[2.4rem] text-xs leading-relaxed text-[var(--prism-muted)]"
                  >
                    {p.description || '暂无简介'}
                  </p>
                </div>

                {/* 底部：类型 + 来源 + 标签 | 卸载 + 安装/更新/重装 */}
                <div className="mt-3.5 flex items-center justify-between gap-2 border-t border-[var(--prism-border)]/75 pt-3">
                  <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                    <Badge variant={meta.badgeVariant}>{meta.label}</Badge>
                    {p.thirdParty && p.sourceName && (
                      <Badge variant="warning" title={`来自第三方源：${p.sourceName}`}>
                        {p.sourceName}
                      </Badge>
                    )}
                    {extraTags.map((tag) => (
                      <Badge key={tag} variant="muted">
                        {tag}
                      </Badge>
                    ))}
                  </div>

                  <div className="flex shrink-0 items-center gap-1.5">
                    {p.installed && (
                      <Button
                        variant="ghost"
                        size="xs"
                        disabled={Boolean(pluginOp)}
                        onClick={() => onDelete(p)}
                        className="text-rose-400 hover:bg-rose-500/12 hover:text-rose-300"
                      >
                        <Trash2 className="h-3 w-3" />
                        卸载
                      </Button>
                    )}
                    {p.owner && p.repo && (
                      <Button
                        variant={p.hasUpdate ? 'warning' : p.installed ? 'outline' : 'primary'}
                        size="xs"
                        disabled={Boolean(pluginOp) || p.compatible === false}
                        onClick={() => {
                          if (p.thirdParty && !p.installed) {
                            setThirdPartyInstallTarget(p)
                            return
                          }
                          onInstall(p)
                        }}
                        className="rounded-full px-3"
                      >
                        {busy && <Loader2 className="h-3 w-3 animate-spin" />}
                        {p.hasUpdate ? '更新' : p.installed ? '重装' : '安装'}
                      </Button>
                    )}
                  </div>
                </div>
              </article>
            )
          })}
        </div>
      )}

      <PluginSourceDialog
        open={sourceDialogOpen}
        onOpenChange={setSourceDialogOpen}
        onSaved={onRefresh}
      />

      {/* 第三方插件首次安装安全确认弹窗 */}
      <Dialog
        open={Boolean(thirdPartyInstallTarget)}
        onOpenChange={(v) => !v && setThirdPartyInstallTarget(null)}
      >
        <DialogContent className="max-w-md">
          <DialogHeader title="安装第三方插件" onClose={() => setThirdPartyInstallTarget(null)} />
          <div className="p-5 text-xs leading-relaxed text-[var(--prism-muted)]">
            「<span className="font-medium text-[var(--prism-text)]">{thirdPartyInstallTarget?.name}</span>」
            来自第三方插件源「
            <span className="font-medium text-[var(--prism-text)]">
              {thirdPartyInstallTarget?.sourceName || '第三方源'}
            </span>
            」。插件具有与 ANI-RSS 相同的系统权限，请确认信任该来源后再继续安装。
          </div>
          <DialogFooter>
            <Button variant="outline" size="sm" onClick={() => setThirdPartyInstallTarget(null)}>
              取消
            </Button>
            <Button
              variant="warning"
              size="sm"
              onClick={() => {
                const target = thirdPartyInstallTarget
                setThirdPartyInstallTarget(null)
                if (target) onInstall(target)
              }}
            >
              确认安装
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
