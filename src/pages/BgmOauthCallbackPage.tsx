import { useEffect, useState } from 'react'
import { CheckCircle2, Clock, ExternalLink, Loader2, XCircle } from 'lucide-react'
import type { BgmMeInfo } from '@/types/ani'
import { api } from '@/lib/api'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'

export function BgmOauthCallbackPage() {
  const [loading, setLoading] = useState(true)
  const [status, setStatus] = useState<'success' | 'error'>('success')
  const [message, setMessage] = useState('')
  const [me, setMe] = useState<BgmMeInfo | null>(null)

  useEffect(() => {
    const code = new URL(window.location.href).searchParams.get('code')
    if (!code) {
      setStatus('error')
      setMessage('缺少授权参数 code，请从设置页重新发起授权')
      setLoading(false)
      return
    }

    let cancelled = false
    ;(async () => {
      try {
        const res = await api.bgmOauthCallback(code)
        if (cancelled) return
        setStatus('success')
        setMessage(res.message || '授权已完成，现在你可以关闭此窗口')
        try {
          const meRes = await api.meBgm()
          if (!cancelled) setMe(meRes.data || null)
        } catch {
          // 账号详情读取失败不影响授权成功提示
        }
      } catch (e) {
        if (cancelled) return
        setStatus('error')
        setMessage(e instanceof Error ? e.message : '请求授权回调失败')
      } finally {
        if (!cancelled) setLoading(false)
      }
    })()

    return () => {
      cancelled = true
    }
  }, [])

  return (
    <div className="flex min-h-screen items-center justify-center bg-[var(--prism-bg)] p-4 text-[var(--prism-text)]">
      <div className="w-full max-w-lg space-y-5 rounded-3xl border border-[var(--prism-border)] bg-[var(--prism-surface)] p-6 shadow-2xl">
        {/* 状态头部 */}
        <div className="flex items-center gap-4">
          <div
            className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border ${
              loading
                ? 'border-indigo-500/30 bg-indigo-500/12 text-indigo-400'
                : status === 'success'
                  ? 'border-emerald-500/30 bg-emerald-500/12 text-emerald-400'
                  : 'border-rose-500/30 bg-rose-500/12 text-rose-400'
            }`}
          >
            {loading ? (
              <Loader2 className="h-6 w-6 animate-spin" />
            ) : status === 'success' ? (
              <CheckCircle2 className="h-6 w-6" />
            ) : (
              <XCircle className="h-6 w-6" />
            )}
          </div>
          <div className="min-w-0 flex-1">
            <h1 className="text-base font-semibold">
              {loading
                ? '正在验证 Bangumi 授权…'
                : status === 'success'
                  ? 'Bangumi 授权成功'
                  : 'Bangumi 授权失败'}
            </h1>
            <p className="mt-1 text-xs leading-relaxed text-[var(--prism-muted)]">
              {loading
                ? '请稍候，正在同步账号信息'
                : message ||
                  (status === 'success'
                    ? '授权已完成，现在你可以关闭此窗口'
                    : '请返回设置页重新发起授权')}
            </p>
          </div>
        </div>

        {/* 账号信息卡 */}
        {me && (
          <div className="space-y-3 rounded-2xl border border-[var(--prism-border)] bg-[var(--prism-surface-2)]/55 p-4">
            <div className="flex items-center gap-3">
              {me.avatar?.large ? (
                <img
                  src={me.avatar.large}
                  alt={me.nickname || me.username || 'Bangumi'}
                  className="h-14 w-14 shrink-0 rounded-full border border-[var(--prism-border)] object-cover"
                />
              ) : (
                <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-indigo-500/20 text-lg font-semibold text-indigo-400">
                  {(me.nickname || me.username || String(me.id || 'B')).slice(0, 1).toUpperCase()}
                </div>
              )}
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="truncate text-sm font-semibold">
                    {me.nickname || me.username || me.id}
                  </span>
                  {me.username && me.nickname && me.username !== me.nickname && (
                    <span className="text-xs text-[var(--prism-muted)]">@{me.username}</span>
                  )}
                </div>
                <p className="mt-0.5 line-clamp-2 text-xs text-[var(--prism-muted)]">
                  {me.sign || '暂无个性签名'}
                </p>
              </div>
              {typeof me.expiresDays === 'number' && (
                <Badge variant={me.expiresDays > 3 ? 'success' : 'warning'} className="shrink-0">
                  <Clock className="h-3 w-3" />
                  剩余 {me.expiresDays} 天
                </Badge>
              )}
            </div>

            <div className="grid grid-cols-1 gap-2 border-t border-[var(--prism-border)]/70 pt-3 text-xs sm:grid-cols-2">
              {me.url && (
                <div className="sm:col-span-2">
                  <div className="text-[11px] text-[var(--prism-muted)]">个人主页</div>
                  <a
                    href={me.url}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-0.5 inline-flex items-center gap-1 font-mono text-indigo-400 hover:underline"
                  >
                    <span className="truncate">{me.url}</span>
                    <ExternalLink className="h-3 w-3 shrink-0" />
                  </a>
                </div>
              )}
              {me.email && (
                <div>
                  <div className="text-[11px] text-[var(--prism-muted)]">绑定邮箱</div>
                  <div className="mt-0.5 truncate">{me.email}</div>
                </div>
              )}
              {me.regTime && (
                <div>
                  <div className="text-[11px] text-[var(--prism-muted)]">注册日期</div>
                  <div className="mt-0.5 font-mono">{me.regTime}</div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* 底部操作 */}
        <div className="flex items-center justify-between gap-2 border-t border-[var(--prism-border)] pt-4">
          <span className="text-[11px] text-[var(--prism-muted)]">ANI-RSS · Bangumi OAuth</span>
          <div className="flex items-center gap-2">
            {me?.url && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => window.open(me.url, '_blank', 'noopener,noreferrer')}
              >
                <ExternalLink className="h-3.5 w-3.5" />
                访问主页
              </Button>
            )}
            <Button variant="primary" size="sm" onClick={() => window.close()}>
              关闭窗口
            </Button>
          </div>
        </div>
      </div>
    </div>
  )
}
