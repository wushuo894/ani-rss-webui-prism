import { useEffect, useState } from 'react'
import { Eye, EyeOff, Loader2, RefreshCw, Save, Send } from 'lucide-react'
import { toast } from 'sonner'
import type {
  DownloadPluginMeta,
  EmbyViewItem,
  NotificationItem,
  TgChatItem,
} from '@/types/ani'
import { api } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Dialog, DialogContent, DialogFooter, DialogHeader } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { NumberInput } from '@/components/ui/number-input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'
import { TagListEditor } from '@/components/ui/tag-list-editor'
import { Textarea } from '@/components/ui/textarea'

export const NOTIFICATION_TYPES: Array<{ value: string; label: string }> = [
  { value: 'MAIL', label: '邮箱通知' },
  { value: 'TELEGRAM', label: 'Telegram' },
  { value: 'SERVER_CHAN', label: 'Server 酱' },
  { value: 'BARK', label: 'Bark' },
  { value: 'WEB_HOOK', label: 'WebHook' },
  { value: 'EMBY_REFRESH', label: 'Emby / Jellyfin 刷新' },
  { value: 'ASTRBOT', label: 'AstrBot' },
  { value: 'SHELL', label: 'Shell 脚本' },
  { value: 'FILE_MOVE', label: '文件移动' },
  { value: 'OPEN_LIST_UPLOAD', label: 'OpenList 上传' },
  { value: 'PLUGIN', label: '外部通知插件' },
]

export const NOTIFICATION_TYPE_LABEL: Record<string, string> = Object.fromEntries(
  NOTIFICATION_TYPES.map((t) => [t.value, t.label]),
)

const STATUS_OPTIONS = [
  { value: 'DOWNLOAD_START', label: '开始下载' },
  { value: 'DOWNLOAD_END', label: '下载完成' },
  { value: 'OMIT', label: '缺少集数' },
  { value: 'ERROR', label: '发生错误' },
  { value: 'COMPLETED', label: '订阅完结' },
  { value: 'PROCRASTINATING', label: '摸鱼检测' },
]

