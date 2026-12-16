import { useEffect, useRef, useState } from 'react'
import { Check, Image as ImageIcon, Link2, Loader2, RefreshCw, Upload } from 'lucide-react'
import { toast } from 'sonner'
import type { AniItem } from '@/types/ani'
import { api, resolveCoverUrl } from '@/lib/api'
import { changedFields } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogFooter, DialogHeader } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'

interface CoverPickerDialogProps {
  open: boolean
  ani: AniItem | null
  onClose: () => void
  onSaved: () => void
}

export function CoverPickerDialog({ open, ani, onClose, onSaved }: CoverPickerDialogProps) {
  const [draftAni, setDraftAni] = useState<AniItem | null>(null)
  const [version, setVersion] = useState(0)
  const [refreshing, setRefreshing] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [saving, setSaving] = useState(false)
  const fileRef = useRef<HTMLInputElement | null>(null)
  const original = useRef<AniItem | null>(null)

  useEffect(() => {
    if (open && ani && original.current?.id !== ani.id) {
      original.current = ani
      setDraftAni(structuredClone(ani))
      setVersion(Date.now())
    } else if (!open || !ani) {
      original.current = null
      setDraftAni(null)
    }
  }, [open, ani])

  if (!draftAni) return null

  const previewUrl = `${resolveCoverUrl(draftAni)}&t=${version}`

  const handleFetchFromUrl = async () => {
    if (!draftAni.image?.trim()) {
      toast.warning('请先输入图片链接')
      return
    }
    setRefreshing(true)
    try {
      const res = await api.refreshCover(draftAni)
      if (res.data) {
        setDraftAni({ ...draftAni, cover: res.data })
        setVersion(Date.now())
        toast.success('封面拉取成功')
      }
    } finally {
      setRefreshing(false)
    }
  }

  const handleUpload = async (file: File) => {
    setUploading(true)
    try {
      const res = await api.uploadFile(file)
      if (res.data) {
        setDraftAni({ ...draftAni, cover: res.data })
        setVersion(Date.now())
        toast.success('封面上传成功')
      }
    } finally {
      setUploading(false)
    }
  }

  /** 只写封面字段，避免弹窗中的旧订阅快照覆盖后台状态。 */
  const handleSave = async () => {
    const base = original.current
    if (!base) return
    const { id, cover, image } = draftAni
    const changes = changedFields({ cover: base.cover, image: base.image }, { cover, image })
    setSaving(true)
    try {
      if (Object.keys(changes).length > 0) await api.setAni(false, { id, ...changes })
      toast.success('封面已保存')
      onSaved()
      onClose()
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="max-w-xl">
        <DialogHeader
          title="更换封面"
          description="支持通过远程图片链接拉取，或直接上传本地海报替换"
          onClose={onClose}
        />

        <div className="grid grid-cols-1 gap-4 p-5 sm:grid-cols-[144px_1fr]">
          <div className="flex flex-col items-center gap-2">
            <div className="relative h-52 w-36 overflow-hidden rounded-xl border border-[var(--prism-border)] bg-[var(--prism-surface-2)] shadow">
              {draftAni.cover ? (
                <img
                  src={previewUrl}
                  alt={draftAni.title}
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center text-[var(--prism-muted)]">
                  <ImageIcon className="h-6 w-6" />
                </div>
              )}
            </div>
            <div className="w-36 truncate text-center text-[11px] text-[var(--prism-muted)]">
              {draftAni.title}
            </div>
          </div>

          <div className="space-y-3.5">
            <div className="space-y-2 rounded-xl border border-[var(--prism-border)] bg-[var(--prism-surface-2)]/40 p-3.5">
              <div className="flex items-center gap-1.5 text-xs font-semibold">
                <Link2 className="h-3.5 w-3.5 text-indigo-400" />
                远程图片链接
              </div>
              <p className="text-[11px] text-[var(--prism-muted)]">
                输入远程封面 URL，点击拉取即可预览效果
              </p>
              <div className="flex gap-2">
                <Input
                  value={draftAni.image || ''}
                  onChange={(e) => setDraftAni({ ...draftAni, image: e.target.value })}
                  onKeyDown={(e) => e.key === 'Enter' && handleFetchFromUrl()}
                  placeholder="https://lain.bgm.tv/pic/cover/..."
                  className="font-mono"
                />
                <Button
                  variant="soft"
                  size="md"
                  disabled={refreshing || !draftAni.image?.trim()}
                  onClick={handleFetchFromUrl}
                >
                  {refreshing ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <RefreshCw className="h-3.5 w-3.5" />
                  )}
                  拉取
                </Button>
              </div>
            </div>

            <div className="space-y-2 rounded-xl border border-[var(--prism-border)] bg-[var(--prism-surface-2)]/40 p-3.5">
              <div className="flex items-center gap-1.5 text-xs font-semibold">
                <Upload className="h-3.5 w-3.5 text-indigo-400" />
                本地上传图片
              </div>
              <input
                ref={fileRef}
                type="file"
                accept=".jpg,.jpeg,.png,image/jpeg,image/png"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0]
                  if (f) void handleUpload(f)
                  e.target.value = ''
                }}
              />
              <button
                type="button"
                disabled={uploading}
                onClick={() => fileRef.current?.click()}
                className="flex w-full cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-[var(--prism-border)] bg-[var(--prism-surface)]/70 py-5 text-xs transition hover:border-indigo-500/45 disabled:opacity-50"
              >
                {uploading ? (
                  <Loader2 className="h-5 w-5 animate-spin text-indigo-400" />
                ) : (
                  <Upload className="h-5 w-5 text-indigo-400" />
                )}
                <span className="font-medium">
                  {uploading ? '正在上传…' : '点击选择本地图片'}
                </span>
                <span className="text-[11px] text-[var(--prism-muted)]">支持 JPG / JPEG / PNG</span>
              </button>
            </div>
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" size="md" onClick={onClose}>
            取消
          </Button>
          <Button variant="primary" size="md" disabled={saving} onClick={handleSave}>
            {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
            保存封面
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
