import { useEffect, useMemo, useState, type ReactNode } from 'react'
import {
  AlertTriangle,
  Check,
  ChevronDown,
  Eye,
  EyeOff,
  Loader2,
  Sparkles,
} from 'lucide-react'
import { toast } from 'sonner'
import type { AppConfig, DownloadPluginMeta, PluginParamField } from '@/types/ani'
import { api } from '@/lib/api'
import { Alert } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { NumberInput } from '@/components/ui/number-input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'
import { TagListEditor } from '@/components/ui/tag-list-editor'
import { Textarea } from '@/components/ui/textarea'

const BUILTIN_TOOL_META: Record<string, { label: string; desc: string }> = {
  qBittorrent: { label: 'qBittorrent', desc: '推荐 · ApiKey 鉴权' },
  Transmission: { label: 'Transmission', desc: '轻量 · 账号密码鉴权' },
  Aria2: { label: 'Aria2', desc: '通用 · RPC 密钥鉴权' },
}

function testPathTemplate(path: string | undefined): boolean {
  if (!path) return true
  return /\$\{[A-Za-z]+\}/.test(path)
}

function normalizeOptions(options: PluginParamField['options']) {
  if (!Array.isArray(options)) return []
  return options.map((opt) => {
    if (typeof opt === 'object' && opt !== null) {
      return {
        label: opt.label ?? String(opt.value ?? ''),
        value: String(opt.value ?? ''),
      }
    }
    return { label: String(opt), value: String(opt) }
  })
}

function SecretField({
  value,
  onChange,
  placeholder,
}: {
  value: string
  onChange: (val: string) => void
  placeholder?: string
}) {
  const [visible, setVisible] = useState(false)
  return (
    <div className="relative">
      <Input
        type={visible ? 'text' : 'password'}
        value={value}
        placeholder={placeholder}
        autoComplete="new-password"
        onChange={(e) => onChange(e.target.value)}
        className="pr-9 font-mono"
      />
      <button
        type="button"
        tabIndex={-1}
        onClick={() => setVisible((v) => !v)}
        aria-label={visible ? '隐藏' : '显示'}
        className="absolute top-1/2 right-2 flex h-6 w-6 -translate-y-1/2 cursor-pointer items-center justify-center rounded-md text-[var(--prism-muted)] hover:text-[var(--prism-text)]"
      >
        {visible ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
      </button>
    </div>
  )
}

function SwitchRow({
  label,
  desc,
  checked,
  disabled = false,
  onChange,
}: {
  label: string
  desc?: string
  checked: boolean
  disabled?: boolean
  onChange: (val: boolean) => void
}) {
  return (
    <div
      onClick={() => !disabled && onChange(!checked)}
      className={`flex items-center justify-between gap-4 rounded-xl border border-[var(--prism-border)] bg-[var(--prism-surface-2)]/45 px-3.5 py-2.5 transition ${
        disabled ? 'pointer-events-none opacity-50' : 'cursor-pointer hover:border-indigo-500/35'
      }`}
    >
      <div className="min-w-0">
        <div className="text-xs font-medium">{label}</div>
        {desc && <div className="mt-0.5 text-[11px] text-[var(--prism-muted)]">{desc}</div>}
      </div>
      <div onClick={(e) => e.stopPropagation()}>
        <Switch checked={checked} disabled={disabled} onCheckedChange={onChange} />
      </div>
    </div>
  )
}

function PanelCard({
  title,
  desc,
  action,
  children,
}: {
  title: string
  desc?: string
  action?: ReactNode
  children: ReactNode
}) {
  return (
    <section className="space-y-4 rounded-2xl border border-[var(--prism-border)] bg-[var(--prism-surface)] p-5">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--prism-border)] pb-3">
        <div>
          <h3 className="text-sm font-semibold">{title}</h3>
          {desc && <p className="mt-0.5 text-xs text-[var(--prism-muted)]">{desc}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  )
}

interface DownloadSettingsPanelProps {
  cfg: AppConfig
  downloadTools: string[]
  downloadPlugins: DownloadPluginMeta[]
  onChange: <K extends keyof AppConfig>(key: K, val: AppConfig[K]) => void
}

