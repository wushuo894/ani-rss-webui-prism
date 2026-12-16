import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import {
  Bell,
  BookOpen,
  CheckCircle2,
  Coffee,
  Copy,
  Cpu,
  Database,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  Filter,
  Globe,
  GripVertical,
  HardDriveDownload,
  Heart,
  Info,
  Loader2,
  Package,
  Pencil,
  Plus,
  Power,
  RefreshCw,
  RotateCw,
  Save,
  Send,
  Shield,
  Sliders,
  Sparkles,
  Star,
  Terminal,
  Trash2,
  Upload,
  UserCheck,
} from 'lucide-react'
import { toast } from 'sonner'
import type { AppConfig, BgmMeInfo, NotificationItem, PluginInfo } from '@/types/ani'
import { api, getBaseUrl, restartAndWait } from '@/lib/api'
import { Alert } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogHeader } from '@/components/ui/dialog'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'
import { Input } from '@/components/ui/input'
import { NumberInput } from '@/components/ui/number-input'
import { Textarea } from '@/components/ui/textarea'
import { TagListEditor } from '@/components/ui/tag-list-editor'
import { HintTooltip } from '@/components/ui/tooltip'
import {
  NOTIFICATION_TYPE_LABEL,
  NotificationEditorDialog,
} from '@/components/NotificationEditorDialog'
import { ProxySettingsPanel } from '@/components/ProxySettingsPanel'

export type SettingsSection =
  | 'general'
  | 'download'
  | 'filter'
  | 'metadata'
  | 'proxy'
  | 'notifications'
  | 'security'
  | 'plugins'
  | 'logs'
  | 'donate'
  | 'about'

interface SettingsPageProps {
  initialSection?: SettingsSection
}

const CONFIG_SECTIONS = new Set<SettingsSection>([
  'general',
  'download',
  'filter',
  'metadata',
  'proxy',
  'notifications',
  'security',
])

function SwitchRow({
  label,
  desc,
  checked,
  onChange,
}: {
  label: string
  desc?: string
  checked: boolean
  onChange: (val: boolean) => void
}) {
  return (
    <div
      onClick={() => onChange(!checked)}
      className="flex cursor-pointer items-center justify-between gap-4 rounded-xl border border-[var(--prism-border)] bg-[var(--prism-surface-2)]/55 px-3.5 py-2.5 transition hover:border-indigo-500/30"
    >
      <div className="min-w-0">
        <div className="text-xs font-medium">{label}</div>
        {desc && <div className="mt-0.5 text-[11px] text-[var(--prism-muted)]">{desc}</div>}
      </div>
      <div onClick={(e) => e.stopPropagation()}>
        <Switch checked={checked} onCheckedChange={onChange} />
      </div>
    </div>
  )
}