function SecretInput({
  value,
  onChange,
  placeholder,
}: {
  value: string
  onChange: (val: string) => void
  placeholder?: string
}) {
  const [show, setShow] = useState(false)
  return (
    <div className="relative">
      <Input
        type={show ? 'text' : 'password'}
        value={value}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
        className="pr-9 font-mono"
      />
      <button
        type="button"
        tabIndex={-1}
        onClick={() => setShow((v) => !v)}
        className="absolute top-1/2 right-2 flex h-6 w-6 -translate-y-1/2 cursor-pointer items-center justify-center rounded-md text-[var(--prism-muted)] hover:text-[var(--prism-text)]"
      >
        {show ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
      </button>
    </div>
  )
}

function MiniSwitch({
  label,
  checked,
  onChange,
}: {
  label: string
  checked: boolean
  onChange: (v: boolean) => void
}) {
  return (
    <div
      onClick={() => onChange(!checked)}
      className="flex cursor-pointer items-center justify-between gap-2 rounded-xl border border-[var(--prism-border)] bg-[var(--prism-surface-2)]/55 px-3 py-2 text-xs"
    >
      <span>{label}</span>
      <div onClick={(e) => e.stopPropagation()}>
        <Switch checked={checked} onCheckedChange={onChange} />
      </div>
    </div>
  )
}

interface NotificationEditorDialogProps {
  open: boolean
  isNew: boolean
  initialItem: NotificationItem | null
  plugins: DownloadPluginMeta[]
  onClose: () => void
  onSave: (item: NotificationItem) => void
}

export function NotificationEditorDialog({
  open,
  isNew,
  initialItem,
  plugins,
  onClose,
  onSave,
}: NotificationEditorDialogProps) {
  const [draft, setDraft] = useState<NotificationItem | null>(null)
  const [testing, setTesting] = useState(false)
  const [tgLoading, setTgLoading] = useState(false)
  const [tgChats, setTgChats] = useState<TgChatItem[]>([])
  const [embyLoading, setEmbyLoading] = useState(false)
  const [embyViews, setEmbyViews] = useState<EmbyViewItem[]>([])

  useEffect(() => {
    if (open && initialItem) {
      setDraft(structuredClone(initialItem))
      setTgChats([])
      setEmbyViews([])
    } else if (!open) {
      setDraft(null)
      setTgChats([])
      setEmbyViews([])
    }
  }, [open, initialItem])

  if (!draft) return null

  const setField = (key: string, val: unknown) => {
    setDraft((prev) => (prev ? { ...prev, [key]: val } : prev))
  }

  const setPluginParam = (key: string, val: unknown) => {
    setDraft((prev) =>
      prev
        ? {
            ...prev,
            pluginParams: {
              ...(prev.pluginParams || {}),
              [key]: val,
            },
          }
        : prev,
    )
  }

  const toggleStatus = (status: string) => {
    const current = Array.isArray(draft.statusList) ? (draft.statusList as string[]) : []
    const next = current.includes(status)
      ? current.filter((s) => s !== status)
      : [...current, status]
    setField('statusList', next)
  }

  const type = String(draft.notificationType || 'MAIL')
  const selectedPlugin = plugins.find((p) => p.id === draft.pluginName) || null
  // Plex 等动作型插件可在清单中关闭独立通知模板，保留草稿中已有的模板值。
  const showTemplate = type !== 'PLUGIN' || selectedPlugin?.params?.template !== false
  const statusList = Array.isArray(draft.statusList) ? (draft.statusList as string[]) : []

  const handleFetchTgChats = async () => {
    if (!draft) return
    if (!String(draft.telegramBotToken || '').trim()) {
      toast.warning('请先填写 Bot Token')
      return
    }
    setTgLoading(true)
    try {
      const res = await api.getTgUpdates(draft)
      const list = Array.isArray(res.data) ? res.data : []
      setTgChats(list)
      if (list.length > 0 && !String(draft.telegramChatId || '').trim()) {
        setField('telegramChatId', list[0].id)
      }
      if (list.length === 0) {
        toast.info('未获取到最近对话，请先向 Bot 发送一条消息后重试')
      }
    } finally {
      setTgLoading(false)
    }
  }

  const handleFetchEmbyViews = async () => {
    if (!draft) return
    if (!String(draft.embyHost || '').trim() || !String(draft.embyApiKey || '').trim()) {
      toast.warning('请先填写 Emby 地址与 API Key')
      return
    }
    setEmbyLoading(true)
    try {
      const res = await api.getEmbyViews(draft)
      const list = Array.isArray(res.data) ? res.data : []
      setEmbyViews(list)
      if (list.length === 0) {
        toast.info('未获取到任何媒体库')
      }
    } finally {
      setEmbyLoading(false)
    }
  }

  const handleTest = async () => {
    setTesting(true)
    try {
      const res = await api.testNotification(draft)
      toast.success(res.message || '测试通知发送成功')
    } finally {
      setTesting(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="flex max-h-[86vh] max-w-2xl flex-col">
        <DialogHeader
          title={isNew ? '新增通知渠道' : '编辑通知渠道'}
          description="配置推送参数与触发时机，支持保存前一键发送测试通知"
          onClose={onClose}
        />

        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          {/* 公共字段 */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs text-[var(--prism-muted)]">通知类型</label>
              <Select
                value={type}
                onValueChange={(v) => {
                  setField('notificationType', v)
                  if (v === 'PLUGIN' && !draft.pluginName && plugins.length > 0) {
                    setField('pluginName', plugins[0].id)
                  }
                }}
              >
                <SelectTrigger>
                  <SelectValue placeholder="选择通知类型" />
                </SelectTrigger>
                <SelectContent>
                  {NOTIFICATION_TYPES.map((t) => (
                    <SelectItem key={t.value} value={t.value}>
                      {t.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div>
              <label className="mb-1 block text-xs text-[var(--prism-muted)]">备注名称</label>
              <Input
                value={String(draft.comment || '')}
                onChange={(e) => setField('comment', e.target.value)}
                placeholder="例如：个人邮箱 / 追番群机器人"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs text-[var(--prism-muted)]">失败重试次数</label>
              <NumberInput
                min={0}
                max={10}
                value={Number(draft.retry ?? 3)}
                onChange={(v) => setField('retry', v)}
              />
            </div>

            <div className="flex items-end">
              <div className="w-full">
                <MiniSwitch
                  label="启用该通知渠道"
                  checked={Boolean(draft.enable)}
                  onChange={(v) => setField('enable', v)}
                />
              </div>
            </div>
          </div>

          {/* 触发事件 */}
          <div>
            <label className="mb-1.5 block text-xs text-[var(--prism-muted)]">触发事件</label>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {STATUS_OPTIONS.map((opt) => (
                <label
                  key={opt.value}
                  className="flex cursor-pointer select-none items-center gap-2 rounded-xl border border-[var(--prism-border)] bg-[var(--prism-surface-2)]/50 px-3 py-2 text-xs hover:border-indigo-500/35"
                >
                  <Checkbox
                    checked={statusList.includes(opt.value)}
                    onCheckedChange={() => toggleStatus(opt.value)}
                  />
                  <span>{opt.label}</span>
                </label>
              ))}
            </div>
          </div>

          {/* 各渠道专属参数 */}
          <div className="space-y-3 rounded-2xl border border-[var(--prism-border)] bg-[var(--prism-surface-2)]/30 p-4">
            <h4 className="text-xs font-semibold">
              {NOTIFICATION_TYPE_LABEL[type] || type} 参数配置
            </h4>

            {type === 'MAIL' && (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs text-[var(--prism-muted)]">SMTP 服务器</label>
                  <Input
                    value={String(draft.mailSMTPHost || '')}
                    onChange={(e) => setField('mailSMTPHost', e.target.value)}
                    placeholder="smtp.qq.com"
                    className="font-mono"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-[var(--prism-muted)]">SMTP 端口</label>
                  <NumberInput
                    min={1}
                    max={65535}
                    value={Number(draft.mailSMTPPort ?? 465)}
                    onChange={(v) => setField('mailSMTPPort', v)}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-[var(--prism-muted)]">发件人邮箱</label>
                  <Input
                    value={String(draft.mailFrom || '')}
                    onChange={(e) => setField('mailFrom', e.target.value)}
                    className="font-mono"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-[var(--prism-muted)]">邮箱密码 / 授权码</label>
                  <SecretInput
                    value={String(draft.mailPassword || '')}
                    onChange={(v) => setField('mailPassword', v)}
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs text-[var(--prism-muted)]">收件人邮箱</label>
                  <Input
                    value={String(draft.mailAddressee || '')}
                    onChange={(e) => setField('mailAddressee', e.target.value)}
                    className="font-mono"
                  />
                </div>
                <MiniSwitch
                  label="启用 SSL"
                  checked={Boolean(draft.mailSSLEnable)}
                  onChange={(v) => setField('mailSSLEnable', v)}
                />
                <MiniSwitch
                  label="启用 STARTTLS"
                  checked={Boolean(draft.mailTLSEnable)}
                  onChange={(v) => setField('mailTLSEnable', v)}
                />
                <MiniSwitch
                  label="邮件附带番剧封面"
                  checked={Boolean(draft.mailImage)}
                  onChange={(v) => setField('mailImage', v)}
                />
              </div>
            )}

            {type === 'TELEGRAM' && (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs text-[var(--prism-muted)]">Bot Token</label>
                  <SecretInput
                    value={String(draft.telegramBotToken || '')}
                    onChange={(v) => setField('telegramBotToken', v)}
                  />
                </div>
                <div className="sm:col-span-2">
                  <div className="mb-1 flex items-center justify-between gap-2">
                    <label className="text-xs text-[var(--prism-muted)]">Chat ID</label>
                    <button
                      type="button"
                      disabled={tgLoading}
                      onClick={handleFetchTgChats}
                      className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-[var(--prism-border)] bg-[var(--prism-surface)] px-2 py-0.5 text-[11px] text-[var(--prism-muted)] hover:border-indigo-500/45 hover:text-indigo-400 disabled:opacity-50"
                    >
                      <RefreshCw className={`h-3 w-3 ${tgLoading ? 'animate-spin' : ''}`} />
                      获取最近对话
                    </button>
                  </div>
                  <Input
                    value={String(draft.telegramChatId || '')}
                    onChange={(e) => setField('telegramChatId', e.target.value)}
                    placeholder="123456789"
                    className="font-mono"
                  />
                  {tgChats.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {tgChats.map((chat) => {
                        const active = String(draft.telegramChatId || '') === String(chat.id)
                        return (
                          <button
                            key={chat.id}
                            type="button"
                            onClick={() => setField('telegramChatId', chat.id)}
                            className={`cursor-pointer rounded-lg border px-2.5 py-1 text-[11px] transition ${
                              active
                                ? 'border-indigo-500/60 bg-indigo-500/15 text-indigo-400'
                                : 'border-[var(--prism-border)] bg-[var(--prism-surface)] text-[var(--prism-muted)] hover:text-[var(--prism-text)]'
                            }`}
                          >
                            {chat.type ? `${chat.type}: ` : ''}
                            {chat.username || chat.id}
                          </button>
                        )
                      })}
                    </div>
                  )}
                </div>
                <div>
                  <label className="mb-1 block text-xs text-[var(--prism-muted)]">话题 ID（-1 为不使用）</label>
                  <NumberInput
                    min={-1}
                    value={Number(draft.telegramTopicId ?? -1)}
                    onChange={(v) => setField('telegramTopicId', v)}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-[var(--prism-muted)]">API Host</label>
                  <Input
                    value={String(draft.telegramApiHost || 'https://api.telegram.org')}
                    onChange={(e) => setField('telegramApiHost', e.target.value)}
                    className="font-mono"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-[var(--prism-muted)]">消息格式</label>
                  <Select
                    value={String(draft.telegramFormat || '')}
                    onValueChange={(v) => setField('telegramFormat', v === '__plain__' ? '' : v)}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="纯文本" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="__plain__">纯文本</SelectItem>
                      <SelectItem value="Markdown">Markdown</SelectItem>
                      <SelectItem value="HTML">HTML</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <MiniSwitch
                  label="发送封面图片"
                  checked={Boolean(draft.telegramImage)}
                  onChange={(v) => setField('telegramImage', v)}
                />
              </div>
            )}

            {type === 'SERVER_CHAN' && (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs text-[var(--prism-muted)]">Server 酱版本</label>
                  <Select
                    value={String(draft.serverChanType || 'SERVER_CHAN')}
                    onValueChange={(v) => setField('serverChanType', v)}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="SERVER_CHAN">Server 酱 Turbo</SelectItem>
                      <SelectItem value="SERVER_CHAN_3">Server 酱³</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <label className="mb-1 block text-xs text-[var(--prism-muted)]">SendKey</label>
                  <SecretInput
                    value={String(draft.serverChanSendKey || '')}
                    onChange={(v) => setField('serverChanSendKey', v)}
                  />
                </div>
                {draft.serverChanType === 'SERVER_CHAN_3' && (
                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-xs text-[var(--prism-muted)]">Server 酱³ API URL</label>
                    <Input
                      value={String(draft.serverChan3ApiUrl || '')}
                      onChange={(e) => setField('serverChan3ApiUrl', e.target.value)}
                      className="font-mono"
                    />
                  </div>
                )}
                <MiniSwitch
                  label="标题附带动作状态"
                  checked={Boolean(draft.serverChanTitleAction)}
                  onChange={(v) => setField('serverChanTitleAction', v)}
                />
              </div>
            )}

            {type === 'BARK' && (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs text-[var(--prism-muted)]">Bark 服务器地址</label>
                  <Input
                    value={String(draft.barkServerUrl || 'https://api.day.app')}
                    onChange={(e) => setField('barkServerUrl', e.target.value)}
                    className="font-mono"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs text-[var(--prism-muted)]">Device Keys</label>
                  <TagListEditor
                    value={Array.isArray(draft.barkDeviceKeys) ? (draft.barkDeviceKeys as string[]) : []}
                    onChange={(keys) => setField('barkDeviceKeys', keys)}
                    placeholder="输入 Bark Device Key 按回车添加…"
                    emptyText="尚未添加 Device Key"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-[var(--prism-muted)]">推送分组</label>
                  <Input
                    value={String(draft.barkGroup || 'ani-rss')}
                    onChange={(e) => setField('barkGroup', e.target.value)}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-[var(--prism-muted)]">通知级别</label>
                  <Select
                    value={String(draft.barkLevel || 'active')}
                    onValueChange={(v) => setField('barkLevel', v)}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="active">默认 (active)</SelectItem>
                      <SelectItem value="timeSensitive">时效性 (timeSensitive)</SelectItem>
                      <SelectItem value="passive">静默 (passive)</SelectItem>
                      <SelectItem value="critical">重要警告 (critical)</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <label className="mb-1 block text-xs text-[var(--prism-muted)]">音量 (0-10)</label>
                  <NumberInput
                    min={0}
                    max={10}
                    value={Number(draft.barkVolume ?? 5)}
                    onChange={(v) => setField('barkVolume', v)}
                  />
                </div>
                <div className="flex items-end">
                  <div className="w-full">
                    <MiniSwitch
                      label="使用 Markdown"
                      checked={Boolean(draft.barkUseMarkdown)}
                      onChange={(v) => setField('barkUseMarkdown', v)}
                    />
                  </div>
                </div>
              </div>
            )}

            {type === 'WEB_HOOK' && (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs text-[var(--prism-muted)]">请求方法</label>
                  <Select
                    value={String(draft.webHookMethod || 'POST')}
                    onValueChange={(v) => setField('webHookMethod', v)}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="POST">POST</SelectItem>
                      <SelectItem value="GET">GET</SelectItem>
                      <SelectItem value="PUT">PUT</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs text-[var(--prism-muted)]">请求 URL</label>
                  <Input
                    value={String(draft.webHookUrl || '')}
                    onChange={(e) => setField('webHookUrl', e.target.value)}
                    className="font-mono"
                  />
                </div>
                <div className="sm:col-span-3">
                  <label className="mb-1 block text-xs text-[var(--prism-muted)]">请求头 (JSON / Header)</label>
                  <Textarea
                    rows={2}
                    value={String(draft.webHookHeader || '')}
                    onChange={(e) => setField('webHookHeader', e.target.value)}
                  />
                </div>
                <div className="sm:col-span-3">
                  <label className="mb-1 block text-xs text-[var(--prism-muted)]">请求体 (Body)</label>
                  <Textarea
                    rows={4}
                    value={String(draft.webHookBody || '')}
                    onChange={(e) => setField('webHookBody', e.target.value)}
                  />
                </div>
              </div>
            )}

            {type === 'EMBY_REFRESH' && (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs text-[var(--prism-muted)]">Emby / Jellyfin 地址</label>
                  <Input
                    value={String(draft.embyHost || '')}
                    onChange={(e) => setField('embyHost', e.target.value)}
                    placeholder="http://127.0.0.1:8096"
                    className="font-mono"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-[var(--prism-muted)]">API Key</label>
                  <SecretInput
                    value={String(draft.embyApiKey || '')}
                    onChange={(v) => setField('embyApiKey', v)}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-[var(--prism-muted)]">延迟刷新（秒）</label>
                  <NumberInput
                    min={0}
                    value={Number(draft.embyDelayed ?? 0)}
                    onChange={(v) => setField('embyDelayed', v)}
                  />
                </div>
                <div className="sm:col-span-2">
                  <div className="mb-1.5 flex items-center justify-between gap-2">
                    <label className="text-xs text-[var(--prism-muted)]">
                      媒体库选择（留空默认刷新全部）
                    </label>
                    <button
                      type="button"
                      disabled={embyLoading}
                      onClick={handleFetchEmbyViews}
                      className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-[var(--prism-border)] bg-[var(--prism-surface)] px-2 py-0.5 text-[11px] text-[var(--prism-muted)] hover:border-indigo-500/45 hover:text-indigo-400 disabled:opacity-50"
                    >
                      <RefreshCw className={`h-3 w-3 ${embyLoading ? 'animate-spin' : ''}`} />
                      拉取媒体库
                    </button>
                  </div>
                  {embyViews.length > 0 && (
                    <div className="mb-2 grid grid-cols-2 gap-1.5 sm:grid-cols-3">
                      {embyViews.map((view) => {
                        const currentIds = Array.isArray(draft.embyRefreshViewIds)
                          ? (draft.embyRefreshViewIds as string[])
                          : []
                        const checked = currentIds.includes(view.id)
                        return (
                          <label
                            key={view.id}
                            className={`flex cursor-pointer items-center gap-2 rounded-lg border px-2.5 py-1.5 text-xs transition ${
                              checked
                                ? 'border-indigo-500/50 bg-indigo-500/12 text-[var(--prism-text)]'
                                : 'border-[var(--prism-border)] bg-[var(--prism-surface)] text-[var(--prism-muted)]'
                            }`}
                          >
                            <Checkbox
                              checked={checked}
                              onCheckedChange={(v) => {
                                const next =
                                  v === true
                                    ? Array.from(new Set([...currentIds, view.id]))
                                    : currentIds.filter((id) => id !== view.id)
                                setField('embyRefreshViewIds', next)
                              }}
                            />
                            <span className="truncate">{view.name}</span>
                          </label>
                        )
                      })}
                    </div>
                  )}
                  <TagListEditor
                    value={Array.isArray(draft.embyRefreshViewIds) ? (draft.embyRefreshViewIds as string[]) : []}
                    onChange={(ids) => setField('embyRefreshViewIds', ids)}
                    placeholder="输入媒体库 ID 按回车添加…"
                    emptyText="留空默认刷新全部媒体库"
                  />
                </div>
              </div>
            )}

            {type === 'ASTRBOT' && (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs text-[var(--prism-muted)]">AstrBot 地址</label>
                  <Input
                    value={String(draft.astrBotHost || '')}
                    onChange={(e) => setField('astrBotHost', e.target.value)}
                    className="font-mono"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-[var(--prism-muted)]">API Key</label>
                  <SecretInput
                    value={String(draft.astrBotApiKey || '')}
                    onChange={(v) => setField('astrBotApiKey', v)}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-[var(--prism-muted)]">UMO</label>
                  <Input
                    value={String(draft.astrBotUmo || '')}
                    onChange={(e) => setField('astrBotUmo', e.target.value)}
                    className="font-mono"
                  />
                </div>
                <MiniSwitch
                  label="发送封面图片"
                  checked={Boolean(draft.astrBotImage)}
                  onChange={(v) => setField('astrBotImage', v)}
                />
              </div>
            )}

            {type === 'SHELL' && (
              <div className="space-y-3">
                <div>
                  <label className="mb-1 block text-xs text-[var(--prism-muted)]">执行脚本</label>
                  <Textarea
                    rows={5}
                    value={String(draft.shell || '')}
                    onChange={(e) => setField('shell', e.target.value)}
                    placeholder="echo ${title} ${episode}"
                  />
                </div>
                <div className="max-w-xs">
                  <label className="mb-1 block text-xs text-[var(--prism-muted)]">超时时间（秒）</label>
                  <NumberInput
                    min={1}
                    value={Number(draft.aliveLimit ?? 60)}
                    onChange={(v) => setField('aliveLimit', v)}
                  />
                </div>
              </div>
            )}

            {type === 'FILE_MOVE' && (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs text-[var(--prism-muted)]">目标路径模板</label>
                  <Input
                    value={String(draft.fileMoveTarget || '')}
                    onChange={(e) => setField('fileMoveTarget', e.target.value)}
                    className="font-mono"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs text-[var(--prism-muted)]">剧场版 / OVA 目标路径模板</label>
                  <Input
                    value={String(draft.fileMoveOvaTarget || '')}
                    onChange={(e) => setField('fileMoveOvaTarget', e.target.value)}
                    className="font-mono"
                  />
                </div>
                <MiniSwitch
                  label="复制模式（保留原文件）"
                  checked={Boolean(draft.fileMoveCopyModel)}
                  onChange={(v) => setField('fileMoveCopyModel', v)}
                />
                <MiniSwitch
                  label="删除旧集文件"
                  checked={Boolean(draft.fileMoveDeleteOldEpisode)}
                  onChange={(v) => setField('fileMoveDeleteOldEpisode', v)}
                />
              </div>
            )}

            {type === 'OPEN_LIST_UPLOAD' && (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs text-[var(--prism-muted)]">OpenList 地址</label>
                  <Input
                    value={String(draft.openListUploadHost || '')}
                    onChange={(e) => setField('openListUploadHost', e.target.value)}
                    className="font-mono"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-[var(--prism-muted)]">API Token</label>
                  <SecretInput
                    value={String(draft.openListUploadApiKey || '')}
                    onChange={(v) => setField('openListUploadApiKey', v)}
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs text-[var(--prism-muted)]">上传路径模板</label>
                  <Input
                    value={String(draft.openListUploadPath || '')}
                    onChange={(e) => setField('openListUploadPath', e.target.value)}
                    className="font-mono"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs text-[var(--prism-muted)]">OVA 上传路径模板</label>
                  <Input
                    value={String(draft.openListUploadOvaPath || '')}
                    onChange={(e) => setField('openListUploadOvaPath', e.target.value)}
                    className="font-mono"
                  />
                </div>
                <MiniSwitch
                  label="上传后删除本地文件"
                  checked={Boolean(draft.openListUploadDeleteLocalFile)}
                  onChange={(v) => setField('openListUploadDeleteLocalFile', v)}
                />
                <MiniSwitch
                  label="删除网盘旧集"
                  checked={Boolean(draft.openListUploadDeleteOldEpisode)}
                  onChange={(v) => setField('openListUploadDeleteOldEpisode', v)}
                />
              </div>
            )}

            {type === 'PLUGIN' && (
              <div className="space-y-3">
                <div>
                  <label className="mb-1 block text-xs text-[var(--prism-muted)]">选择已安装的通知插件</label>
                  {plugins.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-[var(--prism-border)] p-4 text-center text-xs text-[var(--prism-muted)]">
                      尚未安装外部通知插件，可前往「插件市场」安装飞书、钉钉、Discord 等插件
                    </div>
                  ) : (
                    <Select
                      value={String(draft.pluginName || '')}
                      onValueChange={(v) => setField('pluginName', v)}
                    >
                      <SelectTrigger>
                        <SelectValue placeholder="请选择通知插件" />
                      </SelectTrigger>
                      <SelectContent>
                        {plugins.map((p) => (
                          <SelectItem key={p.id} value={p.id}>
                            {p.name} ({p.id})
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                </div>

                {selectedPlugin?.params?.fields && selectedPlugin.params.fields.length > 0 && (
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    {selectedPlugin.params.fields.map((field) => {
                      const fallback = field.default !== undefined ? field.default : field.defaultValue
                      const val = draft.pluginParams?.[field.key] ?? fallback ?? ''
                      return (
                        <div
                          key={field.key}
                          className={
                            field.type === 'text' || field.type === 'textarea' || field.span === 2
                              ? 'sm:col-span-2'
                              : ''
                          }
                        >
                          <label className="mb-1 block text-xs text-[var(--prism-muted)]">
                            {field.label}
                            {field.required ? ' *' : ''}
                          </label>
                          {field.type === 'switch' ? (
                            <MiniSwitch
                              label={field.label}
                              checked={Boolean(val)}
                              onChange={(v) => setPluginParam(field.key, v)}
                            />
                          ) : field.type === 'password' ? (
                            <SecretInput
                              value={String(val)}
                              placeholder={field.placeholder}
                              onChange={(v) => setPluginParam(field.key, v)}
                            />
                          ) : field.type === 'number' ? (
                            <NumberInput
                              min={field.min}
                              max={field.max}
                              value={Number(val) || 0}
                              onChange={(v) => setPluginParam(field.key, v)}
                            />
                          ) : field.type === 'textarea' ? (
                            <Textarea
                              rows={3}
                              value={String(val)}
                              placeholder={field.placeholder}
                              onChange={(e) => setPluginParam(field.key, e.target.value)}
                              className="font-mono text-xs"
                            />
                          ) : field.type === 'select' && field.options?.length ? (
                            <Select
                              value={String(val)}
                              onValueChange={(v) => setPluginParam(field.key, v)}
                            >
                              <SelectTrigger>
                                <SelectValue placeholder={field.placeholder || '请选择'} />
                              </SelectTrigger>
                              <SelectContent>
                                {field.options.map((opt) => {
                                  const o =
                                    typeof opt === 'string'
                                      ? { value: opt, label: opt }
                                      : {
                                          value: String(opt.value),
                                          label: opt.label ?? String(opt.value),
                                        }
                                  return (
                                    <SelectItem key={o.value} value={o.value}>
                                      {o.label}
                                    </SelectItem>
                                  )
                                })}
                              </SelectContent>
                            </Select>
                          ) : (
                            <Input
                              value={String(val)}
                              placeholder={field.placeholder}
                              onChange={(e) => setPluginParam(field.key, e.target.value)}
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
                )}
              </div>
            )}
          </div>

          {showTemplate && (
            <div>
              <label className="mb-1 block text-xs text-[var(--prism-muted)]">
                独立通知模板（留空则继承全局通知模板）
              </label>
              <Textarea
                rows={3}
                value={String(draft.notificationTemplate || '')}
                onChange={(e) => setField('notificationTemplate', e.target.value)}
                placeholder="留空默认使用全局模板"
              />
            </div>
          )}
        </div>

        <DialogFooter className="justify-between">
          <Button variant="secondary" size="md" disabled={testing} onClick={handleTest}>
            {testing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5 text-indigo-400" />}
            测试推送
          </Button>

          <div className="flex items-center gap-2">
            <Button variant="outline" size="md" onClick={onClose}>
              取消
            </Button>
            <Button
              variant="primary"
              size="md"
              onClick={() => {
                onSave(draft)
                onClose()
              }}
            >
              <Save className="h-3.5 w-3.5" />
              {isNew ? '添加到列表' : '确定'}
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
