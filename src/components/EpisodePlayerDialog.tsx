import { useMemo, useRef } from 'react'
import {
  ChevronLeft,
  ChevronRight,
  Copy,
  ExternalLink,
  FastForward,
  Play,
} from 'lucide-react'
import { toast } from 'sonner'
import type { PlayItem } from '@/types/ani'
import { toApiFile } from '@/lib/api'
import { Button, buttonVariants } from '@/components/ui/button'
import { Dialog, DialogContent, DialogHeader } from '@/components/ui/dialog'

interface EpisodePlayerDialogProps {
  aniTitle: string
  episodes: PlayItem[]
  episode: PlayItem | null
  onSelectEpisode: (ep: PlayItem) => void
  onClose: () => void
}

/** 独立剧场播放弹窗，支持切集、跳过 OP、复制直链与外部播放器唤起。 */
export function EpisodePlayerDialog({
  aniTitle,
  episodes,
  episode,
  onSelectEpisode,
  onClose,
}: EpisodePlayerDialogProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null)

  const src = useMemo(() => (episode ? toApiFile(episode.filename) : ''), [episode])

  const currentIndex = useMemo(() => {
    if (!episode) return -1
    return episodes.findIndex((item) => item.filename === episode.filename)
  }, [episodes, episode])

  const prevEpisode = currentIndex > 0 ? episodes[currentIndex - 1] : null
  const nextEpisode =
    currentIndex >= 0 && currentIndex < episodes.length - 1 ? episodes[currentIndex + 1] : null

  const externalPlayers = useMemo(() => {
    if (!episode || !src) return []
    const epLabel = episode.title || episode.name
    const playTitle = aniTitle && epLabel && epLabel !== aniTitle ? `${aniTitle} · ${epLabel}` : epLabel || aniTitle
    return [
      { name: 'AniKino', href: `anikino://play?url=${encodeURIComponent(src)}&title=${encodeURIComponent(playTitle)}` },
      { name: 'PotPlayer', href: `potplayer://${src}` },
      { name: 'IINA', href: `iina://weblink?url=${encodeURIComponent(src)}` },
      { name: 'VLC', href: `vlc://${src}` },
      { name: 'MPV', href: `mpvplay://${src}` },
      { name: 'Infuse', href: `infuse://x-callback-url/play?url=${encodeURIComponent(src)}` },
      { name: '弹弹Play', href: `ddplay:${encodeURIComponent(src)}|filePath=${episode.name}` },
    ]
  }, [aniTitle, episode, src])

  const handleSkipOp = () => {
    if (!videoRef.current) return
    videoRef.current.currentTime += 85
    toast.info('已快进 85 秒')
  }

  const handleCopyStreamUrl = async () => {
    if (!src) return
    try {
      await navigator.clipboard.writeText(src)
      toast.success('已复制直链地址')
    } catch {
      toast.error('复制失败，请手动复制')
    }
  }

  const description = [
    aniTitle,
    episode?.formatSize,
    currentIndex >= 0 ? `第 ${currentIndex + 1} / ${episodes.length} 集` : '',
  ]
    .filter(Boolean)
    .join(' · ')

  return (
    <Dialog open={Boolean(episode)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="flex max-h-[92vh] max-w-5xl flex-col">
        <DialogHeader
          title={episode?.title || episode?.name || '在线播放'}
          description={description}
          onClose={onClose}
        />

        {episode && (
          <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
            {/* 视频播放区 */}
            <div className="flex items-center justify-center bg-black">
              <video
                ref={videoRef}
                key={src}
                src={src}
                controls
                autoPlay
                playsInline
                className="aspect-video max-h-[62vh] w-full bg-black"
              />
            </div>

            {/* 播放控制与外部播放器 */}
            <div className="space-y-3 border-t border-[var(--prism-border)] bg-[var(--prism-surface)] p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  {episodes.length > 1 && (
                    <>
                      <Button
                        variant="secondary"
                        size="sm"
                        disabled={!prevEpisode}
                        onClick={() => prevEpisode && onSelectEpisode(prevEpisode)}
                      >
                        <ChevronLeft className="h-3.5 w-3.5" />
                        上一集
                      </Button>
                      <Button
                        variant="secondary"
                        size="sm"
                        disabled={!nextEpisode}
                        onClick={() => nextEpisode && onSelectEpisode(nextEpisode)}
                      >
                        下一集
                        <ChevronRight className="h-3.5 w-3.5" />
                      </Button>
                    </>
                  )}
                  <Button variant="soft" size="sm" onClick={handleSkipOp}>
                    <FastForward className="h-3.5 w-3.5" />
                    跳过 OP (+85s)
                  </Button>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <Button variant="secondary" size="sm" onClick={handleCopyStreamUrl}>
                    <Copy className="h-3.5 w-3.5" />
                    复制直链
                  </Button>
                  <a
                    href={src}
                    target="_blank"
                    rel="noreferrer"
                    className={buttonVariants({ variant: 'outline', size: 'sm' })}
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    新标签打开
                  </a>
                </div>
              </div>

              {/* 外部播放器快捷栏 */}
              <div className="flex flex-wrap items-center gap-1.5 border-t border-[var(--prism-border)] pt-3">
                <span className="mr-1 text-[11px] text-[var(--prism-muted)]">外部播放器</span>
                {externalPlayers.map((p) => (
                  <a
                    key={p.name}
                    href={p.href}
                    className="rounded-lg border border-[var(--prism-border)] bg-[var(--prism-surface-2)] px-2.5 py-1 text-[11px] font-medium text-[var(--prism-muted)] transition hover:border-indigo-500/45 hover:text-[var(--prism-text)]"
                  >
                    {p.name}
                  </a>
                ))}
              </div>

              {/* 快捷选集 */}
              {episodes.length > 1 && (
                <div className="space-y-1.5 border-t border-[var(--prism-border)] pt-3">
                  <div className="text-[11px] text-[var(--prism-muted)]">选集 ({episodes.length})</div>
                  <div className="flex max-h-28 flex-wrap gap-1.5 overflow-y-auto">
                    {episodes.map((ep) => {
                      const active = ep.filename === episode.filename
                      return (
                        <button
                          key={ep.filename}
                          type="button"
                          onClick={() => onSelectEpisode(ep)}
                          className={`inline-flex max-w-full cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs transition ${
                            active
                              ? 'border-indigo-500/60 bg-indigo-500/15 font-medium text-indigo-400'
                              : 'border-[var(--prism-border)] bg-[var(--prism-surface-2)]/60 text-[var(--prism-muted)] hover:border-indigo-500/35 hover:text-[var(--prism-text)]'
                          }`}
                        >
                          {active && <Play className="h-3 w-3 shrink-0 fill-current" />}
                          <span className="truncate">{ep.title || ep.name}</span>
                        </button>
                      )
                    })}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}