export function DownloadSettingsPanel({
  cfg,
  downloadTools,
  downloadPlugins,
  onChange,
}: DownloadSettingsPanelProps) {
  const [testing, setTesting] = useState(false)
  const [testStatus, setTestStatus] = useState<'' | 'success' | 'error'>('')
  const [qbOpen, setQbOpen] = useState(cfg.downloadToolType === 'qBittorrent')

  const pluginMap = useMemo(() => {
    const map: Record<string, DownloadPluginMeta> = {}
    for (const p of downloadPlugins) {
      if (p.id) map[p.id] = p
    }
    return map
  }, [downloadPlugins])

  const toolItems = useMemo(() => {
    const names = downloadTools.length > 0 ? downloadTools : Object.keys(BUILTIN_TOOL_META)
    return names.map((name) => {
      const builtin = BUILTIN_TOOL_META[name]
      if (builtin) {
        return { value: name, label: builtin.label, desc: builtin.desc, plugin: false }
      }
      const meta = pluginMap[name]
      return {
        value: name,
        label: meta?.name || name,
        desc: meta?.description || '扩展插件 · 自定义参数',
        plugin: true,
      }
    })
  }, [downloadTools, pluginMap])

  const currentPlugin = useMemo(() => {
    const type = cfg.downloadToolType
    if (!type || BUILTIN_TOOL_META[type]) return null
    return pluginMap[type] || null
  }, [cfg.downloadToolType, pluginMap])

  const currentPluginFields = useMemo(
    () => (Array.isArray(currentPlugin?.params?.fields) ? currentPlugin.params.fields : []),
    [currentPlugin],
  )

  const usePluginDynamicFields = Boolean(currentPlugin) && currentPluginFields.length > 0

  // 选中带动态参数的外部下载器插件时，自动补全 plugin.json 中声明的默认值
  useEffect(() => {
    if (!usePluginDynamicFields) return
    const existing = cfg.downloadPluginParams || {}
    let changed = false
    const next: Record<string, unknown> = { ...existing }
    for (const field of currentPluginFields) {
      const fallback = field.default !== undefined ? field.default : field.defaultValue
      if (field.key && next[field.key] === undefined && fallback !== undefined) {
        next[field.key] = fallback
        changed = true
      }
    }
    if (changed) {
      onChange('downloadPluginParams', next)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cfg.downloadToolType, usePluginDynamicFields, currentPluginFields])

  const updatePluginParam = (key: string, val: unknown) => {
    onChange('downloadPluginParams', {
      ...(cfg.downloadPluginParams || {}),
      [key]: val,
    })
  }

  const handleTest = async () => {
    setTesting(true)
    setTestStatus('')
    try {
      const res = await api.downloadLoginTest(cfg)
      setTestStatus('success')
      toast.success(res.message || '下载器连接成功')
    } catch {
      setTestStatus('error')
    } finally {
      setTesting(false)
    }
  }

  const toolType = cfg.downloadToolType || 'qBittorrent'
  const showQbApiKeyWarning =
    toolType === 'qBittorrent' && !(cfg.downloadToolPassword || '').startsWith('qbt_')

  return (
    <div className="space-y-5">
      {/* 1. 下载器连接 */}
      <PanelCard
        title="下载器连接"
        desc="选择下载工具并配置访问地址与鉴权凭据"
        action={
          <div className="flex items-center gap-2">
            {testStatus === 'success' && <Badge variant="success">已连通</Badge>}
            {testStatus === 'error' && <Badge variant="danger">连接失败</Badge>}
            <Button variant="secondary" size="sm" disabled={testing} onClick={handleTest}>
              {testing ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Sparkles className="h-3.5 w-3.5 text-indigo-400" />
              )}
              测试连接
            </Button>
          </div>
        }
      >
        {/* 下载器卡片选择器 */}
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {toolItems.map((tool) => {
            const active = toolType === tool.value
            return (
              <button
                key={tool.value}
                type="button"
                onClick={() => {
                  onChange('downloadToolType', tool.value)
                  setTestStatus('')
                }}
                className={`flex cursor-pointer flex-col gap-1 rounded-xl border p-3 text-left transition ${
                  active
                    ? 'border-indigo-500/60 bg-indigo-500/10 ring-1 ring-indigo-500/30'
                    : 'border-[var(--prism-border)] bg-[var(--prism-surface-2)]/40 hover:border-indigo-500/40'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-1.5">
                    <span className="truncate text-xs font-semibold">{tool.label}</span>
                    {tool.plugin && <Badge variant="primary">插件</Badge>}
                  </div>
                  {active && (
                    <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-indigo-500 text-white">
                      <Check className="h-2.5 w-2.5" />
                    </span>
                  )}
                </div>
                <span className="line-clamp-1 text-[11px] text-[var(--prism-muted)]">
                  {tool.desc}
                </span>
              </button>
            )
          })}
        </div>

        {/* 动态插件参数表单 / 内置下载器鉴权表单 */}
        {usePluginDynamicFields ? (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {currentPluginFields.map((field) => {
              const fallback = field.default !== undefined ? field.default : field.defaultValue
              const val = cfg.downloadPluginParams?.[field.key] ?? fallback ?? ''
              const spanFull = field.type === 'textarea' || field.span === 2
              return (
                <div key={field.key} className={spanFull ? 'sm:col-span-2' : ''}>
                  <label className="mb-1 block text-xs font-medium text-[var(--prism-muted)]">
                    {field.label || field.key}
                    {field.required && <span className="ml-0.5 text-rose-400">*</span>}
                  </label>
                  {field.type === 'switch' ? (
                    <SwitchRow
                      label={field.label || field.key}
                      checked={Boolean(val)}
                      onChange={(v) => updatePluginParam(field.key, v)}
                    />
                  ) : field.type === 'number' ? (
                    <NumberInput
                      min={field.min}
                      max={field.max}
                      value={Number(val) || 0}
                      placeholder={field.placeholder}
                      onChange={(v) => updatePluginParam(field.key, v)}
                    />
                  ) : field.type === 'select' ? (
                    <Select
                      value={String(val || '') || undefined}
                      onValueChange={(v) => updatePluginParam(field.key, v)}
                    >
                      <SelectTrigger>
                        <SelectValue placeholder={field.placeholder || '请选择'} />
                      </SelectTrigger>
                      <SelectContent>
                        {normalizeOptions(field.options).map((opt) => (
                          <SelectItem key={opt.value} value={opt.value}>
                            {opt.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  ) : field.type === 'textarea' ? (
                    <Textarea
                      rows={3}
                      value={String(val)}
                      placeholder={field.placeholder}
                      onChange={(e) => updatePluginParam(field.key, e.target.value)}
                      className="font-mono text-xs"
                    />
                  ) : field.type === 'password' ? (
                    <SecretField
                      value={String(val)}
                      placeholder={field.placeholder}
                      onChange={(v) => updatePluginParam(field.key, v)}
                    />
                  ) : (
                    <Input
                      value={String(val)}
                      placeholder={field.placeholder}
                      autoComplete="new-password"
                      onChange={(e) => updatePluginParam(field.key, e.target.value)}
                      className="font-mono"
                    />
                  )}
                  {field.desc && (
                    <p className="mt-1 text-[11px] text-[var(--prism-muted)]/85">{field.desc}</p>
                  )}
                </div>
              )
            })}
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className={toolType === 'qBittorrent' || toolType === 'Aria2' ? '' : 'sm:col-span-2'}>
              <label className="mb-1 block text-xs font-medium text-[var(--prism-muted)]">
                访问地址 (Host)
              </label>
              <Input
                value={cfg.downloadToolHost || ''}
                onChange={(e) => onChange('downloadToolHost', e.target.value)}
                placeholder="http://192.168.1.x:8080"
                autoComplete="new-password"
                className="font-mono"
              />
            </div>

            {toolType === 'qBittorrent' ? (
              <div>
                <label className="mb-1 block text-xs font-medium text-[var(--prism-muted)]">
                  ApiKey
                </label>
                <SecretField
                  value={cfg.downloadToolPassword || ''}
                  placeholder="qbt_xxxx"
                  onChange={(v) => onChange('downloadToolPassword', v)}
                />
              </div>
            ) : toolType === 'Aria2' ? (
              <div>
                <label className="mb-1 block text-xs font-medium text-[var(--prism-muted)]">
                  RPC 密钥
                </label>
                <SecretField
                  value={cfg.downloadToolPassword || ''}
                  placeholder="可留空"
                  onChange={(v) => onChange('downloadToolPassword', v)}
                />
              </div>
            ) : (
              <>
                <div>
                  <label className="mb-1 block text-xs font-medium text-[var(--prism-muted)]">
                    用户名
                  </label>
                  <Input
                    value={cfg.downloadToolUsername || ''}
                    placeholder="username"
                    autoComplete="new-password"
                    onChange={(e) => onChange('downloadToolUsername', e.target.value)}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-[var(--prism-muted)]">
                    {toolType === 'Transmission' ? '密码' : '密码 / Token'}
                  </label>
                  <SecretField
                    value={cfg.downloadToolPassword || ''}
                    placeholder={toolType === 'Transmission' ? 'password' : '密码或 API Token'}
                    onChange={(v) => onChange('downloadToolPassword', v)}
                  />
                </div>
              </>
            )}
          </div>
        )}

        {showQbApiKeyWarning && (
          <Alert variant="warning">
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>ApiKey 未正确配置（qBittorrent ApiKey 应以 qbt_ 开头）</span>
          </Alert>
        )}
      </PanelCard>

      {/* 2. 保存与清理 */}
      <PanelCard title="保存与清理" desc="定义番剧存储路径模板与完成后自动清理规则">
        <div className="grid grid-cols-1 gap-3">
          <div>
            <label className="mb-1 block text-xs font-medium text-[var(--prism-muted)]">
              番剧保存位置模板
            </label>
            <Input
              value={cfg.downloadPathTemplate || ''}
              onChange={(e) => onChange('downloadPathTemplate', e.target.value)}
              placeholder="/Media/番剧/${letter}/${title}/Season ${season}"
              className="font-mono"
            />
            {!testPathTemplate(cfg.downloadPathTemplate) && (
              <Alert variant="warning" className="mt-2">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>保存位置未包含模板变量（如 ${'{title}'}），可能会导致下载位置错误</span>
              </Alert>
            )}
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-[var(--prism-muted)]">
              剧场版 / OVA 保存位置模板
            </label>
            <Input
              value={cfg.ovaDownloadPathTemplate || ''}
              onChange={(e) => onChange('ovaDownloadPathTemplate', e.target.value)}
              placeholder="/Media/动画电影/${letter}/${title}"
              className="font-mono"
            />
            {!testPathTemplate(cfg.ovaDownloadPathTemplate) && (
              <Alert variant="warning" className="mt-2">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>剧场版保存位置未包含模板变量，可能会导致下载位置错误</span>
              </Alert>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          <SwitchRow
            label="自动删除已完成任务"
            desc="清理已完成任务；开启备用 RSS 时支持洗版替换"
            checked={Boolean(cfg.delete)}
            onChange={(v) => onChange('delete', v)}
          />
          <SwitchRow
            label="等待做种完毕再删除"
            desc="需先开启「自动删除已完成任务」"
            checked={Boolean(cfg.awaitStalledUP)}
            disabled={!cfg.delete}
            onChange={(v) => onChange('awaitStalledUP', v)}
          />
          <SwitchRow
            label="仅在主 RSS 更新后删除备用 RSS"
            desc="主 RSS 不会自动删除，仅在其更新后清理备用任务与文件"
            checked={Boolean(cfg.deleteStandbyRSSOnly)}
            disabled={!cfg.delete}
            onChange={(v) => onChange('deleteStandbyRSSOnly', v)}
          />
        </div>
      </PanelCard>

      {/* 3. 任务控制与自定义标签 */}
      <PanelCard title="任务控制与自定义标签" desc="控制重试策略、并发上限、延迟下载与任务标签">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div>
            <label className="mb-1 block text-xs font-medium text-[var(--prism-muted)]">
              失败重试次数（3~100）
            </label>
            <NumberInput
              min={3}
              max={100}
              value={cfg.downloadRetry ?? 3}
              onChange={(v) => onChange('downloadRetry', v)}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-[var(--prism-muted)]">
              同时下载限制（0 为不限）
            </label>
            <NumberInput
              min={0}
              value={cfg.downloadCount ?? 0}
              onChange={(v) => onChange('downloadCount', v)}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-[var(--prism-muted)]">
              延迟下载（分钟）
            </label>
            <NumberInput
              min={0}
              value={Number(cfg.delayedDownload ?? 0)}
              onChange={(v) => onChange('delayedDownload', v)}
            />
          </div>
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-[var(--prism-muted)]">
            自定义种子标签
          </label>
          <TagListEditor
            value={cfg.customTags || []}
            onChange={(tags) => onChange('customTags', tags)}
            tone="neutral"
            placeholder="输入标签后按回车添加…"
            presets={['ani-rss', 'anime', 'bangumi']}
            emptyText="未添加自定义标签"
          />
        </div>
      </PanelCard>

      {/* 4. qBittorrent 进阶设置 */}
      <section className="overflow-hidden rounded-2xl border border-[var(--prism-border)] bg-[var(--prism-surface)]">
        <button
          type="button"
          onClick={() => setQbOpen((v) => !v)}
          className="flex w-full cursor-pointer items-center justify-between gap-2 px-5 py-3.5 text-left transition hover:bg-[var(--prism-surface-2)]/35"
        >
          <div className="flex items-center gap-2">
            <span className="text-sm font-semibold">qBittorrent 进阶设置</span>
            <Badge variant="primary">限速 / 做种 / 布局</Badge>
          </div>
          <ChevronDown
            className={`h-4 w-4 text-[var(--prism-muted)] transition ${qbOpen ? 'rotate-180' : ''}`}
          />
        </button>

        {qbOpen && (
          <div className="space-y-4 border-t border-[var(--prism-border)] p-5">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-[var(--prism-muted)]">
                  下载限速（KiB/s，0 为不限）
                </label>
                <NumberInput
                  min={0}
                  step={100}
                  value={cfg.dlLimit ?? 0}
                  onChange={(v) => onChange('dlLimit', v)}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[var(--prism-muted)]">
                  上传限速（KiB/s，0 为不限）
                </label>
                <NumberInput
                  min={0}
                  step={100}
                  value={cfg.upLimit ?? 0}
                  onChange={(v) => onChange('upLimit', v)}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-[var(--prism-muted)]">
                  分享率（-1 禁用 / -2 全局）
                </label>
                <NumberInput
                  min={-2}
                  value={cfg.ratioLimit ?? -2}
                  onChange={(v) => onChange('ratioLimit', v)}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[var(--prism-muted)]">
                  总做种时长（分钟）
                </label>
                <NumberInput
                  min={-2}
                  value={cfg.seedingTimeLimit ?? -2}
                  onChange={(v) => onChange('seedingTimeLimit', v)}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[var(--prism-muted)]">
                  非活跃时长（分钟）
                </label>
                <NumberInput
                  min={-2}
                  value={Number(cfg.inactiveSeedingTimeLimit ?? -2)}
                  onChange={(v) => onChange('inactiveSeedingTimeLimit', v)}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-[var(--prism-muted)]">
                  内容布局
                </label>
                <Select
                  value={String(cfg.qbContentLayout || 'Original')}
                  onValueChange={(v) => onChange('qbContentLayout', v)}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Original">原始 (Original)</SelectItem>
                    <SelectItem value="Subfolder">创建子文件夹 (Subfolder)</SelectItem>
                    <SelectItem value="NoSubfolder">不创建子文件夹 (NoSubfolder)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <SwitchRow
                label="使用 qBittorrent 临时下载路径"
                desc="下载中写入 qB 临时位置，完成后移至目标目录"
                checked={Boolean(cfg.qbUseDownloadPath)}
                disabled={toolType !== 'qBittorrent'}
                onChange={(v) => onChange('qbUseDownloadPath', v)}
              />
            </div>
          </div>
        )}
      </section>
    </div>
  )
}
