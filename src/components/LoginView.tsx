import { useEffect, useState, type FormEvent } from 'react'
import {
  ArrowRight,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  Moon,
  Sparkles,
  Sun,
  User,
} from 'lucide-react'
import { toast } from 'sonner'
import { api, setAuthToken } from '@/lib/api'
import {
  formatPasskeyError,
  getPasskeyUnsupportedReason,
  startPasskeyAuthentication,
} from '@/lib/passkey'
import type { ThemeMode } from '@/lib/theme'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { HintTooltip } from '@/components/ui/tooltip'

const REMEMBER_KEY = 'rememberThePassword'

interface RememberState {
  remember: boolean
  username: string
  password: string
}

function loadRememberState(): RememberState {
  try {
    const raw = localStorage.getItem(REMEMBER_KEY)
    if (!raw) return { remember: false, username: 'admin', password: '' }
    const parsed = JSON.parse(raw) as Partial<RememberState>
    if (parsed.remember) {
      return {
        remember: true,
        username: parsed.username || 'admin',
        password: parsed.password || '',
      }
    }
  } catch {
    // 忽略本地存储读取异常
  }
  return { remember: false, username: 'admin', password: '' }
}

function persistRememberState(state: RememberState) {
  try {
    if (state.remember) {
      localStorage.setItem(REMEMBER_KEY, JSON.stringify(state))
    } else {
      localStorage.setItem(
        REMEMBER_KEY,
        JSON.stringify({ remember: false, username: '', password: '' }),
      )
    }
  } catch {
    // 忽略隐私模式存储限制
  }
}

interface LoginViewProps {
  theme: ThemeMode
  onToggleTheme: () => void
  onSuccess: () => void
}

const FEATURE_PILLS = ['自动追番', '多源聚合', '媒体库同步']

