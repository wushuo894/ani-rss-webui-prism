import { useEffect, useState } from 'react'
import { Ban, Loader2, Save, Star } from 'lucide-react'
import { toast } from 'sonner'
import type { AniItem } from '@/types/ani'
import { api } from '@/lib/api'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogFooter, DialogHeader } from '@/components/ui/dialog'

const RATE_TEXTS = [
  '不忍直视 1 (请谨慎评价)',
  '很差 2',
  '差 3',
  '较差 4',
  '不过不失 5',
  '还行 6',
  '推荐 7',
  '力荐 8',
  '神作 9',
  '超神作 10 (请谨慎评价)',
]

interface BgmRateDialogProps {
  open: boolean
  ani: AniItem | null
  onClose: () => void
  onRated?: () => void
}

export function BgmRateDialog({ open, ani, onClose, onRated }: BgmRateDialogProps) {
  const [score, setScore] = useState(0)
  const [hoverScore, setHoverScore] = useState(0)
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!open || !ani) {
      setScore(0)
      setHoverScore(0)
      return
    }
    setLoading(true)
    const queryAni: Partial<AniItem> = { ...ani, score: undefined }
    api
      .rate(queryAni)
      .then((res) => {
        setScore(Number(res.data) || 0)
      })
      .finally(() => {
        setLoading(false)
      })
  }, [open, ani])

  if (!ani) return null

  const displayScore = hoverScore || score

  const handleSave = async () => {
    setSaving(true)
    try {
      const res = await api.setRate({ ...ani, score })
      setScore(Number(res.data) || score)
      toast.success(res.message || '评分已保存')
      onRated?.()
      onClose()
    } finally {
      setSaving(false)
    }
  }

  const handleClear = async () => {
    setSaving(true)
    try {
      const res = await api.setRate({ ...ani, score: 0 })
      setScore(Number(res.data) || 0)
      toast.success('已清空评分')
      onRated?.()
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="max-w-sm">
        <DialogHeader title="Bangumi 评分" description={ani.title} onClose={onClose} />

        <div className="space-y-4 p-5">
          {loading ? (
            <div className="flex items-center justify-center gap-2 py-10 text-xs text-[var(--prism-muted)]">
              <Loader2 className="h-4 w-4 animate-spin text-amber-400" />
              正在获取当前 Bangumi 评分…
            </div>
          ) : (
            <>
              <div className="flex flex-col items-center gap-2 rounded-2xl border border-[var(--prism-border)] bg-gradient-to-b from-amber-500/10 to-[var(--prism-surface-2)]/50 px-4 py-5">
                <div className="flex items-baseline gap-1 font-mono tabular-nums">
                  <span
                    className={`text-4xl font-bold ${
                      displayScore > 0 ? 'text-amber-400' : 'text-[var(--prism-muted)]/50'
                    }`}
                  >
                    {displayScore > 0 ? displayScore : '--'}
                  </span>
                  {displayScore > 0 && (
                    <span className="text-xs text-[var(--prism-muted)]">/ 10</span>
                  )}
                </div>
                <Badge variant="muted" className="rounded-full px-3 py-0.5 text-[11px]">
                  {displayScore > 0 ? RATE_TEXTS[displayScore - 1] : '点击下方星级进行评分'}
                </Badge>
              </div>

              <div
                className="flex items-center justify-center gap-1 py-1"
                onMouseLeave={() => setHoverScore(0)}
              >
                {Array.from({ length: 10 }, (_, idx) => {
                  const val = idx + 1
                  const active = val <= displayScore
                  return (
                    <button
                      key={val}
                      type="button"
                      disabled={saving}
                      onMouseEnter={() => setHoverScore(val)}
                      onClick={() => setScore(val)}
                      aria-label={`${val} 分`}
                      className="cursor-pointer p-0.5 transition hover:scale-110 disabled:opacity-50"
                    >
                      <Star
                        className={`h-6 w-6 transition ${
                          active
                            ? 'fill-amber-400 text-amber-400'
                            : 'text-[var(--prism-muted)]/40'
                        }`}
                      />
                    </button>
                  )
                })}
              </div>
            </>
          )}
        </div>

        {!loading && (
          <DialogFooter className="justify-between">
            <Button variant="danger" size="md" disabled={saving || !score} onClick={handleClear}>
              <Ban className="h-3.5 w-3.5" />
              清空评分
            </Button>
            <Button variant="warning" size="md" disabled={saving || !score} onClick={handleSave}>
              {saving ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Save className="h-3.5 w-3.5" />
              )}
              保存评分
            </Button>
          </DialogFooter>
        )}
      </DialogContent>
    </Dialog>
  )
}
