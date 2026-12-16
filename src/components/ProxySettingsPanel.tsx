import { useMemo, useState } from 'react'
import { Eye, EyeOff, Globe, Loader2, Plus, RefreshCw, X } from 'lucide-react'
import { toast } from 'sonner'
import type { AppConfig } from '@/types/ani'
import { api } from '@/lib/api'
import { Input } from '@/components/ui/input'
import { NumberInput } from '@/components/ui/number-input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'
import { TagListEditor } from '@/components/ui/tag-list-editor'
import { HintTooltip } from '@/components/ui/tooltip'

interface ProxySettingsPanelProps {
  cfg: AppConfig
  onChange: <K extends keyof AppConfig>(key: K, value: AppConfig[K]) => void
}

interface TestSite {
  label: string
  url: string
  custom?: boolean
  state: 'idle' | 'testing' | 'success' | 'error'
  status: number
  time: number | null
  error: string
}

const COMMON_PORTS = [7890, 7897, 8080, 10808, 10809]

const INITIAL_SITES: TestSite[] = [
  { label: 'Mikan', url: 'https://mikanani.me', state: 'idle', status: 0, time: null, error: '' },
  { label: 'Mikan TV', url: 'https://mikanime.tv', state: 'idle', status: 0, time: null, error: '' },
  { label: 'Nyaa', url: 'https://nyaa.si', state: 'idle', status: 0, time: null, error: '' },
  { label: 'ACG.RIP', url: 'https://acg.rip', state: 'idle', status: 0, time: null, error: '' },
  { label: 'GitHub', url: 'https://github.com', state: 'idle', status: 0, time: null, error: '' },
  { label: 'Google', url: 'https://www.google.com', state: 'idle', status: 0, time: null, error: '' },
  { label: 'Bangumi', url: 'https://bgm.tv', state: 'idle', status: 0, time: null, error: '' },
  { label: 'TMDB', url: 'https://www.themoviedb.org', state: 'idle', status: 0, time: null, error: '' },
]

function normalizeDomain(raw: string): string {
  const text = raw.trim().toLowerCase()
  if (!text) return ''
  if (/^https?:\/\//i.test(text)) {
    try {
      return new URL(text).hostname.toLowerCase()
    } catch {
      return text
    }
  }
  return text.split('/')[0]
}

