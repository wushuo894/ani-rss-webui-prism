import { useState, type FormEvent } from 'react'
import { Eye, EyeOff, Lock, Sparkles, User } from 'lucide-react'
import { toast } from 'sonner'
import { api, setAuthToken } from '@/lib/api'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'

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
  onSuccess: () => void
}

export function LoginView({ onSuccess }: LoginViewProps) {
  const initial = loadRememberState()
  const [username, setUsername] = useState(initial.username)
  const [password, setPassword] = useState(initial.password)
  const [remember, setRemember] = useState(initial.remember)
  const [showPassword, setShowPassword] = useState(false)
  const [loading, setLoading] = useState(false)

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
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-[var(--prism-bg)] px-4">
      {/* 棱镜背景柔光 */}
      <div
        aria-hidden
        className="pointer-events-none absolute -top-32 left-1/2 h-[420px] w-[640px] -translate-x-1/2 rounded-full bg-gradient-to-tr from-indigo-600/25 via-fuchsia-500/15 to-cyan-400/20 blur-3xl"
      />

      <div className="relative w-full max-w-sm rounded-2xl border border-[var(--prism-border)] bg-[var(--prism-surface)]/90 p-7 shadow-2xl backdrop-blur-xl">
        <div className="mb-7 flex flex-col items-center text-center">
          <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-500 via-violet-500 to-cyan-400 text-white shadow-lg shadow-indigo-500/25">
            <Sparkles className="h-6 w-6" />
          </div>
          <h1 className="text-xl font-semibold tracking-tight">ANI-RSS · Prism</h1>
          <p className="mt-1 text-xs text-[var(--prism-muted)]">流媒体剧场与极简追番指挥台</p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-[var(--prism-muted)]">用户名</label>
            <div className="relative">
              <User className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[var(--prism-muted)]" />
              <Input
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                autoComplete="username"
                placeholder="admin"
                className="h-10 pr-3 pl-9 text-sm"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-[var(--prism-muted)]">密码</label>
            <div className="relative">
              <Lock className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[var(--prism-muted)]" />
              <Input
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="current-password"
                placeholder="输入登录密码"
                className="h-10 pr-9 pl-9 text-sm"
              />
              <button
                type="button"
                tabIndex={-1}
                onClick={() => setShowPassword((v) => !v)}
                className="absolute top-1/2 right-2.5 flex h-6 w-6 -translate-y-1/2 cursor-pointer items-center justify-center rounded-md text-[var(--prism-muted)] transition hover:text-[var(--prism-text)]"
                aria-label={showPassword ? '隐藏密码' : '显示密码'}
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          <div className="flex items-center justify-between pt-0.5">
            <label className="inline-flex cursor-pointer select-none items-center gap-2 text-xs text-[var(--prism-muted)] hover:text-[var(--prism-text)]">
              <Checkbox
                checked={remember}
                onCheckedChange={(val) => handleRememberChange(val === true)}
              />
              记住密码
            </label>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="mt-1 flex h-10 w-full cursor-pointer items-center justify-center rounded-xl bg-gradient-to-r from-indigo-500 to-violet-500 text-sm font-medium text-white shadow-lg shadow-indigo-500/25 transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {loading ? '正在验证…' : '进入剧场'}
          </button>
        </form>
      </div>
    </div>
  )
}