export function LoginView({ theme, onToggleTheme, onSuccess }: LoginViewProps) {
  const initial = loadRememberState()
  const [username, setUsername] = useState(initial.username)
  const [password, setPassword] = useState(initial.password)
  const [remember, setRemember] = useState(initial.remember)
  const [showPassword, setShowPassword] = useState(false)
  const [loading, setLoading] = useState(false)
  const [passkeyAvailable, setPasskeyAvailable] = useState(false)
  const [passkeyLoading, setPasskeyLoading] = useState(false)

  useEffect(() => {
    if (getPasskeyUnsupportedReason()) return
    let active = true
    api.passkeyStatus()
      .then((res) => {
        if (active && res.data?.available && res.data?.hasPasskey) {
          setPasskeyAvailable(true)
        }
      })
      .catch(() => {
        // 静默忽略，不影响常规账号密码登录
      })
    return () => {
      active = false
    }
  }, [])

  const handlePasskeyLogin = async () => {
    setPasskeyLoading(true)
    try {
      const optRes = await api.passkeyLoginOptions()
      const { challengeId, publicKey } = optRes.data
      const assertion = await startPasskeyAuthentication(publicKey)
      const verifyRes = await api.passkeyLoginVerify({
        challengeId,
        ...assertion,
      })
      if (verifyRes.data) {
        setAuthToken(verifyRes.data)
        toast.success('欢迎回来')
        onSuccess()
      }
    } catch (err) {
      // 后端 API 异常已由 api 层统一提示，仅处理浏览器 WebAuthn 异常
      if (err instanceof Error && (err.name === 'PasskeyError' || err instanceof DOMException)) {
        toast.error(formatPasskeyError(err))
      }
    } finally {
      setPasskeyLoading(false)
    }
  }

  const handleRememberChange = (checked: boolean) => {
    setRemember(checked)
    if (!checked) {
      persistRememberState({ remember: false, username: '', password: '' })
    }
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    const trimmedUser = username.trim()
    if (!trimmedUser || !password) {
      toast.warning('请输入用户名与密码')
      return
    }
    setLoading(true)
    try {
      const res = await api.login(trimmedUser, password)
      if (res.data) {
        persistRememberState({
          remember,
          username: trimmedUser,
          password,
        })
        setAuthToken(res.data)
        toast.success('欢迎回来')
        onSuccess()
      }
    } catch {
      // 错误提示由 api 层统一弹出
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="relative flex min-h-screen flex-col items-center justify-center overflow-hidden bg-[var(--prism-bg)] px-4 py-10">
      {/* 棱镜多层环境光 + 细腻点阵网格 */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 opacity-45 [background-image:radial-gradient(rgba(129,140,248,0.22)_1px,transparent_1px)] [background-size:24px_24px] [mask-image:radial-gradient(ellipse_60%_55%_at_50%_45%,black_20%,transparent_100%)]"
      />
      <div
        aria-hidden
        className="pointer-events-none absolute -top-40 left-1/2 h-[480px] w-[760px] -translate-x-1/2 rounded-full bg-gradient-to-tr from-indigo-600/25 via-violet-500/18 to-cyan-400/20 blur-3xl"
      />
      <div
        aria-hidden
        className="pointer-events-none absolute -right-24 -bottom-36 h-[340px] w-[420px] rounded-full bg-gradient-to-tl from-cyan-500/15 via-indigo-500/10 to-transparent blur-3xl"
      />
      <div
        aria-hidden
        className="pointer-events-none absolute -bottom-28 -left-24 h-[300px] w-[360px] rounded-full bg-gradient-to-tr from-fuchsia-500/12 via-violet-500/10 to-transparent blur-3xl"
      />

      {/* 右上角主题切换 */}
      <div className="absolute top-5 right-5 z-10">
        <HintTooltip content={theme === 'dark' ? '切换浅色外观' : '切换深色外观'}>
          <Button
            variant="outline"
            size="icon"
            onClick={onToggleTheme}
            aria-label="切换明暗主题"
            className="h-9 w-9 rounded-xl bg-[var(--prism-surface)]/80 backdrop-blur-md"
          >
            {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </Button>
        </HintTooltip>
      </div>

      {/* 登录主卡片 */}
      <div className="relative z-10 w-full max-w-[400px]">
        <div className="relative overflow-hidden rounded-3xl border border-[var(--prism-border)] bg-[var(--prism-surface)]/88 p-8 shadow-2xl shadow-black/25 backdrop-blur-2xl">
          {/* 顶部棱镜高光线 */}
          <div
            aria-hidden
            className="pointer-events-none absolute inset-x-10 top-0 h-px bg-gradient-to-r from-transparent via-indigo-400/80 to-transparent"
          />

          {/* 品牌与标语 */}
          <div className="mb-7 flex flex-col items-center text-center">
            <div className="relative mb-4">
              <div
                aria-hidden
                className="absolute -inset-2 rounded-3xl bg-gradient-to-br from-indigo-500/35 via-violet-500/25 to-cyan-400/35 blur-xl"
              />
              <div className="relative flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-500 via-violet-500 to-cyan-400 text-white shadow-lg shadow-indigo-500/30 ring-1 ring-white/20">
                <Sparkles className="h-6.5 w-6.5" />
              </div>
            </div>

            <div className="flex items-center gap-2">
              <h1 className="text-xl font-semibold tracking-tight text-[var(--prism-text)]">
                ANI-RSS
              </h1>
              <span className="rounded-full border border-indigo-500/30 bg-indigo-500/12 px-2.5 py-0.5 text-[11px] font-semibold tracking-wide text-indigo-400">
                Prism
              </span>
            </div>

            <p className="mt-1.5 text-xs text-[var(--prism-muted)]">
              流媒体剧场与极简追番指挥台
            </p>

            <div className="mt-3.5 flex flex-wrap items-center justify-center gap-1.5">
              {FEATURE_PILLS.map((label) => (
                <span
                  key={label}
                  className="rounded-full border border-[var(--prism-border)] bg-[var(--prism-surface-2)]/70 px-2.5 py-0.5 text-[10px] text-[var(--prism-muted)]"
                >
                  {label}
                </span>
              ))}
            </div>
          </div>

          {/* 登录表单 */}
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <label
                htmlFor="prism-login-username"
                className="block text-xs font-medium text-[var(--prism-muted)]"
              >
                管理员账号
              </label>
              <div className="group relative">
                <User className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[var(--prism-muted)] transition group-focus-within:text-indigo-400" />
                <Input
                  id="prism-login-username"
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  autoComplete="username"
                  autoFocus
                  placeholder="admin"
                  className="h-11 rounded-xl pr-3.5 pl-10 text-sm"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="prism-login-password"
                className="block text-xs font-medium text-[var(--prism-muted)]"
              >
                登录密码
              </label>
              <div className="group relative">
                <Lock className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[var(--prism-muted)] transition group-focus-within:text-indigo-400" />
                <Input
                  id="prism-login-password"
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoComplete="current-password"
                  placeholder="输入登录密码"
                  className="h-11 rounded-xl pr-10 pl-10 text-sm"
                />
                <button
                  type="button"
                  tabIndex={-1}
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute top-1/2 right-2.5 flex h-7 w-7 -translate-y-1/2 cursor-pointer items-center justify-center rounded-lg text-[var(--prism-muted)] transition hover:bg-[var(--prism-surface)] hover:text-[var(--prism-text)]"
                  aria-label={showPassword ? '隐藏密码' : '显示密码'}
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between pt-0.5">
              <label className="inline-flex cursor-pointer select-none items-center gap-2 text-xs text-[var(--prism-muted)] transition hover:text-[var(--prism-text)]">
                <Checkbox
                  checked={remember}
                  onCheckedChange={(val) => handleRememberChange(val === true)}
                />
                记住密码
              </label>
              <span className="inline-flex items-center gap-1 text-[11px] text-[var(--prism-muted)]/75">
                <kbd className="rounded-md border border-[var(--prism-border)] bg-[var(--prism-surface-2)] px-1.5 py-0.5 font-mono text-[10px]">
                  ↵
                </kbd>
                快速登录
              </span>
            </div>

            <Button
              type="submit"
              disabled={loading || passkeyLoading}
              className="group mt-2 h-11 w-full rounded-xl bg-gradient-to-r from-indigo-500 via-violet-500 to-indigo-500 bg-[length:200%_100%] text-sm font-medium text-white shadow-lg shadow-indigo-500/25 transition-all hover:bg-right hover:brightness-110"
            >
              {loading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  正在验证…
                </>
              ) : (
                <>
                  进入剧场
                  <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
                </>
              )}
            </Button>

            {passkeyAvailable && (
              <>
                <div className="relative flex items-center py-0.5">
                  <div className="flex-1 border-t border-[var(--prism-border)]/70" />
                  <span className="px-2.5 text-[11px] text-[var(--prism-muted)]/75">或</span>
                  <div className="flex-1 border-t border-[var(--prism-border)]/70" />
                </div>
                <Button
                  type="button"
                  variant="outline"
                  disabled={loading || passkeyLoading}
                  onClick={handlePasskeyLogin}
                  className="h-11 w-full rounded-xl border-[var(--prism-border)] bg-[var(--prism-surface-2)]/65 text-sm font-medium"
                >
                  {passkeyLoading ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      等待设备验证…
                    </>
                  ) : (
                    <>
                      <KeyRound className="h-4 w-4 text-indigo-400" />
                      使用通行密钥登录
                    </>
                  )}
                </Button>
              </>
            )}
          </form>

          {/* 底部轻量状态栏 */}
          <div className="mt-6 flex items-center justify-between border-t border-[var(--prism-border)]/70 pt-4 text-[11px] text-[var(--prism-muted)]">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 shadow-sm shadow-emerald-400/60" />
              服务已就绪
            </span>
            <span className="font-mono opacity-80">ANI-RSS · Prism</span>
          </div>
        </div>
      </div>
    </div>
  )
}