export function ProxySettingsPanel({ cfg, onChange }: ProxySettingsPanelProps) {
  const [showPwd, setShowPwd] = useState(false)
  const [sites, setSites] = useState<TestSite[]>(INITIAL_SITES)
  const [testingAll, setTestingAll] = useState(false)
  const [customUrl, setCustomUrl] = useState('')

  const proxyEnabled = Boolean(cfg.proxy)
  const proxyType = cfg.proxyType || 'HTTP'

  const endpointPreview = useMemo(() => {
    const host = (cfg.proxyHost || '').trim()
    if (!host) return ''
    const scheme = proxyType === 'SOCKS' ? 'socks5' : 'http'
    const user = (cfg.proxyUsername || '').trim()
    return `${scheme}://${user ? `${user}@` : ''}${host}${cfg.proxyPort ? `:${cfg.proxyPort}` : ''}`
  }, [cfg.proxyHost, cfg.proxyPort, cfg.proxyUsername, proxyType])

  const domainList = useMemo(() => {
    return (cfg.proxyList || '')
      .split(/\r?\n/)
      .map((s) => s.trim())
      .filter(Boolean)
  }, [cfg.proxyList])

  const updateDomains = (list: string[]) => {
    const cleaned = Array.from(new Set(list.map(normalizeDomain).filter(Boolean)))
    onChange('proxyList', cleaned.join('\n'))
  }

  const testOneSite = async (url: string, silent = false) => {
    setSites((prev) =>
      prev.map((s) =>
        s.url === url ? { ...s, state: 'testing', status: 0, time: null, error: '' } : s,
      ),
    )
    try {
      const res = await api.testProxy(url, cfg)
      const status = Number(res.data?.status || 0)
      const time = Number(res.data?.time)
      const validTime = Number.isFinite(time) ? time : null
      const ok = status > 0 && status < 400
      setSites((prev) =>
        prev.map((s) =>
          s.url === url
            ? {
                ...s,
                state: ok ? 'success' : 'error',
                status,
                time: validTime,
                error: ok ? '' : res.data?.title || (status > 0 ? `HTTP ${status}` : '响应异常'),
              }
            : s,
        ),
      )
      if (!silent) {
        if (ok) toast.success(`连接成功 (${validTime ?? '--'} ms)`)
        else toast.warning(`目标返回 HTTP ${status || '异常'}`)
      }
    } catch (e) {
      const msg = e instanceof Error ? e.message : '连接失败'
      setSites((prev) =>
        prev.map((s) =>
          s.url === url ? { ...s, state: 'error', status: 0, time: null, error: msg } : s,
        ),
      )
      if (!silent) toast.error(msg)
    }
  }

  const testAll = async () => {
    setTestingAll(true)
    try {
      await Promise.all(sites.map((s) => testOneSite(s.url, true)))
    } finally {
      setTestingAll(false)
    }
  }

  const addAndTestCustom = () => {
    const raw = customUrl.trim()
    if (!raw) return
    const normalized = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`
    let label = raw
    try {
      label = new URL(normalized).hostname
    } catch {
      // 保留原输入作为标签
    }
    if (!sites.some((s) => s.url === normalized)) {
      setSites((prev) => [
        ...prev,
        { label, url: normalized, custom: true, state: 'idle', status: 0, time: null, error: '' },
      ])
    }
    setCustomUrl('')
    setTimeout(() => testOneSite(normalized, false), 0)
  }

  const testedCount = sites.filter((s) => s.state === 'success' || s.state === 'error').length
  const okCount = sites.filter((s) => s.state === 'success').length

  return (
    <div className="space-y-4">
      {/* 顶部启用头卡 */}
      <section
        className={`flex items-center justify-between gap-4 rounded-2xl border p-5 transition ${
          proxyEnabled
            ? 'border-indigo-500/35 bg-gradient-to-r from-indigo-500/10 via-[var(--prism-surface)] to-[var(--prism-surface)]'
            : 'border-[var(--prism-border)] bg-[var(--prism-surface)]'
        }`}
      >
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-sm font-semibold">网络代理</h3>
            <span
              className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${
                proxyEnabled
                  ? 'bg-emerald-500/15 text-emerald-400'
                  : 'bg-[var(--prism-surface-2)] text-[var(--prism-muted)]'
              }`}
            >
              {proxyEnabled ? '已启用' : '未启用'}
            </span>
            {proxyEnabled && endpointPreview && (
              <span className="rounded-md border border-[var(--prism-border)] bg-[var(--prism-surface-2)] px-2 py-0.5 font-mono text-[11px] text-indigo-400">
                {endpointPreview}
              </span>
            )}
          </div>
          <p className="mt-1 text-xs text-[var(--prism-muted)]">
            配置 HTTP / SOCKS5 代理服务器与分流域名，用于访问 RSS 源、Bangumi、TMDB 与 GitHub。
          </p>
        </div>
        <Switch checked={proxyEnabled} onCheckedChange={(v) => onChange('proxy', v)} />
      </section>

      {/* 服务器配置与分流域名 */}
      <section
        className={`space-y-4 rounded-2xl border border-[var(--prism-border)] bg-[var(--prism-surface)] p-5 transition ${
          !proxyEnabled ? 'opacity-60' : ''
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--prism-border)] pb-3">
          <div>
            <h4 className="text-sm font-semibold">服务器与鉴权</h4>
            <p className="mt-0.5 text-xs text-[var(--prism-muted)]">
              修改代理用户名或密码后，需先点击顶部「保存设置」才会对测速生效
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1">
            <span className="mr-1 text-[11px] text-[var(--prism-muted)]">常用端口</span>
            {COMMON_PORTS.map((port) => (
              <button
                key={port}
                type="button"
                disabled={!proxyEnabled}
                onClick={() => onChange('proxyPort', port)}
                className={`cursor-pointer rounded-lg border px-2 py-0.5 font-mono text-[11px] transition disabled:cursor-not-allowed ${
                  Number(cfg.proxyPort) === port
                    ? 'border-indigo-500/50 bg-indigo-500/15 text-indigo-400'
                    : 'border-[var(--prism-border)] bg-[var(--prism-surface-2)] text-[var(--prism-muted)] hover:text-[var(--prism-text)]'
                }`}
              >
                {port}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div>
            <label className="mb-1 block text-xs font-medium text-[var(--prism-muted)]">协议类型</label>
            <Select
              value={proxyType}
              disabled={!proxyEnabled}
              onValueChange={(v) => onChange('proxyType', v)}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="HTTP">HTTP</SelectItem>
                <SelectItem value="SOCKS">SOCKS5</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-[var(--prism-muted)]">主机 / IP</label>
            <Input
              disabled={!proxyEnabled}
              value={cfg.proxyHost || ''}
              onChange={(e) => onChange('proxyHost', e.target.value)}
              placeholder="127.0.0.1"
              className="font-mono"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-[var(--prism-muted)]">端口</label>
            <NumberInput
              disabled={!proxyEnabled}
              min={1}
              max={65535}
              value={cfg.proxyPort ?? 7890}
              onChange={(v) => onChange('proxyPort', v)}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-[var(--prism-muted)]">
              用户名（可选）
            </label>
            <Input
              disabled={!proxyEnabled}
              value={cfg.proxyUsername || ''}
              onChange={(e) => onChange('proxyUsername', e.target.value)}
              placeholder="无鉴权可留空"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-medium text-[var(--prism-muted)]">
              密码（可选）
            </label>
            <div className="relative">
              <Input
                disabled={!proxyEnabled}
                type={showPwd ? 'text' : 'password'}
                value={cfg.proxyPassword || ''}
                onChange={(e) => onChange('proxyPassword', e.target.value)}
                placeholder="无鉴权可留空"
                className="pr-9"
              />
              <button
                type="button"
                tabIndex={-1}
                onClick={() => setShowPwd((v) => !v)}
                className="absolute top-1/2 right-2 flex h-6 w-6 -translate-y-1/2 cursor-pointer items-center justify-center rounded-md text-[var(--prism-muted)] hover:text-[var(--prism-text)]"
              >
                {showPwd ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
              </button>
            </div>
          </div>
        </div>

        <div className="pt-1">
          <label className="mb-1.5 block text-xs font-medium text-[var(--prism-muted)]">
            代理分流域名列表（留空则全局走代理；填写后仅命中域名及子域名走代理）
          </label>
          <TagListEditor
            value={domainList}
            onChange={updateDomains}
            tone="indigo"
            placeholder="输入域名按回车添加，如 bgm.tv、themoviedb.org…"
            presets={[
              'mikanani.me',
              'bgm.tv',
              'themoviedb.org',
              'github.com',
              'nyaa.si',
              'anibt.net',
              'api.telegram.org',
            ]}
            emptyText="留空表示所有外网请求均通过代理"
          />
        </div>
      </section>

      {/* 多站点连通性测试 */}
      <section className="space-y-4 rounded-2xl border border-[var(--prism-border)] bg-[var(--prism-surface)] p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--prism-border)] pb-3">
          <div className="flex items-center gap-2">
            <Globe className="h-4 w-4 text-indigo-400" />
            <h4 className="text-sm font-semibold">连通性测速</h4>
            {testedCount > 0 && (
              <span
                className={`rounded-full px-2 py-0.5 font-mono text-[11px] font-medium ${
                  okCount === testedCount
                    ? 'bg-emerald-500/15 text-emerald-400'
                    : 'bg-amber-500/15 text-amber-400'
                }`}
              >
                {okCount} / {testedCount} 可达
              </span>
            )}
          </div>
          <button
            type="button"
            disabled={testingAll}
            onClick={testAll}
            className="inline-flex h-8 shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-xl bg-indigo-500 px-3.5 text-xs font-medium text-white shadow-sm shadow-indigo-500/25 hover:bg-indigo-400 disabled:opacity-60"
          >
            {testingAll ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <RefreshCw className="h-3.5 w-3.5" />
            )}
            {testingAll ? '测速中…' : '测试全部'}
          </button>
        </div>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
          {sites.map((site) => {
            const latencyColor =
              site.time === null
                ? 'text-[var(--prism-muted)]'
                : site.time < 300
                  ? 'text-emerald-400'
                  : site.time < 1000
                    ? 'text-amber-400'
                    : 'text-rose-400'

            return (
              <div
                key={site.url}
                className="rounded-xl border border-[var(--prism-border)] bg-[var(--prism-surface-2)]/55 p-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="truncate text-xs font-semibold">{site.label}</div>
                    <div className="truncate font-mono text-[10px] text-[var(--prism-muted)]">
                      {site.url.replace(/^https?:\/\//, '')}
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    {site.custom && (
                      <HintTooltip content="移除站点">
                        <button
                          type="button"
                          onClick={() => setSites((prev) => prev.filter((s) => s.url !== site.url))}
                          aria-label="移除站点"
                          className="flex h-6 w-6 cursor-pointer items-center justify-center rounded-lg text-[var(--prism-muted)] hover:text-rose-400"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </HintTooltip>
                    )}
                    <HintTooltip content="测试此站点">
                      <button
                        type="button"
                        disabled={site.state === 'testing'}
                        onClick={() => testOneSite(site.url, false)}
                        aria-label="测试此站点"
                        className="flex h-6 w-6 cursor-pointer items-center justify-center rounded-lg border border-[var(--prism-border)] bg-[var(--prism-surface)] text-[var(--prism-muted)] hover:text-indigo-400"
                      >
                        <RefreshCw
                          className={`h-3 w-3 ${site.state === 'testing' ? 'animate-spin text-indigo-400' : ''}`}
                        />
                      </button>
                    </HintTooltip>
                  </div>
                </div>

                <div className="mt-2.5 flex items-center justify-between text-[11px]">
                  <span
                    className={`rounded-md px-1.5 py-0.5 font-mono text-[10px] font-medium ${
                      site.state === 'success'
                        ? 'bg-emerald-500/15 text-emerald-400'
                        : site.state === 'error'
                          ? 'bg-rose-500/15 text-rose-400'
                          : site.state === 'testing'
                            ? 'bg-indigo-500/15 text-indigo-400'
                            : 'bg-[var(--prism-surface)] text-[var(--prism-muted)]'
                    }`}
                  >
                    {site.state === 'success'
                      ? `HTTP ${site.status}`
                      : site.state === 'error'
                        ? site.status > 0
                          ? `HTTP ${site.status}`
                          : '连接失败'
                        : site.state === 'testing'
                          ? '测速中…'
                          : '未测试'}
                  </span>
                  <span className={`font-mono text-[11px] font-semibold tabular-nums ${latencyColor}`}>
                    {site.time !== null ? `${site.time} ms` : '—'}
                  </span>
                </div>
              </div>
            )
          })}
        </div>

        {/* 自定义测速网址 */}
        <div className="flex gap-2 pt-1">
          <Input
            value={customUrl}
            onChange={(e) => setCustomUrl(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && addAndTestCustom()}
            placeholder="输入自定义网址添加到测速列表（如 https://example.com）"
            className="font-mono"
          />
          <button
            type="button"
            disabled={!customUrl.trim()}
            onClick={addAndTestCustom}
            className="inline-flex h-9 shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap rounded-xl border border-[var(--prism-border)] bg-[var(--prism-surface-2)] px-3.5 text-xs font-medium hover:border-indigo-500/45 disabled:opacity-40"
          >
            <Plus className="h-3.5 w-3.5" />
            添加并测试
          </button>
        </div>
      </section>
    </div>
  )
}
