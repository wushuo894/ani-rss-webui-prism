import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import {
  Bell,
  BookOpen,
  CheckCircle2,
  ChevronDown,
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
import { changedFields } from '@/lib/utils'
import { getInvalidRssRule } from '@/lib/rss'
import { Alert } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader } from '@/components/ui/dialog'
import pkg from '../../package.json'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Input } from '@/components/ui/input'
import { MarkdownView } from '@/components/ui/markdown-view'
import { NumberInput } from '@/components/ui/number-input'
import { Textarea } from '@/components/ui/textarea'
import { TagListEditor } from '@/components/ui/tag-list-editor'
import { HintTooltip } from '@/components/ui/tooltip'
import {
  NOTIFICATION_TYPE_LABEL,
  NotificationEditorDialog,
} from '@/components/NotificationEditorDialog'
import { ProxySettingsPanel } from '@/components/ProxySettingsPanel'
import { DownloadSettingsPanel } from '@/components/DownloadSettingsPanel'
import { PasskeySettingsCard } from '@/components/PasskeySettingsCard'
import { PluginMarketPanel } from '@/components/PluginMarketPanel'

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

/** 登录名和密码分别比较，保存其他设置时无需回传登录配置。 */
function getConfigChanges(before: AppConfig, after: AppConfig): Partial<AppConfig> {
  const { login: _login, ...changes } = changedFields(before, after)
  const login = changedFields(before.login || {}, after.login || {})
  return Object.keys(login).length > 0 ? { ...changes, login } : changes
}

