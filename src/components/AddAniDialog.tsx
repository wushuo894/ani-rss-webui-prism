import { useEffect, useState } from 'react'
import { Compass, Eye, Link2, Loader2, Plus, Sparkles, Star } from 'lucide-react'
import { toast } from 'sonner'
import type { AniItem } from '@/types/ani'
import { api, resolveCoverUrl } from '@/lib/api'
import { detectRssType } from '@/lib/rss'
import {
  AniFormEditor,
  applyAniDraft,
  buildAniDraft,
  getAniDraftError,
  type AniDraft,
} from '@/components/AniFormEditor'
import { PreviewAniDialog } from '@/components/PreviewAniDialog'
import { Alert } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogFooter, DialogHeader } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'

interface AddAniDialogProps {
  open: boolean
  initialParsed?: AniItem | null
  onClose: () => void
  onAdded: (ani: AniItem) => void
  onGoDiscover?: () => void
}

export function AddAniDialog({
  open,
  initialParsed = null,
  onClose,
  onAdded,
  onGoDiscover,
}: AddAniDialogProps) {
  const [rssUrl, setRssUrl] = useState('')
  const [bgmUrl, setBgmUrl] = useState('')
  const [parsing, setParsing] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [baseAni, setBaseAni] = useState<AniItem | null>(null)
  const [draft, setDraft] = useState<AniDraft | null>(null)
  const [duplicateWarning, setDuplicateWarning] = useState(false)
  const [previewOpen, setPreviewOpen] = useState(false)

  useEffect(() => {
    if (!open) {
      setRssUrl('')
      setBgmUrl('')
      setBaseAni(null)
      setDraft(null)
      setDuplicateWarning(false)
      setPreviewOpen(false)
      return
    }
    if (initialParsed) {
      setRssUrl(initialParsed.url || '')
      setBaseAni(initialParsed)
      setDraft(buildAniDraft(initialParsed))
      setDuplicateWarning(false)
    }
  }, [open, initialParsed])

  /** 识别手动添加的 RSS，其他来源用用户指定的 Bangumi 条目解析。 */
  const handleParse = async () => {
    if (parsing) return
    const url = rssUrl.trim()
    let parsedUrl: URL
    try {
      parsedUrl = new URL(url)
      if (!['http:', 'https:'].includes(parsedUrl.protocol)) throw new Error()
    } catch {
      toast.warning('请输入有效的 RSS 链接')
      return
    }
    const type = detectRssType(parsedUrl)
    if (type === 'other' && !bgmUrl.trim()) {
      toast.warning('请填写该 RSS 对应的 Bangumi 条目链接')
      return
    }
    setParsing(true)
    setBaseAni(null)
    setDraft(null)
    setDuplicateWarning(false)
    try {
      const res = await api.rssToAni({ url, type, bgmUrl: bgmUrl.trim() || undefined })
      if (res.data) {
        setBaseAni(res.data)
        setDraft(buildAniDraft(res.data))
        toast.success('RSS 解析成功')
      }
    } finally {
      setParsing(false)
    }
  }

  const handleSubmit = async (override = false) => {
    if (!baseAni || !draft) return
    const error = getAniDraftError(draft)
    if (error) {
      toast.warning(error)
      return
    }
    setSubmitting(true)
    try {
      const payload = applyAniDraft(baseAni, draft)
      await api.addAni(payload, override)
      toast.success(`已添加订阅「${draft.title || baseAni.title}」`)
      onAdded(payload)
      onClose()
    } catch (e) {
      const msg = e instanceof Error ? e.message : '添加失败'
      if (!override && /已存在|重复|exists/i.test(msg)) {
        setDuplicateWarning(true)
        toast.warning(msg)
      } else {
        toast.error(msg)
      }
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="flex max-h-[88vh] max-w-2xl flex-col">
        <DialogHeader
          title={initialParsed ? '确认并预览订阅' : '添加订阅'}
          description={
            initialParsed
              ? '与订阅编辑共用同一套配置，可随时预览剧集匹配与备用 RSS 后确认添加'
              : '粘贴 Mikan / Nyaa / AniBT RSS 链接自动解析，支持完整配置与剧集预览'
          }
          onClose={onClose}
        />

        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          {!initialParsed && (
            <div className="space-y-2">
              <div className="flex gap-2">
                <div className="relative flex-1">
                  <Link2 className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[var(--prism-muted)]" />
                  <Input
                    value={rssUrl}
                    disabled={parsing || submitting}
                    onChange={(e) => {
                      setRssUrl(e.target.value)
                      setBaseAni(null)
                      setDraft(null)
                    }}
                    onKeyDown={(e) => e.key === 'Enter' && handleParse()}
                    placeholder="https://mikanani.me/RSS/Bangumi?bangumiId=...&subgroupid=..."
                    className="pl-8 font-mono"
                  />
                </div>
                <Button variant="primary" size="md" disabled={parsing || submitting} onClick={handleParse}>
                  {parsing ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Sparkles className="h-3.5 w-3.5" />
                  )}
                  {parsing ? '解析中…' : '解析 RSS'}
                </Button>
              </div>
              <Input
                value={bgmUrl}
                disabled={parsing || submitting}
                onChange={(e) => {
                  setBgmUrl(e.target.value)
                  setBaseAni(null)
                  setDraft(null)
                }}
                aria-label="Bangumi 条目链接"
                placeholder="Bangumi 条目链接（Nyaa 等自定义 RSS 必填）"
              />
            </div>
          )}

          {!baseAni || !draft ? (
            <div className="rounded-2xl border border-dashed border-[var(--prism-border)] bg-[var(--prism-surface-2)]/35 px-5 py-10 text-center">
              <div className="text-xs text-[var(--prism-muted)]">
                粘贴任意番剧 RSS 地址并点击「解析 RSS」，将自动识别番剧封面、季度、总集数与匹配剧集
              </div>
              {onGoDiscover && (
                <Button
                  variant="outline"
                  size="sm"
                  className="mt-4 text-indigo-400"
                  onClick={() => {
                    onClose()
                    onGoDiscover()
                  }}
                >
                  <Compass className="h-3.5 w-3.5" />
                  没有 RSS 链接？去「发现」页直接搜番
                </Button>
              )}
            </div>
          ) : (
            <div className="space-y-4">
              {/* 封面摘要头卡 */}
              <div className="flex items-center gap-3.5 rounded-2xl border border-[var(--prism-border)] bg-[var(--prism-surface-2)]/50 p-3">
                <img
                  src={resolveCoverUrl(baseAni)}
                  alt={draft.title || baseAni.title}
                  className="h-20 w-14 shrink-0 rounded-lg object-cover shadow"
                />
                <div className="min-w-0 flex-1">
                  <div className="line-clamp-2 text-sm font-semibold leading-snug">
                    {draft.title || baseAni.title}
                  </div>
                  <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                    <Badge variant="default">第 {draft.season} 季</Badge>
                    {draft.subgroup && <Badge variant="muted">{draft.subgroup}</Badge>}
                    {draft.totalEpisodeNumber > 0 && (
                      <Badge variant="muted" className="font-mono">
                        共 {draft.totalEpisodeNumber} 集
                      </Badge>
                    )}
                    {baseAni.score ? (
                      <Badge variant="warning" className="font-mono">
                        <Star className="h-3 w-3 fill-current" />
                        {Number(baseAni.score).toFixed(1)}
                      </Badge>
                    ) : null}
                  </div>
                </div>
                <Button variant="soft" size="sm" onClick={() => setPreviewOpen(true)}>
                  <Eye className="h-3.5 w-3.5" />
                  剧集预览
                </Button>
              </div>

              <AniFormEditor
                key={baseAni.id}
                baseAni={baseAni}
                draft={draft}
                onChange={(update) => setDraft((current) => current ? update(current) : current)}
                defaultCollapseAdvanced
              />

              {duplicateWarning && (
                <Alert variant="warning" className="items-center justify-between">
                  <span>检测到同名订阅已存在，是否覆盖原订阅配置？</span>
                  <Button
                    variant="warning"
                    size="xs"
                    disabled={submitting}
                    onClick={() => handleSubmit(true)}
                  >
                    确认覆盖
                  </Button>
                </Alert>
              )}
            </div>
          )}
        </div>

        {baseAni && draft && (
          <DialogFooter className="justify-between">
            <Button variant="soft" size="md" onClick={() => setPreviewOpen(true)}>
              <Eye className="h-3.5 w-3.5" />
              预览剧集
            </Button>
            <div className="flex items-center gap-2">
              <Button variant="outline" size="md" onClick={onClose}>
                取消
              </Button>
              <Button variant="primary" size="md" disabled={submitting} onClick={() => handleSubmit(false)}>
                {submitting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Plus className="h-3.5 w-3.5" />}
                {submitting ? '添加中…' : '确认添加订阅'}
              </Button>
            </div>
          </DialogFooter>
        )}

        <PreviewAniDialog
          open={previewOpen}
          ani={baseAni && draft ? applyAniDraft(baseAni, draft) : null}
          onClose={() => setPreviewOpen(false)}
        />
      </DialogContent>
    </Dialog>
  )
}
