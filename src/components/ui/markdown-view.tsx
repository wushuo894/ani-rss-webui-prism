import Markdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { cn } from '@/lib/utils'

interface MarkdownViewProps {
  content: string
  className?: string
}

export function MarkdownView({ content, className }: MarkdownViewProps) {
  return (
    <div
      className={cn(
        'space-y-2.5 text-xs leading-relaxed text-[var(--prism-muted)]',
        '[&_h1]:pt-1 [&_h1]:text-sm [&_h1]:font-bold [&_h1]:text-[var(--prism-text)] [&_h1:first-child]:pt-0',
        '[&_h2]:pt-1 [&_h2]:text-[13px] [&_h2]:font-semibold [&_h2]:text-[var(--prism-text)] [&_h2:first-child]:pt-0',
        '[&_h3]:pt-1 [&_h3]:text-xs [&_h3]:font-semibold [&_h3]:text-[var(--prism-text)] [&_h3:first-child]:pt-0',
        '[&_h4]:pt-1 [&_h4]:text-xs [&_h4]:font-medium [&_h4]:text-[var(--prism-text)] [&_h4:first-child]:pt-0',
        '[&_strong]:font-semibold [&_strong]:text-[var(--prism-text)]',
        '[&_ul]:list-disc [&_ul]:space-y-1.5 [&_ul]:pl-4 [&_ul_ul]:mt-1.5',
        '[&_ol]:list-decimal [&_ol]:space-y-1.5 [&_ol]:pl-4 [&_ol_ol]:mt-1.5',
        '[&_li::marker]:text-indigo-400',
        '[&_hr]:my-3 [&_hr]:border-[var(--prism-border)]',
        '[&_blockquote]:border-l-2 [&_blockquote]:border-indigo-500/50 [&_blockquote]:bg-indigo-500/6 [&_blockquote]:py-1.5 [&_blockquote]:pr-3 [&_blockquote]:pl-3',
        '[&_pre]:overflow-x-auto [&_pre]:rounded-xl [&_pre]:border [&_pre]:border-[var(--prism-border)] [&_pre]:bg-black/35 [&_pre]:p-3 [&_pre]:font-mono [&_pre]:text-[11px] [&_pre]:text-zinc-200',
        '[&_:not(pre)>code]:rounded-md [&_:not(pre)>code]:border [&_:not(pre)>code]:border-[var(--prism-border)] [&_:not(pre)>code]:bg-[var(--prism-surface)] [&_:not(pre)>code]:px-1.5 [&_:not(pre)>code]:py-0.5 [&_:not(pre)>code]:font-mono [&_:not(pre)>code]:text-[11px] [&_:not(pre)>code]:text-indigo-300',
        '[&_table]:w-full [&_table]:border-collapse [&_th]:border [&_th]:border-[var(--prism-border)] [&_th]:bg-[var(--prism-surface)] [&_th]:px-2.5 [&_th]:py-1.5 [&_th]:text-left [&_th]:font-semibold [&_th]:text-[var(--prism-text)] [&_td]:border [&_td]:border-[var(--prism-border)] [&_td]:px-2.5 [&_td]:py-1.5',
        className,
      )}
    >
      <Markdown
        remarkPlugins={[remarkGfm]}
        components={{
          a: ({ className: linkClass, ...props }) => (
            <a
              {...props}
              target="_blank"
              rel="noopener noreferrer"
              className={cn('text-indigo-400 underline-offset-2 hover:underline', linkClass)}
            />
          ),
        }}
      >
        {content}
      </Markdown>
    </div>
  )
}
