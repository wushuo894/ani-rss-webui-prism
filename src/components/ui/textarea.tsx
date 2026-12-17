import type { ComponentPropsWithoutRef } from 'react'
import { cn } from '@/lib/utils'

export function Textarea({ className, ...props }: ComponentPropsWithoutRef<'textarea'>) {
  return (
    <textarea
      className={cn(
        'flex w-full rounded-xl border border-[var(--prism-border)] bg-[var(--prism-surface-2)] p-2.5 font-mono text-xs text-[var(--prism-text)] outline-none transition placeholder:text-[var(--prism-muted)]/75 hover:border-indigo-500/35 focus:border-indigo-500/70 focus:ring-2 focus:ring-indigo-500/20 disabled:cursor-not-allowed disabled:opacity-50',
        className,
      )}
      {...props}
    />
  )
}