function SectionCard({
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

function Field({
  label,
  desc,
  className = '',
  children,
}: {
  label: string
  desc?: string
  className?: string
  children: ReactNode
}) {
  return (
    <div className={className}>
      <label className="mb-1 block text-xs font-medium text-[var(--prism-muted)]">{label}</label>
      {children}
      {desc && <p className="mt-1 text-[11px] text-[var(--prism-muted)]/85">{desc}</p>}
    </div>
  )
}

function SelectBox({
  value,
  onChange,
  options,
  placeholder = '请选择',
}: {
  value: string
  onChange: (value: string) => void
  options: Array<{ value: string; label: string }>
  placeholder?: string
}) {
  return (
    <Select value={value || undefined} onValueChange={onChange}>
      <SelectTrigger>
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent>
        {options.map((opt) => (
          <SelectItem key={opt.value} value={opt.value}>
            {opt.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}

function PasswordBox({
  value,
  onChange,
  placeholder,
  mono = false,
}: {
  value: string
  onChange: (value: string) => void
  placeholder?: string
  mono?: boolean
}) {
  const [visible, setVisible] = useState(false)
  return (
    <div className="relative">
      <Input
        type={visible ? 'text' : 'password'}
        value={value}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
        className={`pr-9 ${mono ? 'font-mono' : ''}`}
      />
      <button
        type="button"
        tabIndex={-1}
        onClick={() => setVisible((v) => !v)}
        className="absolute top-1/2 right-2 flex h-6 w-6 -translate-y-1/2 cursor-pointer items-center justify-center rounded-md text-[var(--prism-muted)] transition hover:text-[var(--prism-text)]"
        aria-label={visible ? '隐藏' : '显示'}
      >
        {visible ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
      </button>
    </div>
  )
}

export function SettingsPage({ initialSection = 'general' }: SettingsPageProps) {
  const queryClient = useQueryClient()
  const [section, setSection] = useState<SettingsSection>(initialSection)
  const [restartingMsg, setRestartingMsg] = useState('')
  const uploadInputRef = useRef<HTMLInputElement | null>(null)
  const backupInputRef = useRef<HTMLInputElement | null>(null)
  const [updatingTrackers, setUpdatingTrackers] = useState(false)
  const [importingBackup, setImportingBackup] = useState(false)
  const [bgmMeOpen, setBgmMeOpen] = useState(false)
  const [bgmMeLoading, setBgmMeLoading] = useState(false)
  const [bgmMe, setBgmMe] = useState<BgmMeInfo | null>(null)
  const [bgmMeError, setBgmMeError] = useState('')

  useEffect(() => {
    setSection(initialSection)
  }, [initialSection])

  // 配置与下载器元信息
  const { data: configData } = useQuery({
    queryKey: ['config'],
    queryFn: async () => (await api.config()).data,
  })
  const { data: downloadTools = [] } = useQuery({
    queryKey: ['downloadTools'],
    queryFn: async () => (await api.downloadTools()).data || [],
  })
  const { data: downloadPlugins = [] } = useQuery({
    queryKey: ['downloadPlugins'],
    queryFn: async () => (await api.downloadPlugins()).data || [],
  })
  const { data: notificationPlugins = [] } = useQuery({
    queryKey: ['notificationPlugins'],
    queryFn: async () => (await api.notificationPlugins()).data || [],
  })

  const [cfg, setCfg] = useState<AppConfig | null>(null)
  const [savingCfg, setSavingCfg] = useState(false)
  const [testingDownload, setTestingDownload] = useState(false)
  const [dragNotifyIdx, setDragNotifyIdx] = useState<number | null>(null)
  const [dragOverNotifyIdx, setDragOverNotifyIdx] = useState<number | null>(null)
  const [notifyDialogOpen, setNotifyDialogOpen] = useState(false)
  const [editingNotifyIdx, setEditingNotifyIdx] = useState<number | null>(null)
  const [editingNotifyItem, setEditingNotifyItem] = useState<NotificationItem | null>(null)
  const [creatingNotify, setCreatingNotify] = useState(false)

  useEffect(() => {
    if (configData) setCfg(structuredClone(configData))
  }, [configData])

  // 插件市场
  const {
    data: pluginSource,
    isLoading: pluginsLoading,
    refetch: refetchPlugins,
  } = useQuery({
    queryKey: ['plugins'],
    queryFn: async () => (await api.plugins(false)).data,
    enabled: section === 'plugins',
  })
  const [pluginOp, setPluginOp] = useState('')
  const [pluginTag, setPluginTag] = useState('all')
  const [pluginSearch, setPluginSearch] = useState('')
  const [needRestart, setNeedRestart] = useState(false)

  // 日志
  const {
    data: logList = [],
    isFetching: logsFetching,
    refetch: refetchLogs,
  } = useQuery({
    queryKey: ['logs'],
    queryFn: async () => (await api.logs()).data || [],
    enabled: section === 'logs',
    refetchInterval: section === 'logs' ? 5000 : false,
  })
  const [logLevel, setLogLevel] = useState<string>('ALL')
  const [logKeyword, setLogKeyword] = useState('')

  // 关于与 JVM
  const { data: aboutInfo } = useQuery({
    queryKey: ['about'],
    queryFn: async () => (await api.about()).data,
    enabled: section === 'about',
  })
  const {
    data: jvmInfo,
    isFetching: jvmFetching,
    refetch: refetchJvm,
  } = useQuery({
    queryKey: ['jvm'],
    queryFn: async () => (await api.jvm()).data,
    enabled: section === 'about',
  })
  const [verifyingDonate, setVerifyingDonate] = useState(false)

  const currentDownloadPlugin = useMemo(
    () => downloadPlugins.find((p) => p.id === cfg?.downloadToolType) || null,
    [downloadPlugins, cfg?.downloadToolType],
  )

  const filteredPlugins = useMemo(() => {
    const q = pluginSearch.trim().toLowerCase()
    const list = pluginSource?.plugins || []
    return list
      .filter((p) => {
        if (pluginTag === '__installed__' && !p.installed) return false
        if (pluginTag !== 'all' && pluginTag !== '__installed__' && !(p.tags || []).includes(pluginTag)) {
          return false
        }
        if (!q) return true
        return `${p.name} ${p.description || ''} ${p.author || ''}`.toLowerCase().includes(q)
      })
      .sort((a, b) => Number(Boolean(b.installed)) - Number(Boolean(a.installed)))
  }, [pluginSource, pluginTag, pluginSearch])

  const filteredLogs = useMemo(() => {
    const q = logKeyword.trim().toLowerCase()
    return [...logList]
      .reverse()
      .filter((l) => {
        if (logLevel !== 'ALL' && l.level !== logLevel) return false
        if (!q) return true
        return `${l.message} ${l.loggerName} ${l.threadName}`.toLowerCase().includes(q)
      })
      .slice(0, 400)
  }, [logList, logLevel, logKeyword])

  const updateCfg = <K extends keyof AppConfig>(key: K, value: AppConfig[K]) => {
    setCfg((prev) => (prev ? { ...prev, [key]: value } : prev))
  }

  const updateDownloadPluginParam = (key: string, value: unknown) => {
    setCfg((prev) =>
      prev
        ? {
            ...prev,
            downloadPluginParams: {
              ...(prev.downloadPluginParams || {}),
              [key]: value,
            },
          }
        : prev,
    )
  }

  const handleSaveConfig = async () => {
    if (!cfg) return
    setSavingCfg(true)
    try {
      await api.setConfig(cfg)
      toast.success('设置已保存')
      queryClient.invalidateQueries({ queryKey: ['config'] })
    } finally {
      setSavingCfg(false)
    }
  }

  const handleUpdateTrackers = async () => {
    if (!cfg) return
    setUpdatingTrackers(true)
    try {
      const res = await api.trackersUpdate(cfg)
      toast.success(res.message || 'Trackers 更新成功')
    } finally {
      setUpdatingTrackers(false)
    }
  }

  const handleExportBackup = () => {
    const a = document.createElement('a')
    a.href = api.exportBackupUrl()
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
  }

  const handleImportBackup = async (file: File) => {
    setImportingBackup(true)
    try {
      const res = await api.importBackup(file)
      toast.success(res.message || '备份导入成功，即将刷新页面…')
      setTimeout(() => {
        window.location.reload()
      }, 1000)
    } finally {
      setImportingBackup(false)
    }
  }

  const handleCheckBgmMe = async () => {
    if (!cfg) return
    setBgmMeOpen(true)
    setBgmMeLoading(true)
    setBgmMe(null)
    setBgmMeError('')
    try {
      const res = await api.meBgm(cfg)
      setBgmMe(res.data || null)
    } catch (e) {
      setBgmMeError(e instanceof Error ? e.message : '获取 Bangumi 授权状态失败')
    } finally {
      setBgmMeLoading(false)
    }
  }

  const handleTestDownload = async () => {
    if (!cfg) return
    setTestingDownload(true)
    try {
      const res = await api.downloadLoginTest(cfg)
      toast.success(res.message || '下载器连接测试成功')
    } finally {
      setTestingDownload(false)
    }
  }

  const handleAddNotification = async () => {
    setCreatingNotify(true)
    try {
      const res = await api.newNotification()
      setEditingNotifyIdx(null)
      setEditingNotifyItem(res.data || { enable: true, notificationType: 'MAIL', retry: 3 })
      setNotifyDialogOpen(true)
    } finally {
      setCreatingNotify(false)
    }
  }

  const handleEditNotification = (item: NotificationItem, idx: number) => {
    setEditingNotifyIdx(idx)
    setEditingNotifyItem(item)
    setNotifyDialogOpen(true)
  }

  const handleSaveNotificationItem = (item: NotificationItem) => {
    const list = [...(cfg?.notificationConfigList || [])]
    if (editingNotifyIdx === null) {
      list.push({ ...item, sort: list.length })
    } else {
      list[editingNotifyIdx] = item
    }
    const normalized = list.map((it, idx) => ({ ...it, sort: idx }))
    updateCfg('notificationConfigList', normalized)
    toast.info('已更新通知列表，记得点击顶部「保存设置」生效')
  }

  const reorderNotification = (fromIdx: number, toIdx: number) => {
    if (fromIdx === toIdx) return
    const list = [...(cfg?.notificationConfigList || [])]
    if (fromIdx < 0 || fromIdx >= list.length || toIdx < 0 || toIdx >= list.length) return
    const [picked] = list.splice(fromIdx, 1)
    list.splice(toIdx, 0, picked)
    updateCfg(
      'notificationConfigList',
      list.map((it, i) => ({ ...it, sort: i })),
    )
  }

  const handleInstallPlugin = async (item: PluginInfo) => {
    setPluginOp(item.filename)
    try {
      await api.installPlugin(item)
      setNeedRestart(true)
      toast.success(`已安装「${item.name}」，重启后生效`)
      refetchPlugins()
    } finally {
      setPluginOp('')
    }
  }

  const handleDeletePlugin = async (item: PluginInfo) => {
    setPluginOp(item.filename)
    try {
      await api.deletePlugin(item.filename)
      setNeedRestart(true)
      toast.success(`已卸载「${item.name}」，重启后生效`)
      refetchPlugins()
    } finally {
      setPluginOp('')
    }
  }

  const handleUpdateAllPlugins = async () => {
    setPluginOp('__all__')
    try {
      const res = await api.updateAllPlugins()
      if ((res.data || []).length > 0) setNeedRestart(true)
      toast.success(res.message || '插件更新完成')
      refetchPlugins()
    } finally {
      setPluginOp('')
    }
  }

  const handleUploadPlugin = async (file: File) => {
    setPluginOp('__upload__')
    try {
      await api.uploadPlugin(file)
      setNeedRestart(true)
      toast.success('插件上传成功，请重启 ANI-RSS 后生效')
      refetchPlugins()
    } finally {
      setPluginOp('')
      if (uploadInputRef.current) uploadInputRef.current.value = ''
    }
  }

  const handleRestart = async () => {
    try {
      await restartAndWait((msg) => setRestartingMsg(msg))
    } catch {
      setRestartingMsg('')
    }
  }

  const copyText = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text)
      toast.success(`已复制${label}`)
    } catch {
      toast.error('复制失败')
    }
  }

  const handleVerifyDonate = async () => {
    const orderNo = String(cfg?.outTradeNo || '').trim()
    if (!orderNo) {
      toast.warning('请输入爱发电订单号')
      return
    }
    setVerifyingDonate(true)
    try {
      const res = await api.verifyNo(orderNo)
      toast.success(res.message || '捐赠激活成功，感谢支持！')
      setCfg((prev) =>
        prev
          ? {
              ...prev,
              outTradeNo: orderNo,
              expirationTime: res.data,
              verifyExpirationTime: true,
              tryOut: false,
            }
          : prev,
      )
      queryClient.invalidateQueries({ queryKey: ['config'] })
    } finally {
      setVerifyingDonate(false)
    }
  }

  const formatBytes = (bytes?: number) => {
    if (!bytes || bytes <= 0) return '0 B'
    const units = ['B', 'KB', 'MB', 'GB']
    let v = bytes
    let i = 0
    while (v >= 1024 && i < units.length - 1) {
      v /= 1024
      i++
    }
    return `${v.toFixed(i === 0 ? 0 : 1)} ${units[i]}`
  }

  const formatUptime = (ms?: number) => {
    if (!ms || ms <= 0) return '-'
    const sec = Math.floor(ms / 1000)
    const d = Math.floor(sec / 86400)
    const h = Math.floor((sec % 86400) / 3600)
    const m = Math.floor((sec % 3600) / 60)
    if (d > 0) return `${d}天 ${h}小时 ${m}分`
    if (h > 0) return `${h}小时 ${m}分`
    return `${m}分钟`
  }

  const formatDateTime = (ts?: number) => {
    if (!ts) return '-'
    return new Date(ts).toLocaleString('zh-CN', { hour12: false })
  }

  const NAV: Array<{ id: SettingsSection; label: string; icon: typeof Sliders }> = [
    { id: 'general', label: '常规与 RSS', icon: Sliders },
    { id: 'download', label: '下载器', icon: HardDriveDownload },
    { id: 'filter', label: '全局过滤', icon: Filter },
    { id: 'metadata', label: '数据源与元数据', icon: Database },
    { id: 'proxy', label: '代理网络', icon: Globe },
    { id: 'notifications', label: '通知渠道', icon: Bell },
    { id: 'security', label: '安全与登录', icon: Shield },
    { id: 'plugins', label: '插件市场', icon: Package },
    { id: 'logs', label: '运行日志', icon: Terminal },
    { id: 'donate', label: '捐赠支持', icon: Heart },
    { id: 'about', label: '关于与服务', icon: Info },
  ]

  const icsUrl = cfg?.apiKey ? `${getBaseUrl()}api/calendar.ics?api-key=${cfg.apiKey}` : ''

  return (
    <div className="flex flex-col gap-5 md:flex-row">
      {restartingMsg && (
        <div className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-3 bg-black/75 backdrop-blur-md">
          <Loader2 className="h-8 w-8 animate-spin text-indigo-400" />
          <div className="text-sm font-medium text-white">{restartingMsg}</div>
        </div>
      )}

      {/* 左侧分组导航 */}
      <aside className="flex shrink-0 gap-1 overflow-x-auto rounded-2xl border border-[var(--prism-border)] bg-[var(--prism-surface)] p-1.5 md:sticky md:top-20 md:h-fit md:w-52 md:flex-col">
        {NAV.map((item) => {
          const Icon = item.icon
          const active = section === item.id
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setSection(item.id)}
              className={`flex shrink-0 cursor-pointer items-center gap-2.5 whitespace-nowrap rounded-xl px-3 py-2 text-xs font-medium transition ${
                active
                  ? 'bg-indigo-500/15 text-indigo-400'
                  : 'text-[var(--prism-muted)] hover:bg-[var(--prism-surface-2)] hover:text-[var(--prism-text)]'
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span>{item.label}</span>
            </button>
          )
        })}
      </aside>

      {/* 右侧内容区 */}
      <div className="min-w-0 flex-1 space-y-4">
        {/* 配置项统一保存条 */}
        {CONFIG_SECTIONS.has(section) && cfg && (
          <div className="flex items-center justify-between gap-3 rounded-2xl border border-[var(--prism-border)] bg-[var(--prism-surface)] px-4 py-3">
            <div className="text-xs text-[var(--prism-muted)]">
              修改配置后点击右侧保存，部分网络/安全设置需重启生效
            </div>
            <button
              type="button"
              disabled={savingCfg}
              onClick={handleSaveConfig}
              className="inline-flex h-8 shrink-0 cursor-pointer items-center gap-1.5 rounded-xl bg-indigo-500 px-4 text-xs font-medium text-white shadow-sm shadow-indigo-500/25 transition hover:bg-indigo-400 disabled:opacity-60"
            >
              {savingCfg ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
              {savingCfg ? '保存中…' : '保存设置'}
            </button>
          </div>
        )}

        {/* 1. 常规与 RSS */}
        {section === 'general' && cfg && (
          <>
            <SectionCard title="RSS 订阅与调度" desc="控制 RSS 自动轮询频率、延迟与并发策略">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <Field label="RSS 刷新间隔（分钟）">
                  <NumberInput
                    min={1}
                    value={cfg.rssSleepMinutes ?? 15}
                    onChange={(v) => updateCfg('rssSleepMinutes', v)}
                  />
                </Field>
                <Field label="RSS 请求超时（秒）">
                  <NumberInput
                    min={5}
                    value={cfg.rssTimeout ?? 20}
                    onChange={(v) => updateCfg('rssTimeout', v)}
                  />
                </Field>
                <Field label="延迟下载（分钟）">
                  <NumberInput
                    min={0}
                    value={cfg.delayedDownload ?? 0}
                    onChange={(v) => updateCfg('delayedDownload', v)}
                  />
                </Field>
                <Field label="同时下载任务上限">
                  <NumberInput
                    min={0}
                    value={cfg.downloadCount ?? 0}
                    onChange={(v) => updateCfg('downloadCount', v)}
                  />
                </Field>
              </div>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <SwitchRow
                  label="启用 RSS 自动追踪"
                  desc="关闭后将停止定时检查新剧集"
                  checked={Boolean(cfg.rss)}
                  onChange={(v) => updateCfg('rss', v)}
                />
                <SwitchRow
                  label="启用备用 RSS"
                  desc="主字幕组缺失集数时自动尝试备用源"
                  checked={Boolean(cfg.standbyRss)}
                  onChange={(v) => updateCfg('standbyRss', v)}
                />
                <div className={!cfg.standbyRss ? 'pointer-events-none opacity-50' : ''}>
                  <SwitchRow
                    label="多字幕组共存模式"
                    desc="同时保留主 RSS 与备用 RSS 的已下载剧集（需先启用备用 RSS）"
                    checked={Boolean(cfg.coexist)}
                    onChange={(v) => updateCfg('coexist', v)}
                  />
                </div>
                <SwitchRow
                  label="完结自动禁用订阅"
                  desc="当已下载集数达到总集数时自动暂停"
                  checked={Boolean(cfg.autoDisabled)}
                  onChange={(v) => updateCfg('autoDisabled', v)}
                />
                <SwitchRow
                  label="仅下载最新一集"
                  desc="新添加订阅时跳过历史剧集"
                  checked={Boolean(cfg.downloadNew)}
                  onChange={(v) => updateCfg('downloadNew', v)}
                />
                <SwitchRow
                  label="自动更新总集数"
                  desc="定时从 Bangumi 同步番剧最新总集数"
                  checked={Boolean(cfg.updateTotalEpisodeNumber)}
                  onChange={(v) => updateCfg('updateTotalEpisodeNumber', v)}
                />
                <SwitchRow
                  label="跳过 5 分钟内新种"
                  desc="避免刚发布且尚无做种者的种子卡死"
                  checked={Boolean(cfg.skip5)}
                  onChange={(v) => updateCfg('skip5', v)}
                />
              </div>
            </SectionCard>

            <SectionCard title="重命名、刮削与系统" desc="文件整理命名模板与运行日志配置">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Field label="重命名模板" className="sm:col-span-2">
                  <Input
                    value={cfg.renameTemplate || ''}
                    onChange={(e) => updateCfg('renameTemplate', e.target.value)}
                    placeholder="${title} S${seasonFormat}E${episodeFormat}"
                    className="font-mono"
                  />
                </Field>
                <Field label="重命名检查间隔（秒）">
                  <NumberInput
                    min={1}
                    value={cfg.renameSleepSeconds ?? 60}
                    onChange={(v) => updateCfg('renameSleepSeconds', v)}
                  />
                </Field>
                <Field label="内存日志保留条数">
                  <NumberInput
                    min={100}
                    step={100}
                    value={cfg.logsMax ?? 2048}
                    onChange={(v) => updateCfg('logsMax', v)}
                  />
                </Field>
              </div>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <SwitchRow
                  label="自动重命名剧集"
                  desc="下载完成后按模板重命名视频与字幕"
                  checked={Boolean(cfg.rename)}
                  onChange={(v) => updateCfg('rename', v)}
                />
                <SwitchRow
                  label="自动刮削媒体元数据"
                  desc="生成 NFO、海报与剧集封面供媒体库识别"
                  checked={Boolean(cfg.scrape)}
                  onChange={(v) => updateCfg('scrape', v)}
                />
                <SwitchRow
                  label="重命名时去除年份"
                  checked={Boolean(cfg.renameDelYear)}
                  onChange={(v) => updateCfg('renameDelYear', v)}
                />
                <SwitchRow
                  label="重命名时去除 TMDB ID"
                  checked={Boolean(cfg.renameDelTmdbId)}
                  onChange={(v) => updateCfg('renameDelTmdbId', v)}
                />
                <SwitchRow
                  label="开启自动配置备份"
                  desc={`保留最近 ${cfg.configBackupDay ?? 7} 天配置快照`}
                  checked={Boolean(cfg.configBackup)}
                  onChange={(v) => updateCfg('configBackup', v)}
                />
                <SwitchRow
                  label="调试日志（DEBUG）"
                  desc="排查问题时开启详细日志输出"
                  checked={Boolean(cfg.debug)}
                  onChange={(v) => updateCfg('debug', v)}
                />
              </div>
            </SectionCard>

            <SectionCard
              title="Tracker 自动更新"
              desc="每行输入一个 Tracker 列表订阅链接（暂不支持 Transmission）"
              action={
                <Button variant="soft" size="sm" disabled={updatingTrackers} onClick={handleUpdateTrackers}>
                  <RefreshCw className={`h-3.5 w-3.5 ${updatingTrackers ? 'animate-spin' : ''}`} />
                  立即更新
                </Button>
              }
            >
              <Textarea
                rows={3}
                value={String(cfg.trackersUpdateUrls || '')}
                onChange={(e) => updateCfg('trackersUpdateUrls', e.target.value)}
                placeholder="https://cf.trackerslist.com/best.txt"
                className="font-mono text-xs"
              />
              <SwitchRow
                label="每天 1:00 自动更新 Trackers"
                desc="定时拉取最新 Tracker 列表并同步至下载器"
                checked={Boolean(cfg.autoTrackersUpdate)}
                onChange={(v) => updateCfg('autoTrackersUpdate', v)}
              />
            </SectionCard>

            <SectionCard
              title="配置备份与恢复"
              desc="定期保存配置快照，或手动导出 / 导入完整 .zip 备份包"
            >
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <SwitchRow
                  label="启用自动配置备份"
                  desc="定期自动保存系统配置快照"
                  checked={Boolean(cfg.configBackup)}
                  onChange={(v) => updateCfg('configBackup', v)}
                />
                <Field label="备份保留天数">
                  <NumberInput
                    min={1}
                    max={365}
                    value={Number(cfg.configBackupDay ?? 7)}
                    onChange={(v) => updateCfg('configBackupDay', v)}
                  />
                </Field>
              </div>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={handleExportBackup}
                  className="flex cursor-pointer items-center gap-3 rounded-xl border border-[var(--prism-border)] bg-[var(--prism-surface-2)]/50 p-3 text-left transition hover:border-indigo-500/45"
                >
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-indigo-500/15 text-indigo-400">
                    <Download className="h-4 w-4" />
                  </span>
                  <div className="min-w-0">
                    <div className="text-xs font-semibold">导出完整备份 (.zip)</div>
                    <div className="mt-0.5 text-[11px] text-[var(--prism-muted)]">
                      包含设置、订阅、下载记录与已安装插件
                    </div>
                  </div>
                </button>
                <input
                  ref={backupInputRef}
                  type="file"
                  accept=".zip,application/zip"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0]
                    if (f) void handleImportBackup(f)
                    e.target.value = ''
                  }}
                />
                <button
                  type="button"
                  disabled={importingBackup}
                  onClick={() => backupInputRef.current?.click()}
                  className="flex cursor-pointer items-center gap-3 rounded-xl border border-rose-500/25 bg-rose-500/8 p-3 text-left transition hover:border-rose-500/45 disabled:opacity-50"
                >
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-rose-500/15 text-rose-400">
                    {importingBackup ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Upload className="h-4 w-4" />
                    )}
                  </span>
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-rose-400">
                      {importingBackup ? '正在导入备份…' : '导入备份 (.zip)'}
                    </div>
                    <div className="mt-0.5 text-[11px] text-[var(--prism-muted)]">
                      将覆盖当前设置、订阅、记录与插件
                    </div>
                  </div>
                </button>
              </div>
            </SectionCard>
          </>
        )}

        {/* 2. 下载器 */}
        {section === 'download' && cfg && (
          <>
            <SectionCard
              title="下载器连接"
              desc="支持内置下载器与已安装的下载器插件"
              action={
                <button
                  type="button"
                  disabled={testingDownload}
                  onClick={handleTestDownload}
                  className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--prism-border)] bg-[var(--prism-surface-2)] px-3 text-xs font-medium transition hover:border-indigo-500/45 disabled:opacity-50"
                >
                  {testingDownload ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Sparkles className="h-3.5 w-3.5 text-indigo-400" />
                  )}
                  测试连接
                </button>
              }
            >
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Field label="下载器类型">
                  <SelectBox
                    value={cfg.downloadToolType || ''}
                    onChange={(v) => updateCfg('downloadToolType', v)}
                    options={downloadTools.map((tool) => ({ value: tool, label: tool }))}
                    placeholder="选择下载器"
                  />
                </Field>
                <Field label="失败重试次数">
                  <NumberInput
                    min={0}
                    value={cfg.downloadRetry ?? 3}
                    onChange={(v) => updateCfg('downloadRetry', v)}
                  />
                </Field>

                {/* 如果是外部下载器插件，动态渲染其 params.fields；否则渲染标准地址/账密 */}
                {currentDownloadPlugin?.params?.fields?.length ? (
                  currentDownloadPlugin.params.fields.map((field) => {
                    const val = cfg.downloadPluginParams?.[field.key] ?? field.defaultValue ?? ''
                    return (
                      <Field
                        key={field.key}
                        label={`${field.label}${field.required ? ' *' : ''}`}
                        desc={field.desc}
                        className={field.type === 'text' ? 'sm:col-span-2' : ''}
                      >
                        {field.type === 'switch' ? (
                          <SwitchRow
                            label={field.label}
                            checked={Boolean(val)}
                            onChange={(v) => updateDownloadPluginParam(field.key, v)}
                          />
                        ) : field.type === 'password' ? (
                          <PasswordBox
                            value={String(val)}
                            placeholder={field.placeholder}
                            mono
                            onChange={(v) => updateDownloadPluginParam(field.key, v)}
                          />
                        ) : field.type === 'number' ? (
                          <NumberInput
                            value={Number(val) || 0}
                            placeholder={field.placeholder}
                            onChange={(v) => updateDownloadPluginParam(field.key, v)}
                          />
                        ) : (
                          <Input
                            type="text"
                            value={String(val)}
                            placeholder={field.placeholder}
                            onChange={(e) => updateDownloadPluginParam(field.key, e.target.value)}
                            className="font-mono"
                          />
                        )}
                      </Field>
                    )
                  })
                ) : (
                  <>
                    <Field label="访问地址 (Host)" className="sm:col-span-2">
                      <Input
                        value={cfg.downloadToolHost || ''}
                        onChange={(e) => updateCfg('downloadToolHost', e.target.value)}
                        placeholder="http://127.0.0.1:8080"
                        className="font-mono"
                      />
                    </Field>
                    <Field label="用户名">
                      <Input
                        value={cfg.downloadToolUsername || ''}
                        onChange={(e) => updateCfg('downloadToolUsername', e.target.value)}
                        
                      />
                    </Field>
                    <Field label="密码 / Token">
                      <PasswordBox
                        value={cfg.downloadToolPassword || ''}
                        onChange={(v) => updateCfg('downloadToolPassword', v)}
                      />
                    </Field>
                  </>
                )}
              </div>
            </SectionCard>

            <SectionCard title="路径模板与做种策略" desc="番剧与剧场版保存位置、标签与限速">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Field label="番剧下载路径模板" className="sm:col-span-2">
                  <Input
                    value={cfg.downloadPathTemplate || ''}
                    onChange={(e) => updateCfg('downloadPathTemplate', e.target.value)}
                    className="font-mono"
                  />
                </Field>
                <Field label="剧场版 / OVA 下载路径模板" className="sm:col-span-2">
                  <Input
                    value={cfg.ovaDownloadPathTemplate || ''}
                    onChange={(e) => updateCfg('ovaDownloadPathTemplate', e.target.value)}
                    className="font-mono"
                  />
                </Field>
                <Field label="自定义种子标签" className="sm:col-span-2">
                  <TagListEditor
                    value={cfg.customTags || []}
                    onChange={(tags) => updateCfg('customTags', tags)}
                    tone="neutral"
                    placeholder="输入标签后按回车添加…"
                    presets={['ani-rss', 'anime', 'bangumi']}
                    emptyText="未添加自定义标签"
                  />
                </Field>
                <Field label="下载限速（KB/s，0 为不限）">
                  <NumberInput
                    min={0}
                    step={100}
                    value={cfg.dlLimit ?? 0}
                    onChange={(v) => updateCfg('dlLimit', v)}
                  />
                </Field>
                <Field label="上传限速（KB/s，0 为不限）">
                  <NumberInput
                    min={0}
                    step={100}
                    value={cfg.upLimit ?? 0}
                    onChange={(v) => updateCfg('upLimit', v)}
                  />
                </Field>
                <Field label="分享率上限（-2 为全局）">
                  <NumberInput
                    min={-2}
                    value={cfg.ratioLimit ?? -2}
                    onChange={(v) => updateCfg('ratioLimit', v)}
                  />
                </Field>
                <Field label="做种时长上限（分钟，-2 为全局）">
                  <NumberInput
                    min={-2}
                    value={cfg.seedingTimeLimit ?? -2}
                    onChange={(v) => updateCfg('seedingTimeLimit', v)}
                  />
                </Field>
                <Field label="非活跃做种时长（分钟，-2 为全局）">
                  <NumberInput
                    min={-2}
                    value={Number(cfg.inactiveSeedingTimeLimit ?? -2)}
                    onChange={(v) => updateCfg('inactiveSeedingTimeLimit', v)}
                  />
                </Field>
                <Field label="qBittorrent 内容布局">
                  <SelectBox
                    value={String(cfg.qbContentLayout || 'Original')}
                    onChange={(v) => updateCfg('qbContentLayout', v)}
                    options={[
                      { value: 'Original', label: '原始布局 (Original)' },
                      { value: 'Subfolder', label: '创建子文件夹 (Subfolder)' },
                      { value: 'NoSubfolder', label: '不创建子文件夹 (NoSubfolder)' },
                    ]}
                  />
                </Field>
              </div>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <SwitchRow
                  label="完成后自动清除任务"
                  desc="自动清理已完成任务；开启备用 RSS 时支持洗版替换"
                  checked={Boolean(cfg.delete)}
                  onChange={(v) => updateCfg('delete', v)}
                />
                <div className={!cfg.delete ? 'pointer-events-none opacity-50' : ''}>
                  <SwitchRow
                    label="等待做种完毕再删除"
                    desc="需先开启「完成后自动清除任务」"
                    checked={Boolean(cfg.awaitStalledUP)}
                    onChange={(v) => updateCfg('awaitStalledUP', v)}
                  />
                </div>
                <div className={!cfg.delete ? 'pointer-events-none opacity-50' : ''}>
                  <SwitchRow
                    label="仅在主 RSS 更新后删除备用 RSS"
                    desc="主 RSS 不会自动删除，仅在其更新后清理备用任务"
                    checked={Boolean(cfg.deleteStandbyRSSOnly)}
                    onChange={(v) => updateCfg('deleteStandbyRSSOnly', v)}
                  />
                </div>
                <div
                  className={
                    cfg.downloadToolType !== 'qBittorrent' ? 'pointer-events-none opacity-50' : ''
                  }
                >
                  <SwitchRow
                    label="使用 qBittorrent 临时下载路径"
                    desc="下载中写入 qB 临时目录，完成后移至目标位置"
                    checked={Boolean(cfg.qbUseDownloadPath)}
                    onChange={(v) => updateCfg('qbUseDownloadPath', v)}
                  />
                </div>
              </div>
            </SectionCard>
          </>
        )}

        {/* 3. 全局过滤与优先 */}
        {section === 'filter' && cfg && (
          <>
            <SectionCard title="全局排除规则" desc="命中任意正则/关键词的种子将被自动跳过">
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <SwitchRow
                  label="启用全局排除"
                  checked={Boolean(cfg.enabledExclude)}
                  onChange={(v) => updateCfg('enabledExclude', v)}
                />
                <SwitchRow
                  label="新订阅默认导入全局排除"
                  checked={Boolean(cfg.importExclude)}
                  onChange={(v) => updateCfg('importExclude', v)}
                />
              </div>
              <Field label="全局排除列表">
                <TagListEditor
                  value={cfg.exclude || []}
                  onChange={(next) => updateCfg('exclude', next)}
                  tone="rose"
                  placeholder="输入排除关键词或正则，按回车添加（支持多行粘贴）…"
                  presets={['720P', '合集', 'BIG5', 'CHT', '繁日', 'HEVC']}
                  emptyText="暂无全局排除规则"
                />
              </Field>
            </SectionCard>

            <SectionCard title="画质 / 字幕优先级关键词" desc="越靠前的关键词优先级越高，支持洗版优先">
              <SwitchRow
                label="启用关键词优先级"
                checked={Boolean(cfg.priorityKeywordsEnable)}
                onChange={(v) => updateCfg('priorityKeywordsEnable', v)}
              />
              <Field label="优先级关键词（支持上下调整顺序）">
                <TagListEditor
                  value={cfg.priorityKeywords || []}
                  onChange={(next) => updateCfg('priorityKeywords', next)}
                  tone="amber"
                  sortable
                  placeholder="输入优先级关键词，按回车添加…"
                  presets={['简日双语', '简中', '1080P', '2160P', 'HEVC', 'CHT']}
                  emptyText="暂无优先级关键词"
                />
              </Field>
            </SectionCard>
          </>
        )}

        {/* 4. 数据源与元数据 */}
        {section === 'metadata' && cfg && (
          <>
            <SectionCard title="TMDB 与刮削源" desc="控制 TMDB 标题匹配、语言与 ID 命名规范">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Field label="Mikan 蜜柑地址">
                  <Input
                    value={cfg.mikanHost || ''}
                    onChange={(e) => updateCfg('mikanHost', e.target.value)}
                    placeholder="https://mikanani.me"
                    className="font-mono"
                  />
                </Field>
                <Field label="TMDB 语言">
                  <SelectBox
                    value={cfg.tmdbLanguage || 'zh-CN'}
                    onChange={(v) => updateCfg('tmdbLanguage', v)}
                    options={[
                      { value: 'zh-CN', label: '简体中文 (zh-CN)' },
                      { value: 'zh-TW', label: '繁體中文 (zh-TW)' },
                      { value: 'ja-JP', label: '日本語 (ja-JP)' },
                      { value: 'en-US', label: 'English (en-US)' },
                    ]}
                  />
                </Field>
                <Field label="TMDB API 地址">
                  <Input
                    value={cfg.tmdbApi || ''}
                    onChange={(e) => updateCfg('tmdbApi', e.target.value)}
                    placeholder="https://api.themoviedb.org"
                    className="font-mono"
                  />
                </Field>
                <Field label="TMDB API Key（可选）">
                  <PasswordBox
                    value={cfg.tmdbApiKey || ''}
                    mono
                    onChange={(v) => updateCfg('tmdbApiKey', v)}
                  />
                </Field>
              </div>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <SwitchRow
                  label="启用 TMDB 标题匹配"
                  checked={Boolean(cfg.tmdb)}
                  onChange={(v) => updateCfg('tmdb', v)}
                />
                <SwitchRow
                  label="文件夹名写入 TMDB ID"
                  desc="例如：标题 [tmdbid=12345]"
                  checked={Boolean(cfg.tmdbId)}
                  onChange={(v) => updateCfg('tmdbId', v)}
                />
                <SwitchRow
                  label="Plex 风格 TMDB ID"
                  desc="使用 {tmdb-12345} 格式"
                  checked={Boolean(cfg.tmdbIdPlexMode)}
                  onChange={(v) => updateCfg('tmdbIdPlexMode', v)}
                />
                <SwitchRow
                  label="优先罗马音标题"
                  checked={Boolean(cfg.tmdbRomaji)}
                  onChange={(v) => updateCfg('tmdbRomaji', v)}
                />
              </div>
            </SectionCard>

            <SectionCard
              title="Bangumi 集成"
              desc="用于同步追番进度、评分与高清封面"
              action={
                <Button variant="soft" size="sm" onClick={handleCheckBgmMe}>
                  <UserCheck className="h-3.5 w-3.5" />
                  查看授权状态
                </Button>
              }
            >
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Field label="Bangumi Access Token" className="sm:col-span-2">
                  <PasswordBox
                    value={cfg.bgmToken || ''}
                    mono
                    placeholder="在 next.bgm.tv/demo/access-token 生成"
                    onChange={(v) => updateCfg('bgmToken', v)}
                  />
                </Field>
                <Field label="封面图清晰度">
                  <SelectBox
                    value={cfg.bgmImageSize || 'large'}
                    onChange={(v) => updateCfg('bgmImageSize', v)}
                    options={[
                      { value: 'large', label: '高清 (large)' },
                      { value: 'common', label: '标准 (common)' },
                      { value: 'medium', label: '中等 (medium)' },
                    ]}
                  />
                </Field>
                <div className="pt-5">
                  <SwitchRow
                    label="优先使用日文原名"
                    checked={Boolean(cfg.bgmJpName)}
                    onChange={(v) => updateCfg('bgmJpName', v)}
                  />
                </div>
              </div>
            </SectionCard>
          </>
        )}

        {/* 5. 代理网络 */}
        {section === 'proxy' && cfg && (
          <ProxySettingsPanel cfg={cfg} onChange={updateCfg} />
        )}

        {/* 6. 通知渠道 */}
        {section === 'notifications' && cfg && (
          <>
            <SectionCard
              title="已配置的通知渠道"
              desc="点击卡片或编辑按钮修改参数与测试推送，拖动卡片可调整执行顺序"
              action={
                <button
                  type="button"
                  disabled={creatingNotify}
                  onClick={handleAddNotification}
                  className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-xl bg-indigo-500 px-3 text-xs font-medium text-white shadow-sm shadow-indigo-500/25 transition hover:bg-indigo-400 disabled:opacity-60"
                >
                  {creatingNotify ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Plus className="h-3.5 w-3.5" />
                  )}
                  添加通知
                </button>
              }
            >
              {!(cfg.notificationConfigList || []).length ? (
                <div className="rounded-xl border border-dashed border-[var(--prism-border)] py-10 text-center text-xs text-[var(--prism-muted)]">
                  尚未配置任何通知渠道，点击右上角「添加通知」开始配置
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  {(cfg.notificationConfigList || []).map((item, idx) => {
                    const displayName =
                      item.notificationType === 'PLUGIN'
                        ? notificationPlugins.find((p) => p.id === item.pluginName)?.name ||
                          item.pluginName ||
                          '外部通知插件'
                        : NOTIFICATION_TYPE_LABEL[String(item.notificationType || '')] ||
                          item.notificationType ||
                          '通知渠道'
                    const isDragging = dragNotifyIdx === idx
                    const isDragOver =
                      dragOverNotifyIdx === idx &&
                      dragNotifyIdx !== null &&
                      dragNotifyIdx !== idx
                    return (
                      <div
                        key={`${item.notificationType}-${item.pluginName || ''}-${idx}`}
                        draggable
                        onDragStart={(e) => {
                          setDragNotifyIdx(idx)
                          e.dataTransfer.effectAllowed = 'move'
                          e.dataTransfer.setData('text/plain', String(idx))
                        }}
                        onDragOver={(e) => {
                          e.preventDefault()
                          e.dataTransfer.dropEffect = 'move'
                          if (dragOverNotifyIdx !== idx) {
                            setDragOverNotifyIdx(idx)
                          }
                        }}
                        onDragLeave={() => {
                          if (dragOverNotifyIdx === idx) {
                            setDragOverNotifyIdx(null)
                          }
                        }}
                        onDrop={(e) => {
                          e.preventDefault()
                          if (dragNotifyIdx !== null) {
                            reorderNotification(dragNotifyIdx, idx)
                          }
                          setDragNotifyIdx(null)
                          setDragOverNotifyIdx(null)
                        }}
                        onDragEnd={() => {
                          setDragNotifyIdx(null)
                          setDragOverNotifyIdx(null)
                        }}
                        onClick={() => handleEditNotification(item, idx)}
                        className={`flex cursor-grab items-center justify-between gap-3 rounded-xl border bg-[var(--prism-surface-2)]/65 p-3 transition active:cursor-grabbing ${
                          isDragOver
                            ? 'border-indigo-500 bg-indigo-500/10 ring-2 ring-indigo-500/35'
                            : 'border-[var(--prism-border)] hover:border-indigo-500/45'
                        } ${isDragging ? 'opacity-45' : ''}`}
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          <GripVertical className="h-4 w-4 shrink-0 text-[var(--prism-muted)]/60" />
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span
                                className={`h-2 w-2 shrink-0 rounded-full ${
                                  item.enable ? 'bg-emerald-400' : 'bg-zinc-500'
                                }`}
                              />
                              <span className="truncate text-xs font-semibold">{displayName}</span>
                            </div>
                            <div className="mt-0.5 truncate text-[11px] text-[var(--prism-muted)]">
                              {item.comment || '无备注'}
                            </div>
                          </div>
                        </div>
                        <div
                          className="flex shrink-0 items-center gap-1"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <HintTooltip content="编辑与测试">
                            <button
                              type="button"
                              onClick={() => handleEditNotification(item, idx)}
                              aria-label="编辑通知"
                              className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg border border-[var(--prism-border)] text-[var(--prism-muted)] hover:text-indigo-400"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                          </HintTooltip>
                          <HintTooltip content="删除渠道">
                            <button
                              type="button"
                              onClick={() => {
                                const next = (cfg.notificationConfigList || [])
                                  .filter((_, i) => i !== idx)
                                  .map((it, i) => ({ ...it, sort: i }))
                                updateCfg('notificationConfigList', next)
                              }}
                              aria-label="删除渠道"
                              className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg border border-rose-500/20 text-rose-400 hover:bg-rose-500/15"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </HintTooltip>
                        </div>
                      </div>
                    )
                  })}
                </div>
              )}
            </SectionCard>

            <SectionCard title="全局通知模板" desc="支持 ${title}、${episode}、${action}、${subgroup} 等变量">
              <Textarea
                rows={6}
                value={cfg.notificationTemplate || ''}
                onChange={(e) => updateCfg('notificationTemplate', e.target.value)}
              />
            </SectionCard>

            <NotificationEditorDialog
              open={notifyDialogOpen}
              isNew={editingNotifyIdx === null}
              initialItem={editingNotifyItem}
              plugins={notificationPlugins}
              onClose={() => setNotifyDialogOpen(false)}
              onSave={handleSaveNotificationItem}
            />
          </>
        )}

        {/* 7. 安全与登录 */}
        {section === 'security' && cfg && (
          <>
            <SectionCard title="账号密码与登录策略" desc="修改管理员登录凭据与会话安全选项">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <Field label="管理员用户名">
                  <Input
                    value={cfg.login?.username || ''}
                    onChange={(e) =>
                      updateCfg('login', { ...(cfg.login || {}), username: e.target.value })
                    }
                    
                  />
                </Field>
                <Field label="管理员密码">
                  <PasswordBox
                    value={cfg.login?.password || ''}
                    onChange={(v) => updateCfg('login', { ...(cfg.login || {}), password: v })}
                  />
                </Field>
                <Field label="登录有效期（小时）">
                  <NumberInput
                    min={1}
                    value={cfg.loginEffectiveHours ?? 72}
                    onChange={(v) => updateCfg('loginEffectiveHours', v)}
                  />
                </Field>
              </div>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <SwitchRow
                  label="仅允许内网访问"
                  desc="开启后将拦截所有公网 IP 请求"
                  checked={Boolean(cfg.innerIP)}
                  onChange={(v) => updateCfg('innerIP', v)}
                />
                <SwitchRow
                  label="校验登录 IP 一致性"
                  checked={Boolean(cfg.verifyLoginIp)}
                  onChange={(v) => updateCfg('verifyLoginIp', v)}
                />
                <SwitchRow
                  label="禁止多端同时登录"
                  checked={Boolean(cfg.multiLoginForbidden)}
                  onChange={(v) => updateCfg('multiLoginForbidden', v)}
                />
                <SwitchRow
                  label="限制登录失败次数"
                  checked={Boolean(cfg.limitLoginAttempts)}
                  onChange={(v) => updateCfg('limitLoginAttempts', v)}
                />
              </div>
            </SectionCard>

            <SectionCard title="IP 白名单与 API 密钥" desc="白名单内 IP 可免密访问；API Key 用于 ICS 日历与外部调用">
              <SwitchRow
                label="启用免密 IP 白名单"
                checked={Boolean(cfg.ipWhitelist)}
                onChange={(v) => updateCfg('ipWhitelist', v)}
              />
              <Field label="IP 白名单规则（每行一条，支持通配符或 CIDR）">
                <Textarea
                  rows={3}
                  value={cfg.ipWhitelistStr || ''}
                  onChange={(e) => updateCfg('ipWhitelistStr', e.target.value)}
                  placeholder="127.0.0.1&#10;192.168.1.*"
                  
                />
              </Field>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Field label="API Key">
                  <div className="flex gap-1.5">
                    <Input
                      value={cfg.apiKey || ''}
                      onChange={(e) => updateCfg('apiKey', e.target.value)}
                      className="font-mono"
                    />
                    <button
                      type="button"
                      onClick={() => cfg.apiKey && copyText(cfg.apiKey, ' API Key')}
                      className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-[var(--prism-border)] bg-[var(--prism-surface-2)] text-[var(--prism-muted)] hover:text-[var(--prism-text)]"
                    >
                      <Copy className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </Field>
                <Field label="ICS 追番日历订阅地址">
                  <div className="flex gap-1.5">
                    <Input readOnly value={icsUrl} className="font-mono opacity-80" />
                    <button
                      type="button"
                      onClick={() => icsUrl && copyText(icsUrl, '日历订阅地址')}
                      className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-[var(--prism-border)] bg-[var(--prism-surface-2)] text-[var(--prism-muted)] hover:text-[var(--prism-text)]"
                    >
                      <Copy className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </Field>
              </div>
            </SectionCard>
          </>
        )}

        {/* 8. 插件市场 */}
        {section === 'plugins' && (
          <div className="space-y-4">
            {needRestart && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-500/35 bg-amber-500/10 px-4 py-3 text-xs">
                <span className="text-amber-300">插件变更需重启 ANI-RSS 后生效</span>
                <button
                  type="button"
                  onClick={handleRestart}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-amber-500 px-3 py-1.5 font-medium text-black hover:bg-amber-400"
                >
                  <RotateCw className="h-3.5 w-3.5" />
                  立即重启
                </button>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[var(--prism-border)] bg-[var(--prism-surface)] p-3">
              <div className="flex flex-wrap items-center gap-1">
                {['all', '__installed__', ...(pluginSource?.tags || [])].map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setPluginTag(t)}
                    className={`cursor-pointer rounded-lg px-2.5 py-1 text-xs font-medium transition ${
                      pluginTag === t
                        ? 'bg-indigo-500 text-white'
                        : 'bg-[var(--prism-surface-2)] text-[var(--prism-muted)] hover:text-[var(--prism-text)]'
                    }`}
                  >
                    {t === 'all' ? '全部' : t === '__installed__' ? '已安装' : t}
                  </button>
                ))}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <div className="w-44 shrink-0">
                  <Input
                    value={pluginSearch}
                    onChange={(e) => setPluginSearch(e.target.value)}
                    placeholder="搜索插件…"
                    className="h-8"
                  />
                </div>
                <input
                  ref={uploadInputRef}
                  type="file"
                  accept=".jar"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0]
                    if (file) handleUploadPlugin(file)
                  }}
                />
                <button
                  type="button"
                  disabled={Boolean(pluginOp)}
                  onClick={() => uploadInputRef.current?.click()}
                  className="inline-flex h-8 shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap rounded-xl border border-[var(--prism-border)] bg-[var(--prism-surface-2)] px-2.5 text-xs font-medium hover:border-indigo-500/45 disabled:opacity-50"
                >
                  <Upload className="h-3.5 w-3.5 shrink-0" />
                  上传 JAR
                </button>
                <button
                  type="button"
                  disabled={Boolean(pluginOp)}
                  onClick={handleUpdateAllPlugins}
                  className="inline-flex h-8 shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap rounded-xl bg-indigo-500/15 px-2.5 text-xs font-medium text-indigo-400 hover:bg-indigo-500/25 disabled:opacity-50"
                >
                  <RefreshCw className={`h-3.5 w-3.5 shrink-0 ${pluginOp === '__all__' ? 'animate-spin' : ''}`} />
                  全部更新
                </button>
              </div>
            </div>

            {pluginsLoading ? (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {[1, 2, 3, 4].map((i) => (
                  <div key={i} className="h-36 animate-pulse rounded-2xl bg-[var(--prism-surface)]" />
                ))}
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {filteredPlugins.map((p) => (
                  <div
                    key={p.filename}
                    className="flex flex-col justify-between rounded-2xl border border-[var(--prism-border)] bg-[var(--prism-surface)] p-4"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="truncate text-sm font-semibold">{p.name}</span>
                            <span className="shrink-0 rounded-md bg-indigo-500/15 px-1.5 py-0.5 text-[10px] font-medium text-indigo-400">
                              {p.type}
                            </span>
                          </div>
                          <div className="mt-0.5 truncate text-[11px] text-[var(--prism-muted)]">
                            @{p.author || 'community'}
                          </div>
                          <div className="mt-0.5 font-mono text-[11px] text-[var(--prism-muted)]">
                            v{p.version}
                            {p.minVersion ? ` · ≥ ${p.minVersion}` : ''}
                          </div>
                        </div>
                        {p.installed && (
                          <span className="shrink-0 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-medium text-emerald-400">
                            已安装
                          </span>
                        )}
                      </div>
                      <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-[var(--prism-muted)]">
                        {p.description || '暂无简介'}
                      </p>
                    </div>

                    <div className="mt-4 flex items-center justify-end gap-2 border-t border-[var(--prism-border)] pt-3">
                      {p.installed && (
                        <button
                          type="button"
                          disabled={Boolean(pluginOp)}
                          onClick={() => handleDeletePlugin(p)}
                          className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-lg border border-rose-500/25 bg-rose-500/10 px-2.5 text-xs text-rose-400 hover:bg-rose-500/20 disabled:opacity-50"
                        >
                          <Trash2 className="h-3 w-3" />
                          卸载
                        </button>
                      )}
                      {p.owner && p.repo && (
                        <button
                          type="button"
                          disabled={Boolean(pluginOp) || p.compatible === false}
                          onClick={() => handleInstallPlugin(p)}
                          className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-lg bg-indigo-500 px-3 text-xs font-medium text-white hover:bg-indigo-400 disabled:opacity-50"
                        >
                          {pluginOp === p.filename ? (
                            <Loader2 className="h-3 w-3 animate-spin" />
                          ) : (
                            <Download className="h-3 w-3" />
                          )}
                          {p.hasUpdate ? '更新' : p.installed ? '重装' : '安装'}
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* 9. 运行日志 */}
        {section === 'logs' && (
          <div className="space-y-3 rounded-2xl border border-[var(--prism-border)] bg-[var(--prism-surface)] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1">
                {['ALL', 'DEBUG', 'INFO', 'WARN', 'ERROR'].map((lv) => (
                  <button
                    key={lv}
                    type="button"
                    onClick={() => setLogLevel(lv)}
                    className={`cursor-pointer rounded-lg px-2.5 py-1 font-mono text-[11px] font-medium transition ${
                      logLevel === lv
                        ? 'bg-indigo-500 text-white'
                        : 'bg-[var(--prism-surface-2)] text-[var(--prism-muted)] hover:text-[var(--prism-text)]'
                    }`}
                  >
                    {lv}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="w-44 shrink-0">
                  <Input
                    value={logKeyword}
                    onChange={(e) => setLogKeyword(e.target.value)}
                    placeholder="过滤日志…"
                    className="h-8"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => refetchLogs()}
                  className="inline-flex h-8 shrink-0 cursor-pointer items-center gap-1 rounded-xl border border-[var(--prism-border)] px-2.5 text-xs text-[var(--prism-muted)] hover:text-[var(--prism-text)]"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${logsFetching ? 'animate-spin' : ''}`} />
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    await api.clearLogs()
                    toast.success('日志已清空')
                    refetchLogs()
                  }}
                  className="inline-flex h-8 shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap rounded-xl border border-rose-500/25 bg-rose-500/10 px-2.5 text-xs text-rose-400 hover:bg-rose-500/20"
                >
                  <Trash2 className="h-3.5 w-3.5 shrink-0" />
                  清空
                </button>
              </div>
            </div>

            <div className="h-[60vh] overflow-y-auto rounded-xl border border-[var(--prism-border)] bg-black/50 p-3 font-mono text-[11px] leading-relaxed">
              {filteredLogs.length === 0 ? (
                <div className="py-12 text-center text-zinc-500">暂无日志记录</div>
              ) : (
                filteredLogs.map((log, i) => {
                  const color =
                    log.level === 'ERROR'
                      ? 'text-rose-400'
                      : log.level === 'WARN'
                        ? 'text-amber-400'
                        : log.level === 'DEBUG'
                          ? 'text-zinc-500'
                          : 'text-sky-400'
                  return (
                    <div key={`${log.ts}-${i}`} className="border-b border-white/5 py-1 break-all">
                      <span className="mr-2 text-zinc-500">
                        {new Date(log.ts).toLocaleTimeString('zh-CN', { hour12: false })}
                      </span>
                      <span className={`mr-2 font-semibold ${color}`}>[{log.level}]</span>
                      <span className="text-zinc-200">{log.message}</span>
                    </div>
                  )
                })
              )}
            </div>
          </div>
        )}

        {/* 10. 捐赠支持 */}
        {section === 'donate' && cfg && (
          <div className="space-y-4">
            <section
              className={`relative overflow-hidden rounded-2xl border p-6 ${
                cfg.verifyExpirationTime && !cfg.tryOut
                  ? 'border-emerald-500/35 bg-gradient-to-br from-emerald-500/12 via-[var(--prism-surface)] to-indigo-500/10'
                  : 'border-[var(--prism-border)] bg-gradient-to-br from-indigo-500/12 via-[var(--prism-surface)] to-fuchsia-500/10'
              }`}
            >
              <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="text-[var(--prism-muted)]">捐赠状态</span>
                    {cfg.tryOut ? (
                      cfg.verifyExpirationTime ? (
                        <span className="rounded-full bg-amber-500/15 px-2.5 py-0.5 font-medium text-amber-400">
                          试用中 · 过期时间 {formatDateTime(cfg.expirationTime)}
                        </span>
                      ) : (
                        <span className="rounded-full bg-rose-500/15 px-2.5 py-0.5 font-medium text-rose-400">
                          试用已过期
                        </span>
                      )
                    ) : cfg.verifyExpirationTime ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-0.5 font-medium text-emerald-400">
                        <Coffee className="h-3 w-3" />
                        已捐赠
                      </span>
                    ) : (
                      <span className="rounded-full bg-[var(--prism-surface-2)] px-2.5 py-0.5 text-[var(--prism-muted)]">
                        未捐赠
                      </span>
                    )}
                  </div>
                  <h2 className="text-lg font-semibold tracking-tight">
                    {cfg.verifyExpirationTime && !cfg.tryOut
                      ? '感谢您的捐赠支持'
                      : '支持 ANI-RSS 持续维护'}
                  </h2>
                  <p className="max-w-xl text-xs leading-relaxed text-[var(--prism-muted)]">
                    {cfg.verifyExpirationTime && !cfg.tryOut
                      ? '您的支持让项目得以持续迭代与优化，所有捐赠专属特性已为您解锁。'
                      : '如果 ANI-RSS 为您的追番体验带来了便利，欢迎通过爱发电请作者喝杯咖啡。'}
                  </p>
                </div>

                <a
                  href="https://ifdian.net/a/wushuo894"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex h-10 shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-gradient-to-r from-violet-500 to-fuchsia-500 px-5 text-xs font-semibold text-white shadow-lg shadow-violet-500/25 transition hover:brightness-110"
                >
                  <Heart className="h-4 w-4 fill-current" />
                  前往爱发电支持
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              </div>
            </section>

            <SectionCard
              title="捐赠后解锁"
              desc={cfg.verifyExpirationTime ? '以下专属特性已生效' : '激活订单号后立即可用'}
            >
              <div className="flex items-center justify-between gap-3 rounded-xl border border-[var(--prism-border)] bg-[var(--prism-surface-2)]/55 p-3.5">
                <div className="flex items-start gap-3">
                  <div
                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                      cfg.verifyExpirationTime
                        ? 'bg-emerald-500/15 text-emerald-400'
                        : 'bg-amber-500/15 text-amber-400'
                    }`}
                  >
                    {cfg.verifyExpirationTime ? (
                      <CheckCircle2 className="h-4 w-4" />
                    ) : (
                      <Star className="h-4 w-4" />
                    )}
                  </div>
                  <div>
                    <div className="text-xs font-semibold">
                      Mikan / AnimeGarden 番剧列表显示评分
                    </div>
                    <div className="mt-0.5 text-[11px] text-[var(--prism-muted)]">
                      在搜索与浏览番剧资源时直接展示 Bangumi 评分，选番更直观
                    </div>
                  </div>
                </div>
                <span
                  className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                    cfg.verifyExpirationTime
                      ? 'bg-emerald-500/15 text-emerald-400'
                      : 'bg-[var(--prism-surface)] text-[var(--prism-muted)]'
                  }`}
                >
                  {cfg.verifyExpirationTime ? '已解锁' : '待解锁'}
                </span>
              </div>
            </SectionCard>

            {!cfg.verifyExpirationTime && (
              <SectionCard
                title="激活捐赠"
                desc="已经捐赠？输入您的爱发电订单号即可验证并解锁"
              >
                <div className="flex flex-col gap-2 sm:flex-row">
                  <Input
                    value={cfg.outTradeNo || ''}
                    onChange={(e) => updateCfg('outTradeNo', e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && handleVerifyDonate()}
                    placeholder="请输入爱发电订单号"
                    className="font-mono"
                  />
                  <button
                    type="button"
                    disabled={verifyingDonate}
                    onClick={handleVerifyDonate}
                    className="inline-flex h-9 shrink-0 cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-xl bg-indigo-500 px-4 text-xs font-medium text-white shadow-sm shadow-indigo-500/25 hover:bg-indigo-400 disabled:opacity-60"
                  >
                    {verifyingDonate ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Sparkles className="h-3.5 w-3.5" />
                    )}
                    验证激活
                  </button>
                </div>
              </SectionCard>
            )}
          </div>
        )}

        {/* 11. 关于与服务 */}
        {section === 'about' && (
          <div className="space-y-4">
            <SectionCard title="ANI-RSS · Prism WebUI" desc="版本状态、社区链接与服务控制">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="rounded-xl border border-[var(--prism-border)] bg-[var(--prism-surface-2)]/60 p-3.5">
                  <div className="text-[11px] text-[var(--prism-muted)]">ANI-RSS 版本</div>
                  <div className="mt-1 font-mono text-base font-semibold">
                    v{aboutInfo?.version || '-'}
                  </div>
                  {aboutInfo?.branch && (
                    <div className="mt-0.5 font-mono text-[10px] text-[var(--prism-muted)]">
                      {aboutInfo.branch}
                      {aboutInfo.commit ? ` · ${String(aboutInfo.commit).slice(0, 7)}` : ''}
                    </div>
                  )}
                </div>
                <div className="rounded-xl border border-[var(--prism-border)] bg-[var(--prism-surface-2)]/60 p-3.5">
                  <div className="text-[11px] text-[var(--prism-muted)]">最新版本</div>
                  <div className="mt-1 font-mono text-base font-semibold text-indigo-400">
                    {aboutInfo?.latest ? `v${aboutInfo.latest}` : '已是最新'}
                  </div>
                  <div className="mt-0.5 text-[10px] text-[var(--prism-muted)]">
                    {aboutInfo?.update ? '发现新版本可升级' : '当前已是最新发行版'}
                  </div>
                </div>
                <div className="rounded-xl border border-[var(--prism-border)] bg-[var(--prism-surface-2)]/60 p-3.5">
                  <div className="text-[11px] text-[var(--prism-muted)]">当前界面插件</div>
                  <div className="mt-1 font-mono text-base font-semibold">Prism v1.0.0</div>
                  <div className="mt-0.5 text-[10px] text-[var(--prism-muted)]">
                    React 19 + Radix UI
                  </div>
                </div>
              </div>

              {/* 官方链接 */}
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                <a
                  href="https://github.com/wushuo894/ani-rss"
                  target="_blank"
                  rel="noreferrer"
                  className="flex items-center justify-between rounded-xl border border-[var(--prism-border)] bg-[var(--prism-surface-2)]/50 px-3.5 py-2.5 text-xs font-medium transition hover:border-indigo-500/45"
                >
                  <span className="flex items-center gap-2">
                    <Globe className="h-4 w-4 text-indigo-400" />
                    GitHub 仓库
                  </span>
                  <ExternalLink className="h-3.5 w-3.5 text-[var(--prism-muted)]" />
                </a>
                <a
                  href="https://docs.wushuo.top"
                  target="_blank"
                  rel="noreferrer"
                  className="flex items-center justify-between rounded-xl border border-[var(--prism-border)] bg-[var(--prism-surface-2)]/50 px-3.5 py-2.5 text-xs font-medium transition hover:border-indigo-500/45"
                >
                  <span className="flex items-center gap-2">
                    <BookOpen className="h-4 w-4 text-emerald-400" />
                    使用文档
                  </span>
                  <ExternalLink className="h-3.5 w-3.5 text-[var(--prism-muted)]" />
                </a>
                <a
                  href="https://t.me/ani_rss"
                  target="_blank"
                  rel="noreferrer"
                  className="flex items-center justify-between rounded-xl border border-[var(--prism-border)] bg-[var(--prism-surface-2)]/50 px-3.5 py-2.5 text-xs font-medium transition hover:border-indigo-500/45"
                >
                  <span className="flex items-center gap-2">
                    <Send className="h-4 w-4 text-sky-400" />
                    Telegram 交流群
                  </span>
                  <ExternalLink className="h-3.5 w-3.5 text-[var(--prism-muted)]" />
                </a>
              </div>

              {/* 服务操作按钮 */}
              <div className="flex flex-wrap gap-2 pt-1">
                {aboutInfo?.update && (
                  <button
                    type="button"
                    onClick={async () => {
                      await api.updateApp()
                      await restartAndWait((msg) => setRestartingMsg(msg))
                    }}
                    className="inline-flex h-9 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-xl bg-emerald-500 px-4 text-xs font-medium text-white hover:bg-emerald-400"
                  >
                    <Download className="h-3.5 w-3.5" />
                    更新至 v{aboutInfo.latest}
                  </button>
                )}
                <button
                  type="button"
                  onClick={async () => {
                    await api.clearCache()
                    toast.success('服务端缓存已清理')
                  }}
                  className="inline-flex h-9 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-xl border border-[var(--prism-border)] bg-[var(--prism-surface-2)] px-4 text-xs font-medium hover:border-indigo-500/45"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  清理缓存
                </button>
                <button
                  type="button"
                  onClick={handleRestart}
                  className="inline-flex h-9 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-xl bg-indigo-500 px-4 text-xs font-medium text-white hover:bg-indigo-400"
                >
                  <RotateCw className="h-3.5 w-3.5" />
                  重启 ANI-RSS
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    await api.stop(2)
                    toast.warning('已发送关闭指令')
                  }}
                  className="inline-flex h-9 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 text-xs font-medium text-rose-400 hover:bg-rose-500/20"
                >
                  <Power className="h-3.5 w-3.5" />
                  关闭服务
                </button>
              </div>
            </SectionCard>

            {/* JVM 与运行环境监控 */}
            <SectionCard
              title="运行环境与 JVM 状态"
              desc="实时查看堆内存、线程数与系统运行信息"
              action={
                <button
                  type="button"
                  disabled={jvmFetching}
                  onClick={() => refetchJvm()}
                  className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--prism-border)] bg-[var(--prism-surface-2)] px-3 text-xs font-medium hover:border-indigo-500/45 disabled:opacity-50"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${jvmFetching ? 'animate-spin' : ''}`} />
                  刷新
                </button>
              }
            >
              {jvmInfo ? (
                <>
                  <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                    {(() => {
                      const heapPct =
                        jvmInfo.heapMax > 0
                          ? Math.min(100, Math.round((jvmInfo.heapUsed / jvmInfo.heapMax) * 100))
                          : 0
                      return (
                        <div className="rounded-xl border border-[var(--prism-border)] bg-[var(--prism-surface-2)]/55 p-3">
                          <div className="flex items-center justify-between text-[11px] text-[var(--prism-muted)]">
                            <span>堆内存</span>
                            <span className="font-mono font-semibold text-indigo-400">{heapPct}%</span>
                          </div>
                          <div className="mt-1 font-mono text-sm font-semibold tabular-nums">
                            {formatBytes(jvmInfo.heapUsed)}
                            <span className="text-[11px] font-normal text-[var(--prism-muted)]">
                              {' '}
                              / {formatBytes(jvmInfo.heapMax)}
                            </span>
                          </div>
                          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-[var(--prism-surface)]">
                            <div
                              className="h-full rounded-full bg-gradient-to-r from-indigo-500 to-cyan-400"
                              style={{ width: `${heapPct}%` }}
                            />
                          </div>
                        </div>
                      )
                    })()}
                    <div className="rounded-xl border border-[var(--prism-border)] bg-[var(--prism-surface-2)]/55 p-3">
                      <div className="text-[11px] text-[var(--prism-muted)]">非堆内存</div>
                      <div className="mt-1 font-mono text-sm font-semibold tabular-nums">
                        {formatBytes(jvmInfo.nonHeapUsed)}
                      </div>
                      <div className="mt-1 font-mono text-[10px] text-[var(--prism-muted)]">
                        已提交 {formatBytes(jvmInfo.nonHeapCommitted)}
                      </div>
                    </div>
                    <div className="rounded-xl border border-[var(--prism-border)] bg-[var(--prism-surface-2)]/55 p-3">
                      <div className="text-[11px] text-[var(--prism-muted)]">活动线程</div>
                      <div className="mt-1 font-mono text-sm font-semibold tabular-nums">
                        {jvmInfo.threadCount}
                      </div>
                      <div className="mt-1 font-mono text-[10px] text-[var(--prism-muted)]">
                        峰值 {jvmInfo.peakThreadCount} · 守护 {jvmInfo.daemonThreadCount}
                      </div>
                    </div>
                    <div className="rounded-xl border border-[var(--prism-border)] bg-[var(--prism-surface-2)]/55 p-3">
                      <div className="text-[11px] text-[var(--prism-muted)]">运行时长</div>
                      <div className="mt-1 font-mono text-sm font-semibold tabular-nums">
                        {formatUptime(jvmInfo.uptime)}
                      </div>
                      <div className="mt-1 truncate font-mono text-[10px] text-[var(--prism-muted)]">
                        {formatDateTime(jvmInfo.startTime)}
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-2.5 text-xs sm:grid-cols-2">
                    <div className="flex items-center justify-between gap-2 rounded-xl border border-[var(--prism-border)] bg-[var(--prism-surface-2)]/35 px-3 py-2">
                      <span className="flex items-center gap-1.5 text-[var(--prism-muted)]">
                        <Cpu className="h-3.5 w-3.5" />
                        JDK 版本
                      </span>
                      <span className="truncate font-mono">
                        {jvmInfo.javaVersion}
                        {jvmInfo.javaVendor ? ` (${jvmInfo.javaVendor})` : ''}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2 rounded-xl border border-[var(--prism-border)] bg-[var(--prism-surface-2)]/35 px-3 py-2">
                      <span className="text-[var(--prism-muted)]">操作系统</span>
                      <span className="truncate font-mono">
                        {jvmInfo.osName} {jvmInfo.osArch} · {jvmInfo.availableProcessors} 核
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2 rounded-xl border border-[var(--prism-border)] bg-[var(--prism-surface-2)]/35 px-3 py-2">
                      <span className="text-[var(--prism-muted)]">JVM 实现</span>
                      <span className="truncate font-mono">{jvmInfo.vmName || '-'}</span>
                    </div>
                    <div className="flex items-center justify-between gap-2 rounded-xl border border-[var(--prism-border)] bg-[var(--prism-surface-2)]/35 px-3 py-2">
                      <span className="text-[var(--prism-muted)]">时区与编码</span>
                      <span className="truncate font-mono">
                        {jvmInfo.timezone || '-'} · {jvmInfo.fileEncoding || '-'}
                      </span>
                    </div>
                  </div>
                </>
              ) : (
                <div className="py-8 text-center text-xs text-[var(--prism-muted)]">
                  正在获取 JVM 运行状态…
                </div>
              )}
            </SectionCard>
          </div>
        )}
      </div>

      {/* Bangumi 授权状态弹窗 */}
      <Dialog open={bgmMeOpen} onOpenChange={(open) => !open && setBgmMeOpen(false)}>
        <DialogContent className="max-w-md">
          <DialogHeader
            title="Bangumi 授权状态"
            description="当前 Access Token 对应的 Bangumi 账号信息与有效期"
            onClose={() => setBgmMeOpen(false)}
          />
          <div className="p-5">
            {bgmMeLoading ? (
              <div className="flex items-center justify-center gap-2 py-10 text-xs text-[var(--prism-muted)]">
                <Loader2 className="h-4 w-4 animate-spin text-indigo-400" />
                正在查询 Bangumi 授权信息…
              </div>
            ) : bgmMeError ? (
              <Alert variant="danger">{bgmMeError}</Alert>
            ) : bgmMe && (bgmMe.username || bgmMe.id) ? (
              <div className="space-y-4">
                <div className="flex items-center gap-3.5 rounded-2xl border border-[var(--prism-border)] bg-[var(--prism-surface-2)]/50 p-3.5">
                  {bgmMe.avatar?.large ? (
                    <img
                      src={bgmMe.avatar.large}
                      alt={bgmMe.nickname || bgmMe.username}
                      className="h-14 w-14 shrink-0 rounded-full border border-white/10 object-cover"
                    />
                  ) : (
                    <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-indigo-500/15 text-indigo-400">
                      <UserCheck className="h-6 w-6" />
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="truncate text-sm font-semibold">
                        {bgmMe.nickname || bgmMe.username || bgmMe.id}
                      </span>
                      {bgmMe.username && bgmMe.nickname !== bgmMe.username && (
                        <span className="font-mono text-[11px] text-[var(--prism-muted)]">
                          @{bgmMe.username}
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 truncate text-xs text-[var(--prism-muted)]">
                      {bgmMe.sign || '暂无个人签名'}
                    </p>
                    {bgmMe.expiresDays !== undefined && (
                      <Badge
                        variant={bgmMe.expiresDays > 3 ? 'success' : 'warning'}
                        className="mt-1.5 rounded-full font-mono"
                      >
                        Token 剩余 {bgmMe.expiresDays} 天
                      </Badge>
                    )}
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2.5 text-xs">
                  <div className="rounded-xl border border-[var(--prism-border)] bg-[var(--prism-surface-2)]/35 p-3">
                    <div className="text-[11px] text-[var(--prism-muted)]">绑定邮箱</div>
                    <div className="mt-1 truncate font-mono">{bgmMe.email || '-'}</div>
                  </div>
                  <div className="rounded-xl border border-[var(--prism-border)] bg-[var(--prism-surface-2)]/35 p-3">
                    <div className="text-[11px] text-[var(--prism-muted)]">注册日期</div>
                    <div className="mt-1 truncate font-mono">{bgmMe.regTime || '-'}</div>
                  </div>
                </div>
                {bgmMe.url && (
                  <a
                    href={bgmMe.url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-xl border border-indigo-500/35 bg-indigo-500/12 text-xs font-medium text-indigo-400 transition hover:bg-indigo-500/20"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    打开 Bangumi 主页
                  </a>
                )}
              </div>
            ) : (
              <div className="py-8 text-center text-xs text-[var(--prism-muted)]">
                未获取到 Bangumi 授权账号信息，请确认已配置 Access Token
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
