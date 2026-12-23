import { useCallback, useEffect, useState } from 'react'
import { AlertCircle, Cloud, KeyRound, Loader2, Pencil, Plus, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { api } from '@/lib/api'
import {
  formatPasskeyError,
  getPasskeyUnsupportedReason,
  startPasskeyRegistration,
} from '@/lib/passkey'
import type { PasskeyItem } from '@/types/ani'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogFooter, DialogHeader } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'

function formatTimestamp(ts?: number): string {
  if (!ts) return '尚未使用'
  const d = new Date(ts)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`
}

export function PasskeySettingsCard() {
  const unsupportedReason = getPasskeyUnsupportedReason()
  const [list, setList] = useState<PasskeyItem[]>([])
  const [loading, setLoading] = useState(false)
  const [registering, setRegistering] = useState(false)

  const [renameTarget, setRenameTarget] = useState<PasskeyItem | null>(null)
  const [renameValue, setRenameValue] = useState('')
  const [renaming, setRenaming] = useState(false)

  const [deleteTarget, setDeleteTarget] = useState<PasskeyItem | null>(null)
  const [deleting, setDeleting] = useState(false)

  const loadList = useCallback(async () => {
    setLoading(true)
    try {
      const res = await api.passkeyList()
      setList(Array.isArray(res.data) ? res.data : [])
    } catch {
      // 错误提示由 api 层统一处理
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadList()
  }, [loadList])

  const handleRegister = async () => {
    setRegistering(true)
    try {
      const optRes = await api.passkeyRegisterOptions()
      const { challengeId, publicKey } = optRes.data
      const credential = await startPasskeyRegistration(publicKey)
      await api.passkeyRegisterVerify({
        challengeId,
        ...credential,
      })
      toast.success('通行密钥添加成功')
      await loadList()
    } catch (err) {
      if (err instanceof Error && (err.name === 'PasskeyError' || err instanceof DOMException)) {
        toast.error(formatPasskeyError(err))
      }
    } finally {
      setRegistering(false)
    }
  }

  const handleRenameSubmit = async () => {
    if (!renameTarget) return
    const trimmed = renameValue.trim()
    if (!trimmed) {
      toast.warning('名称不能为空')
      return
    }
    setRenaming(true)
    try {
      await api.passkeyRename(renameTarget.id, trimmed)
      toast.success('已重命名通行密钥')
      setRenameTarget(null)
      await loadList()
    } finally {
      setRenaming(false)
    }
  }

  const handleDeleteConfirm = async () => {
    if (!deleteTarget) return
    setDeleting(true)
    try {
      await api.passkeyDelete(deleteTarget.id)
      toast.success('已删除通行密钥')
      setDeleteTarget(null)
      await loadList()
    } finally {
      setDeleting(false)
    }
  }

  return (
    <section className="rounded-2xl border border-[var(--prism-border)] bg-[var(--prism-surface)] p-4">
      <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-[var(--prism-text)]">Passkey 通行密钥</h3>
          <p className="mt-0.5 text-xs text-[var(--prism-muted)]">
            使用设备生物识别或安全密钥免密登录，凭据保存于 passkeys.json 并随备份迁移
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={Boolean(unsupportedReason) || registering}
          onClick={handleRegister}
        >
          {registering ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Plus className="h-3.5 w-3.5" />
          )}
          添加通行密钥
        </Button>
      </div>

      {unsupportedReason && (
        <div className="mb-3 flex items-start gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-300">
          <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span>{unsupportedReason}</span>
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center gap-2 py-6 text-xs text-[var(--prism-muted)]">
          <Loader2 className="h-4 w-4 animate-spin" />
          正在加载通行密钥…
        </div>
      ) : list.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[var(--prism-border)] py-6 text-center text-xs text-[var(--prism-muted)]">
          尚未绑定通行密钥
        </div>
      ) : (
        <div className="space-y-2">
          {list.map((item) => (
            <div
              key={item.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--prism-border)] bg-[var(--prism-surface-2)]/50 px-3.5 py-2.5"
            >
              <div className="flex min-w-0 flex-1 items-start gap-2.5">
                <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-indigo-500/25 bg-indigo-500/12 text-indigo-400">
                  <KeyRound className="h-4 w-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="truncate text-sm font-medium text-[var(--prism-text)]">
                      {item.name}
                    </span>
                    <Badge variant="muted" className="font-mono text-[10px]">
                      {item.rpId}
                    </Badge>
                    {item.backupState && (
                      <Badge variant="success" className="gap-1 text-[10px]">
                        <Cloud className="h-2.5 w-2.5" />
                        已同步
                      </Badge>
                    )}
                  </div>
                  <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-[var(--prism-muted)]">
                    <span>创建：{formatTimestamp(item.createdAt)}</span>
                    <span className="opacity-40">·</span>
                    <span>最近使用：{formatTimestamp(item.lastUsedAt)}</span>
                  </div>
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-1">
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  aria-label="重命名通行密钥"
                  onClick={() => {
                    setRenameTarget(item)
                    setRenameValue(item.name)
                  }}
                >
                  <Pencil className="h-3.5 w-3.5" />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  aria-label="删除通行密钥"
                  className="text-rose-400 hover:bg-rose-500/12 hover:text-rose-300"
                  onClick={() => setDeleteTarget(item)}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* 重命名弹窗 */}
      <Dialog open={Boolean(renameTarget)} onOpenChange={(open) => !open && setRenameTarget(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader title="重命名通行密钥" onClose={() => setRenameTarget(null)} />
          <div className="p-5">
            <Input
              autoFocus
              maxLength={64}
              value={renameValue}
              onChange={(e) => setRenameValue(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleRenameSubmit()}
              placeholder="输入设备备注名"
            />
          </div>
          <DialogFooter>
            <Button variant="outline" size="sm" onClick={() => setRenameTarget(null)}>
              取消
            </Button>
            <Button size="sm" disabled={renaming} onClick={handleRenameSubmit}>
              {renaming && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              保存
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* 删除确认弹窗 */}
      <Dialog open={Boolean(deleteTarget)} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader title="删除通行密钥" onClose={() => setDeleteTarget(null)} />
          <div className="p-5 text-xs leading-relaxed text-[var(--prism-muted)]">
            确定删除通行密钥「<span className="font-medium text-[var(--prism-text)]">{deleteTarget?.name}</span>」吗？删除后该设备将无法继续使用此密钥登录。
          </div>
          <DialogFooter>
            <Button variant="outline" size="sm" onClick={() => setDeleteTarget(null)}>
              取消
            </Button>
            <Button variant="danger" size="sm" disabled={deleting} onClick={handleDeleteConfirm}>
              {deleting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              确认删除
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  )
}