export function SettingsPage({ initialSection = 'general' }: SettingsPageProps) {
  const queryClient = useQueryClient()
  const [section, setSection] = useState<SettingsSection>(initialSection)
  const [restartingMsg, setRestartingMsg] = useState('')
  const [serviceAction, setServiceAction] = useState(false)
  const backupInputRef = useRef<HTMLInputElement | null>(null)
  const [updatingTrackers, setUpdatingTrackers] = useState(false)
  const [importingBackup, setImportingBackup] = useState(false)
  const [bgmMeOpen, setBgmMeOpen] = useState(false)
  const [bgmMeLoading, setBgmMeLoading] = useState(false)
  const [bgmMe, setBgmMe] = useState<BgmMeInfo | null>(null)
  const [bgmMeError, setBgmMeError] = useState('')
  const [startingBgmOauth, setStartingBgmOauth] = useState(false)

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
  const configBaseline = useRef<AppConfig | null>(null)
  const [savingCfg, setSavingCfg] = useState(false)
  const [dragNotifyIdx, setDragNotifyIdx] = useState<number | null>(null)
  const [dragOverNotifyIdx, setDragOverNotifyIdx] = useState<number | null>(null)
  const [notifyDialogOpen, setNotifyDialogOpen] = useState(false)
  const [editingNotifyIdx, setEditingNotifyIdx] = useState<number | null>(null)
  const [editingNotifyItem, setEditingNotifyItem] = useState<NotificationItem | null>(null)
  const [creatingNotify, setCreatingNotify] = useState(false)

  useEffect(() => {
    if (!configData) return
    const previous = configBaseline.current
    configBaseline.current = configData
    // 后台刷新只补齐最新配置，保留用户手头尚未提交的修改。
    setCfg((draft) => {
      if (!draft || !previous) return configData
      const { login, ...changes } = getConfigChanges(previous, draft)
      return { ...configData, ...changes, login: login ? { ...configData.login, ...login } : configData.login }
    })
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
  const [pluginsRefreshing, setPluginsRefreshing] = useState(false)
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
  const logViewportRef = useRef<HTMLDivElement>(null)
  const followLatestLog = useRef(true)

  // 本地版本与 GitHub 更新分开查询，更新查询失败时仍能显示本地版本。
  const { data: aboutInfo } = useQuery({
    queryKey: ['about'],
    queryFn: async () => (await api.about()).data,
    enabled: section === 'about',
  })
  const {
    data: updateInfo,
    isFetching: updateFetching,
    isError: updateError,
    refetch: refetchUpdate,
  } = useQuery({
    queryKey: ['appUpdate'],
    queryFn: async () => (await api.checkUpdate()).data,
    enabled: section === 'about',
    retry: false,
  })
  const availableUpdate = !updateError && updateInfo?.update ? updateInfo : null
  const gitIdentity = [aboutInfo?.gitInfo?.branch, aboutInfo?.gitInfo?.shortCommitId].filter(Boolean).join(' · ')
  const [updateDialogOpen, setUpdateDialogOpen] = useState(false)
  const [serviceConfirm, setServiceConfirm] = useState<'restart' | 'shutdown' | null>(null)
  const [showJvmArgs, setShowJvmArgs] = useState(false)
  const {
    data: jvmInfo,
    isFetching: jvmFetching,
    refetch: refetchJvm,
  } = useQuery({
    queryKey: ['jvm'],
    queryFn: async () => (await api.jvm()).data,
    enabled: section === 'about',
  })

  const handleCopyDiagnosticInfo = async () => {
    if (!jvmInfo) return
    const heapPct =
      jvmInfo.heapMax > 0 ? Math.min(100, Math.round((jvmInfo.heapUsed / jvmInfo.heapMax) * 100)) : 0
    const gcSummary = (jvmInfo.gcList || [])
      .map((gc) => `${gc.name}(${gc.collectionCount}次/${gc.collectionTime}ms)`)
      .join(', ')
    const lines = [
      `- **ANI-RSS**: v${aboutInfo?.version || '-'}${gitIdentity ? ` (${gitIdentity})` : ''}`,
      `- **JDK**: ${jvmInfo.javaVersion}${jvmInfo.javaVendor ? ` (${jvmInfo.javaVendor})` : ''}`,
      `- **JVM**: ${jvmInfo.vmName || '-'}${jvmInfo.vmVersion ? ` (${jvmInfo.vmVersion})` : ''}`,
      `- **OS**: ${[jvmInfo.osName, jvmInfo.osVersion].filter(Boolean).join(' ')} (${jvmInfo.osArch || '-'}, ${jvmInfo.availableProcessors ?? '-'} cores)`,
      `- **Heap**: ${formatBytes(jvmInfo.heapUsed)} / ${formatBytes(jvmInfo.heapMax)} (${heapPct}%, committed ${formatBytes(jvmInfo.heapCommitted)})`,
      `- **Non-Heap**: ${formatBytes(jvmInfo.nonHeapUsed)} (committed ${formatBytes(jvmInfo.nonHeapCommitted)}${jvmInfo.nonHeapMax > 0 ? `, max ${formatBytes(jvmInfo.nonHeapMax)}` : ''})`,
      `- **Threads**: ${jvmInfo.threadCount} (peak ${jvmInfo.peakThreadCount}, daemon ${jvmInfo.daemonThreadCount})`,
      `- **Uptime**: ${formatUptime(jvmInfo.uptime)}`,
      gcSummary ? `- **GC**: ${gcSummary}` : '',
    ]
      .filter(Boolean)
      .join('\n')
    try {
      await navigator.clipboard.writeText(lines)
      toast.success('已复制诊断信息')
    } catch {
      toast.error('复制失败，请检查浏览器剪贴板权限')
    }
  }
  const [verifyingDonate, setVerifyingDonate] = useState(false)

  const filteredLogs = useMemo(() => {
    const q = logKeyword.trim().toLowerCase()
    // 沿用内置 WebUI 的写入顺序，保留最近的匹配日志，让新日志出现在底部。
    return logList
      .filter((l) => {
        if (logLevel !== 'ALL' && l.level !== logLevel) return false
        if (!q) return true
        return `${l.message} ${l.loggerName} ${l.threadName}`.toLowerCase().includes(q)
      })
      .slice(-400)
  }, [logList, logLevel, logKeyword])

  // 进入日志页时定位到最新记录，浏览历史时保留滚动位置。
  useLayoutEffect(() => {
    const viewport = logViewportRef.current
    if (section !== 'logs' || !filteredLogs.length) {
      followLatestLog.current = true
    }
    if (viewport && followLatestLog.current) {
      viewport.scrollTop = viewport.scrollHeight
    }
  }, [section, filteredLogs])

  const updateCfg = <K extends keyof AppConfig>(key: K, value: AppConfig[K]) => {
    setCfg((prev) => (prev ? { ...prev, [key]: value } : prev))
  }

  /** 只发送本次修改，避免回写后台自动更新的 OAuth 凭据等配置。 */
  const handleSaveConfig = async () => {
    if (!cfg || !configBaseline.current || savingCfg) return
    const changes = getConfigChanges(configBaseline.current, cfg)
    delete changes.outTradeNo
    if (Object.keys(changes).length === 0) return
    const invalid = getInvalidRssRule(changes.exclude || [])
    if (invalid !== undefined) {
      toast.warning(`全局排除规则语法有误：${invalid}`)
      return
    }
    setSavingCfg(true)
    try {
      const currentUsername = configBaseline.current.login?.username || cfg.login?.username || ''
      await api.setConfig({
        ...changes,
        login: changes.login ?? { username: currentUsername, password: '' },
      })
      const { login, ...saved } = changes
      const baseline = configBaseline.current
      configBaseline.current = {
        ...baseline,
        ...saved,
        login: login ? { ...baseline.login, ...login, password: '' } : baseline.login,
      }
      // 只清掉这次已经提交的密码，保留请求期间继续输入的值。
      setCfg((prev) => prev?.login && login?.password && prev.login.password === login.password
        ? { ...prev, login: { ...prev.login, password: '' } }
        : prev)
      toast.success('设置已保存')
      await queryClient.invalidateQueries({ queryKey: ['config'] })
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
    setBgmMeOpen(true)
    setBgmMeLoading(true)
    setBgmMe(null)
    setBgmMeError('')
    try {
      const res = await api.meBgm()
      setBgmMe(res.data || null)
    } catch (e) {
      setBgmMeError(e instanceof Error ? e.message : '获取 Bangumi 授权状态失败')
    } finally {
      setBgmMeLoading(false)
    }
  }

  /** 先保存 Bangumi OAuth 配置，再打开官方授权页 */
  const handleStartBgmOauth = async () => {
    if (!cfg) return
    const appId = (cfg.bgmAppID || '').trim()
    const appSecret = (cfg.bgmAppSecret || '').trim()
    const redirectUri = (cfg.bgmRedirectUri || '').trim() || `${getBaseUrl()}bgm-oauth-callback`
    if (!appId || !appSecret) {
      toast.warning('请先填写 App ID 与 App Secret')
      return
    }
    setStartingBgmOauth(true)
    try {
      const currentUsername = configBaseline.current?.login?.username || cfg.login?.username || ''
      const nextPatch: Partial<AppConfig> = {
        bgmApi: cfg.bgmApi,
        bgmTokenType: 'AUTO',
        bgmAppID: appId,
        bgmAppSecret: appSecret,
        bgmRedirectUri: redirectUri,
      }
      await api.setConfig({
        ...nextPatch,
        login: { username: currentUsername, password: '' },
      })
      if (!cfg.bgmRedirectUri) {
        updateCfg('bgmRedirectUri', redirectUri)
      }
      if (configBaseline.current) {
        configBaseline.current = { ...configBaseline.current, ...nextPatch }
      }
      const url = `https://bgm.tv/oauth/authorize?client_id=${encodeURIComponent(appId)}&response_type=code&redirect_uri=${encodeURI(redirectUri)}`
      window.open(url, '_blank', 'noopener,noreferrer')
      toast.info('已打开 Bangumi 授权页面，完成授权后可点击「查看授权状态」确认')
    } finally {
      setStartingBgmOauth(false)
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

  const handleRefreshPlugins = async () => {
    if (pluginsRefreshing) return
    setPluginsRefreshing(true)
    try {
      const res = await api.plugins(true)
      queryClient.setQueryData(['plugins'], res.data)
      toast.success('插件源已刷新')
    } finally {
      setPluginsRefreshing(false)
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
    }
  }

  /** 更新由后端触发重启，失败消息虽带成功码也要停止等待。 */
  const handleRestart = async (update = false) => {
    if (serviceAction) return
    setServiceAction(true)
    if (update) {
      setUpdateDialogOpen(false)
      setRestartingMsg('正在下载并安装更新，请稍候…')
    } else {
      setRestartingMsg('正在发送重启指令…')
    }
    try {
      await restartAndWait(setRestartingMsg, update ? async () => {
        const result = await api.updateApp()
        if (result.message?.startsWith('更新失败')) {
          toast.error(result.message)
          return false
        }
        return true
      } : undefined)
    } catch {
      // 错误提示由 api 层统一弹出
    } finally {
      setRestartingMsg('')
      setServiceAction(false)
    }
  }

  const handleShutdown = async () => {
    if (serviceAction) return
    setServiceAction(true)
    try {
      await api.shutdown()
      toast.warning('已发送关闭指令，服务将在 3 秒后停止')
    } catch {
      // 错误提示由 api 层统一弹出
    } finally {
      setServiceAction(false)
      setServiceConfirm(null)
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

  /** 激活成功后读取后端保存的到期时间。 */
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
      await queryClient.invalidateQueries({ queryKey: ['config'] })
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
              <Field label="重命名模板">
                <Input
                  value={cfg.renameTemplate || ''}
                  onChange={(e) => updateCfg('renameTemplate', e.target.value)}
                  placeholder="${title} S${seasonFormat}E${episodeFormat}"
                  className="font-mono"
                />
              </Field>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <Field label="重命名检查间隔（秒）">
                  <NumberInput
                    min={1}
                    value={cfg.renameSleepSeconds ?? 60}
                    onChange={(v) => updateCfg('renameSleepSeconds', v)}
                  />
                </Field>
                <Field label="最大文件名长度（字节）" desc="UTF-8 字节上限，不含扩展名，0 不限">
                  <NumberInput
                    min={0}
                    value={cfg.maxFileNameBytes ?? 240}
                    onChange={(v) => updateCfg('maxFileNameBytes', v)}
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
          <DownloadSettingsPanel
            cfg={cfg}
            downloadTools={downloadTools}
            downloadPlugins={downloadPlugins}
            onChange={updateCfg}
          />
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
                    regex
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
              {/* 接口地址与授权方式 */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Field label="Bangumi API 地址">
                  <Input
                    value={cfg.bgmApi || ''}
                    onChange={(e) => updateCfg('bgmApi', e.target.value)}
                    placeholder="https://api.bgm.tv"
                    className="font-mono"
                  />
                </Field>
                <Field label="Token 获取方式">
                  <Tabs
                    value={cfg.bgmTokenType === 'AUTO' ? 'AUTO' : 'INPUT'}
                    onValueChange={(v) => {
                      updateCfg('bgmTokenType', v)
                      if (v === 'AUTO' && !cfg.bgmRedirectUri) {
                        updateCfg('bgmRedirectUri', `${getBaseUrl()}bgm-oauth-callback`)
                      }
                    }}
                  >
                    <TabsList className="grid h-9 w-full grid-cols-2 items-stretch">
                      <TabsTrigger value="INPUT" className="h-full py-0">手动输入</TabsTrigger>
                      <TabsTrigger value="AUTO" className="h-full py-0">自动获取 (OAuth)</TabsTrigger>
                    </TabsList>
                  </Tabs>
                </Field>
              </div>

              {/* 手动输入 Access Token */}
              {(cfg.bgmTokenType || 'INPUT') !== 'AUTO' ? (
                <div className="rounded-xl border border-[var(--prism-border)] bg-[var(--prism-surface-2)]/40 p-3.5">
                  <Field label="Bangumi Access Token">
                    <PasswordBox
                      value={cfg.bgmToken || ''}
                      mono
                      placeholder="ABCDEFGHIJKLMNOPQRS"
                      onChange={(v) => updateCfg('bgmToken', v)}
                    />
                    <p className="mt-1.5 text-[11px] text-[var(--prism-muted)]">
                      你可以在{' '}
                      <a
                        href="https://next.bgm.tv/demo/access-token"
                        target="_blank"
                        rel="noreferrer"
                        className="text-indigo-400 underline-offset-2 hover:underline"
                      >
                        next.bgm.tv/demo/access-token
                      </a>{' '}
                      生成一个 Access Token
                    </p>
                  </Field>
                </div>
              ) : (
                /* OAuth 自动授权（支持 Token 自动续期） */
                <div className="space-y-3 rounded-xl border border-[var(--prism-border)] bg-[var(--prism-surface-2)]/40 p-3.5">
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <Field label="App ID">
                      <Input
                        value={cfg.bgmAppID || ''}
                        onChange={(e) => updateCfg('bgmAppID', e.target.value)}
                        placeholder="bgm123456789"
                        className="font-mono"
                      />
                    </Field>
                    <Field label="App Secret">
                      <PasswordBox
                        value={cfg.bgmAppSecret || ''}
                        mono
                        placeholder="abcdefghijklm"
                        onChange={(v) => updateCfg('bgmAppSecret', v)}
                      />
                    </Field>
                    <Field label="回调地址" className="sm:col-span-2">
                      <div className="flex gap-2">
                        <Input
                          value={cfg.bgmRedirectUri || `${getBaseUrl()}bgm-oauth-callback`}
                          onChange={(e) => updateCfg('bgmRedirectUri', e.target.value)}
                          placeholder={`${getBaseUrl()}bgm-oauth-callback`}
                          className="font-mono"
                        />
                        <HintTooltip content="重置为当前站点回调地址">
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => updateCfg('bgmRedirectUri', `${getBaseUrl()}bgm-oauth-callback`)}
                            className="h-9 shrink-0"
                          >
                            <RefreshCw className="h-3.5 w-3.5" />
                            重置
                          </Button>
                        </HintTooltip>
                      </div>
                    </Field>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--prism-border)]/70 pt-3">
                    <p className="text-[11px] text-[var(--prism-muted)]">
                      自动获取可实现 Token 自动续期，请先前往{' '}
                      <a
                        href="https://bgm.tv/dev/app"
                        target="_blank"
                        rel="noreferrer"
                        className="text-indigo-400 underline-offset-2 hover:underline"
                      >
                        Bangumi 开发者平台
                      </a>{' '}
                      创建应用
                    </p>
                    <Button
                      variant="primary"
                      size="sm"
                      disabled={startingBgmOauth || !cfg.bgmAppID?.trim() || !cfg.bgmAppSecret?.trim()}
                      onClick={handleStartBgmOauth}
                    >
                      {startingBgmOauth ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <ExternalLink className="h-3.5 w-3.5" />
                      )}
                      获取授权
                    </Button>
                  </div>
                </div>
              )}

              {/* 封面清晰度与日文原名 */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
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
                <div className="sm:pt-5">
                  <SwitchRow
                    label="优先使用日文原名"
                    checked={Boolean(cfg.bgmJpName)}
                    onChange={(v) => updateCfg('bgmJpName', v)}
                  />
                </div>
              </div>

              {/* Emby/Jellyfin 自动点格子提示条 */}
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--prism-border)] bg-[var(--prism-surface-2)]/40 px-3.5 py-2.5 text-[11px] text-[var(--prism-muted)]">
                <span>配置 Bangumi Token 后，可在 Emby / Jellyfin 观影时自动同步观看进度</span>
                <a
                  href="https://docs.wushuo.top/config/basic/other#emby-webhook"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex shrink-0 items-center gap-1 font-medium text-indigo-400 hover:underline"
                >
                  支持自动点格子
                  <ExternalLink className="h-3 w-3" />
                </a>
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

            <SectionCard title="IP 白名单" desc="白名单内 IP 可免密访问管理界面">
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
            </SectionCard>

            <PasskeySettingsCard />

            <SectionCard title="API 与日历订阅" desc="用于外部接口调用及在日历应用中订阅 ICS 追番日程">
              <div className="space-y-3">
                <Field label="API Key" desc="留空将禁用基于 API Key 的免登录接口与 ICS 订阅">
                  <div className="flex gap-2">
                    <Input
                      value={cfg.apiKey || ''}
                      onChange={(e) => updateCfg('apiKey', e.target.value)}
                      placeholder="输入或粘贴自定义 API Key"
                      className="font-mono"
                    />
                    <HintTooltip content="复制 API Key">
                      <Button
                        type="button"
                        variant="outline"
                        size="icon"
                        disabled={!cfg.apiKey}
                        onClick={() => cfg.apiKey && copyText(cfg.apiKey, ' API Key')}
                        aria-label="复制 API Key"
                      >
                        <Copy className="h-3.5 w-3.5" />
                      </Button>
                    </HintTooltip>
                  </div>
                </Field>
                <Field label="ICS 追番日历订阅地址" desc="可添加至 Apple 日历、Google Calendar、Outlook 等支持 ICS 订阅的应用">
                  <div className="flex gap-2">
                    <Input
                      readOnly
                      value={icsUrl}
                      placeholder="请先配置 API Key"
                      className="font-mono opacity-85"
                    />
                    <HintTooltip content="复制日历订阅地址">
                      <Button
                        type="button"
                        variant="outline"
                        size="icon"
                        disabled={!icsUrl}
                        onClick={() => icsUrl && copyText(icsUrl, '日历订阅地址')}
                        aria-label="复制日历订阅地址"
                      >
                        <Copy className="h-3.5 w-3.5" />
                      </Button>
                    </HintTooltip>
                  </div>
                </Field>
              </div>
            </SectionCard>
          </>
        )}

        {/* 8. 插件市场 */}
        {section === 'plugins' && (
          <PluginMarketPanel
            pluginSource={pluginSource}
            loading={pluginsLoading}
            refreshing={pluginsRefreshing}
            pluginOp={pluginOp}
            needRestart={needRestart}
            serviceAction={serviceAction}
            onInstall={handleInstallPlugin}
            onDelete={handleDeletePlugin}
            onUpdateAll={handleUpdateAllPlugins}
            onUpload={handleUploadPlugin}
            onRefresh={handleRefreshPlugins}
            onRestart={() => handleRestart()}
          />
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

            <div
              ref={logViewportRef}
              onScroll={({ currentTarget }) => {
                const { scrollHeight, scrollTop, clientHeight } = currentTarget
                followLatestLog.current = scrollHeight - scrollTop - clientHeight < 64
              }}
              className="h-[60vh] overflow-y-auto rounded-xl border border-[var(--prism-border)] bg-black/50 p-3 font-mono text-[11px] leading-relaxed"
            >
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
                    <div key={`${log.ts}-${i}`} className="border-b border-white/5 py-1.5 break-words">
                      <span className="mr-2 text-zinc-500">
                        {new Date(log.ts).toLocaleTimeString('zh-CN', { hour12: false })}
                      </span>
                      <span className={`mr-2 font-semibold ${color}`}>[{log.level}]</span>
                      <span className="whitespace-pre-wrap text-zinc-200">{log.message}</span>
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
                  {gitIdentity && (
                    <div className="mt-0.5 font-mono text-[10px] text-[var(--prism-muted)]">
                      {gitIdentity}
                    </div>
                  )}
                </div>
                <div className="rounded-xl border border-[var(--prism-border)] bg-[var(--prism-surface-2)]/60 p-3.5">
                  <div className="text-[11px] text-[var(--prism-muted)]">最新版本</div>
                  <div className="mt-1 font-mono text-base font-semibold text-indigo-400">
                    {updateFetching ? '正在检查…' : updateError ? '检查更新失败' : updateInfo?.latest ? `v${updateInfo.latest}` : '—'}
                  </div>
                  <div className="mt-0.5 text-[10px] text-[var(--prism-muted)]">
                    {!updateFetching && !updateError && updateInfo && (availableUpdate ? '发现新版本可升级' : '当前没有可用更新')}
                  </div>
                </div>
                <div className="rounded-xl border border-[var(--prism-border)] bg-[var(--prism-surface-2)]/60 p-3.5">
                  <div className="text-[11px] text-[var(--prism-muted)]">当前界面插件</div>
                  <div className="mt-1 font-mono text-base font-semibold">Prism v{pkg.version}</div>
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
                <Button
                  variant={availableUpdate ? 'success' : 'secondary'}
                  size="md"
                  disabled={serviceAction}
                  onClick={() => setUpdateDialogOpen(true)}
                >
                  {updateFetching ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Download className="h-3.5 w-3.5" />
                  )}
                  {availableUpdate ? `发现新版本 v${availableUpdate.latest}` : '版本更新'}
                </Button>
                <Button
                  variant="secondary"
                  size="md"
                  disabled={serviceAction}
                  onClick={async () => {
                    await api.clearCache()
                    toast.success('服务端缓存已清理')
                  }}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  清理缓存
                </Button>
                <Button
                  variant="warning-soft"
                  size="md"
                  disabled={serviceAction}
                  onClick={() => setServiceConfirm('restart')}
                >
                  <RotateCw className="h-3.5 w-3.5" />
                  重启 ANI-RSS
                </Button>
                <Button
                  variant="danger"
                  size="md"
                  disabled={serviceAction}
                  onClick={() => setServiceConfirm('shutdown')}
                >
                  <Power className="h-3.5 w-3.5" />
                  关闭服务
                </Button>
              </div>
            </SectionCard>

            {/* 版本更新弹窗 */}
            <Dialog open={updateDialogOpen} onOpenChange={(o) => !o && setUpdateDialogOpen(false)}>
              <DialogContent className="max-w-lg">
                <DialogHeader
                  title="版本更新"
                  description={
                    availableUpdate
                      ? `发现新版本 v${availableUpdate.latest}，支持一键在线下载升级`
                      : '查看当前版本状态与发行说明'
                  }
                />
                <div className="space-y-3 px-5 py-4 text-xs">
                  {updateFetching ? (
                    <p className="py-4 text-center text-[var(--prism-muted)]">正在检查更新…</p>
                  ) : updateError ? (
                    <p className="py-4 text-center text-[var(--prism-muted)]">检查更新失败，请重试。</p>
                  ) : availableUpdate ? (
                    <>
                      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3.5">
                        <div className="flex items-center gap-2 font-mono text-sm font-semibold">
                          <span className="text-[var(--prism-muted)]">v{aboutInfo?.version || '-'}</span>
                          <span className="text-[var(--prism-muted)]">→</span>
                          <a
                            href={`https://github.com/wushuo894/ani-rss/releases/tag/v${availableUpdate.latest}`}
                            target="_blank"
                            rel="noreferrer"
                            className="text-emerald-400 hover:underline"
                          >
                            v{availableUpdate.latest}
                          </a>
                          <Badge variant="success">NEW</Badge>
                        </div>
                        <div className="flex items-center gap-2 font-mono text-[11px] text-[var(--prism-muted)]">
                          {availableUpdate.date && <span>{availableUpdate.date}</span>}
                          {availableUpdate.formatSize && <span>{availableUpdate.formatSize}</span>}
                        </div>
                      </div>

                      {availableUpdate.markdownBody && (
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between text-[11px] text-[var(--prism-muted)]">
                            <span>更新内容</span>
                            <a
                              href={`https://github.com/wushuo894/ani-rss/releases/tag/v${availableUpdate.latest}`}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 text-indigo-400 hover:underline"
                            >
                              GitHub Release
                              <ExternalLink className="h-3 w-3" />
                            </a>
                          </div>
                          <div className="max-h-72 overflow-y-auto rounded-xl border border-[var(--prism-border)] bg-[var(--prism-surface-2)]/60 p-3.5">
                            <MarkdownView content={availableUpdate.markdownBody} />
                          </div>
                        </div>
                      )}
                    </>
                  ) : (
                    <div className="flex flex-col items-center gap-2 rounded-xl border border-[var(--prism-border)] bg-[var(--prism-surface-2)]/40 py-8 text-center">
                      <CheckCircle2 className="h-8 w-8 text-emerald-400" />
                      <div className="text-sm font-semibold">当前没有可用更新</div>
                      <div className="font-mono text-[11px] text-[var(--prism-muted)]">
                        v{aboutInfo?.version || '-'}
                      </div>
                    </div>
                  )}
                </div>
                <DialogFooter>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={updateFetching}
                    onClick={async () => {
                      const res = await refetchUpdate()
                      if (res.isError) return
                      if (res.data?.update) {
                        toast.success(`发现新版本 v${res.data.latest}`)
                      } else {
                        toast.info('当前没有可用更新')
                      }
                    }}
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${updateFetching ? 'animate-spin' : ''}`} />
                    重新检查
                  </Button>
                  {availableUpdate && !updateFetching ? (
                    <Button
                      variant="primary"
                      size="sm"
                      disabled={serviceAction}
                      onClick={() => handleRestart(true)}
                    >
                      <Download className="h-3.5 w-3.5" />
                      立即更新至 v{availableUpdate.latest}
                    </Button>
                  ) : (
                    <Button variant="primary" size="sm" onClick={() => setUpdateDialogOpen(false)}>
                      关闭
                    </Button>
                  )}
                </DialogFooter>
              </DialogContent>
            </Dialog>

            {/* 重启 / 关闭服务二次确认弹窗 */}
            <Dialog open={serviceConfirm !== null} onOpenChange={(o) => !o && setServiceConfirm(null)}>
              <DialogContent className="max-w-sm">
                <DialogHeader
                  title={serviceConfirm === 'shutdown' ? '确认关闭服务' : '确认重启 ANI-RSS'}
                />
                <div className="px-5 py-4">
                  <DialogDescription className="text-xs leading-relaxed text-[var(--prism-muted)]">
                    {serviceConfirm === 'shutdown'
                      ? '确定要关闭 ANI-RSS 服务吗？关闭后界面将无法访问，需要手动在服务器或 Docker 中重新启动。'
                      : '确定要重启 ANI-RSS 吗？重启期间页面将短暂断开，待新进程就绪后会自动刷新页面。'}
                  </DialogDescription>
                </div>
                <DialogFooter>
                  <Button variant="outline" size="sm" onClick={() => setServiceConfirm(null)}>
                    取消
                  </Button>
                  {serviceConfirm === 'shutdown' ? (
                    <Button
                      variant="danger-solid"
                      size="sm"
                      disabled={serviceAction}
                      onClick={handleShutdown}
                    >
                      {serviceAction ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Power className="h-3.5 w-3.5" />
                      )}
                      确认关闭
                    </Button>
                  ) : (
                    <Button
                      variant="warning"
                      size="sm"
                      disabled={serviceAction}
                      onClick={() => {
                        setServiceConfirm(null)
                        handleRestart(false)
                      }}
                    >
                      <RotateCw className="h-3.5 w-3.5" />
                      确认重启
                    </Button>
                  )}
                </DialogFooter>
              </DialogContent>
            </Dialog>

            {/* JVM 与运行环境监控 */}
            <SectionCard
              title="运行环境与 JVM 状态"
              desc="实时查看堆内存、线程数、GC 与系统运行参数"
              action={
                <div className="flex items-center gap-2">
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={!jvmInfo}
                    onClick={handleCopyDiagnosticInfo}
                  >
                    <Copy className="h-3.5 w-3.5" />
                    复制诊断信息
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={jvmFetching}
                    onClick={() => refetchJvm()}
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${jvmFetching ? 'animate-spin' : ''}`} />
                    刷新
                  </Button>
                </div>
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
                      const pctTextColor =
                        heapPct >= 85
                          ? 'text-rose-400'
                          : heapPct >= 70
                            ? 'text-amber-400'
                            : 'text-indigo-400'
                      const barColor =
                        heapPct >= 85
                          ? 'from-rose-500 to-orange-400'
                          : heapPct >= 70
                            ? 'from-amber-500 to-yellow-400'
                            : 'from-indigo-500 to-cyan-400'
                      return (
                        <div className="rounded-xl border border-[var(--prism-border)] bg-[var(--prism-surface-2)]/55 p-3">
                          <div className="flex items-center justify-between text-[11px] text-[var(--prism-muted)]">
                            <span>堆内存</span>
                            <span className={`font-mono font-semibold ${pctTextColor}`}>{heapPct}%</span>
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
                              className={`h-full rounded-full bg-gradient-to-r ${barColor}`}
                              style={{ width: `${heapPct}%` }}
                            />
                          </div>
                          <div className="mt-1.5 font-mono text-[10px] text-[var(--prism-muted)]">
                            已提交 {formatBytes(jvmInfo.heapCommitted)}
                          </div>
                        </div>
                      )
                    })()}
                    <div className="rounded-xl border border-[var(--prism-border)] bg-[var(--prism-surface-2)]/55 p-3">
                      <div className="text-[11px] text-[var(--prism-muted)]">非堆内存</div>
                      <div className="mt-1 font-mono text-sm font-semibold tabular-nums">
                        {formatBytes(jvmInfo.nonHeapUsed)}
                      </div>
                      <div className="mt-1.5 font-mono text-[10px] leading-relaxed text-[var(--prism-muted)]">
                        已提交 {formatBytes(jvmInfo.nonHeapCommitted)}
                        {jvmInfo.nonHeapMax > 0 ? ` · 上限 ${formatBytes(jvmInfo.nonHeapMax)}` : ''}
                      </div>
                    </div>
                    <div className="rounded-xl border border-[var(--prism-border)] bg-[var(--prism-surface-2)]/55 p-3">
                      <div className="text-[11px] text-[var(--prism-muted)]">活动线程</div>
                      <div className="mt-1 font-mono text-sm font-semibold tabular-nums">
                        {jvmInfo.threadCount}
                      </div>
                      <div className="mt-1.5 font-mono text-[10px] text-[var(--prism-muted)]">
                        峰值 {jvmInfo.peakThreadCount} · 守护 {jvmInfo.daemonThreadCount}
                      </div>
                    </div>
                    <div className="rounded-xl border border-[var(--prism-border)] bg-[var(--prism-surface-2)]/55 p-3">
                      <div className="text-[11px] text-[var(--prism-muted)]">运行时长</div>
                      <div className="mt-1 font-mono text-sm font-semibold tabular-nums">
                        {formatUptime(jvmInfo.uptime)}
                      </div>
                      <div className="mt-1.5 font-mono text-[10px] text-[var(--prism-muted)]">
                        启动于 {formatDateTime(jvmInfo.startTime)}
                      </div>
                    </div>
                  </div>

                  {/* 环境参数：上下结构完整展示，避免挤压截断 */}
                  <div className="grid grid-cols-1 gap-2.5 text-xs sm:grid-cols-2">
                    <div className="space-y-1 rounded-xl border border-[var(--prism-border)] bg-[var(--prism-surface-2)]/35 px-3.5 py-2.5">
                      <div className="flex items-center gap-1.5 text-[11px] text-[var(--prism-muted)]">
                        <Cpu className="h-3.5 w-3.5 shrink-0" />
                        <span>JDK 版本</span>
                      </div>
                      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 break-words">
                        <span className="font-mono font-semibold">{jvmInfo.javaVersion || '-'}</span>
                        {jvmInfo.javaVendor && (
                          <span className="text-[11px] text-[var(--prism-muted)]">{jvmInfo.javaVendor}</span>
                        )}
                      </div>
                    </div>

                    <div className="space-y-1 rounded-xl border border-[var(--prism-border)] bg-[var(--prism-surface-2)]/35 px-3.5 py-2.5">
                      <div className="text-[11px] text-[var(--prism-muted)]">JVM 实现</div>
                      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 break-words">
                        <span className="font-medium">{jvmInfo.vmName || '-'}</span>
                        {jvmInfo.vmVersion && (
                          <span className="font-mono text-[11px] text-[var(--prism-muted)]">
                            {jvmInfo.vmVersion}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="space-y-1 rounded-xl border border-[var(--prism-border)] bg-[var(--prism-surface-2)]/35 px-3.5 py-2.5">
                      <div className="text-[11px] text-[var(--prism-muted)]">操作系统</div>
                      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 break-words">
                        <span className="font-medium">
                          {[jvmInfo.osName, jvmInfo.osVersion].filter(Boolean).join(' ') || '-'}
                        </span>
                        <span className="font-mono text-[11px] text-[var(--prism-muted)]">
                          {jvmInfo.osArch || '-'} · {jvmInfo.availableProcessors ?? '-'} 核
                        </span>
                      </div>
                    </div>

                    <div className="space-y-1 rounded-xl border border-[var(--prism-border)] bg-[var(--prism-surface-2)]/35 px-3.5 py-2.5">
                      <div className="text-[11px] text-[var(--prism-muted)]">时区与编码</div>
                      <div className="break-words font-mono font-medium">
                        {jvmInfo.timezone || '-'} · {jvmInfo.fileEncoding || '-'}
                      </div>
                    </div>
                  </div>

                  {/* GC 收集器 */}
                  {jvmInfo.gcList && jvmInfo.gcList.length > 0 && (
                    <div className="space-y-2 rounded-xl border border-[var(--prism-border)] bg-[var(--prism-surface-2)]/25 px-3.5 py-2.5">
                      <div className="text-[11px] font-medium text-[var(--prism-muted)]">GC 收集器</div>
                      <div className="flex flex-wrap gap-2">
                        {jvmInfo.gcList.map((gc) => (
                          <div
                            key={gc.name}
                            className="inline-flex flex-wrap items-center gap-1.5 rounded-lg border border-[var(--prism-border)] bg-[var(--prism-surface)] px-2.5 py-1 text-[11px]"
                          >
                            <span className="font-medium">{gc.name}</span>
                            <span className="font-mono text-[var(--prism-muted)]">
                              {gc.collectionCount} 次 · {gc.collectionTime} ms
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* JVM 启动参数（折叠面板） */}
                  {jvmInfo.inputArguments && jvmInfo.inputArguments.length > 0 && (
                    <div className="overflow-hidden rounded-xl border border-[var(--prism-border)] bg-[var(--prism-surface-2)]/25">
                      <button
                        type="button"
                        onClick={() => setShowJvmArgs((v) => !v)}
                        className="flex w-full cursor-pointer items-center justify-between px-3.5 py-2.5 text-left text-xs font-medium text-[var(--prism-muted)] transition hover:bg-[var(--prism-surface-2)]/50 hover:text-[var(--prism-text)]"
                      >
                        <span>JVM 启动参数（{jvmInfo.inputArguments.length} 项）</span>
                        <ChevronDown
                          className={`h-4 w-4 transition-transform ${showJvmArgs ? 'rotate-180' : ''}`}
                        />
                      </button>
                      {showJvmArgs && (
                        <div className="flex flex-wrap gap-1.5 border-t border-[var(--prism-border)] px-3.5 py-3">
                          {jvmInfo.inputArguments.map((arg, idx) => (
                            <code
                              key={`${arg}-${idx}`}
                              className="break-all rounded-md border border-[var(--prism-border)] bg-[var(--prism-surface)] px-2 py-0.5 font-mono text-[11px] text-[var(--prism-text)]"
                            >
                              {arg}
                            </code>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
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
