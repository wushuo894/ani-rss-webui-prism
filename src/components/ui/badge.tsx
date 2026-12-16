import * as React from 'react'
import { cva, type VariantProps } from 'class-variance-authority'
import { cn } from '@/lib/utils'

const badgeVariants = cva(
  'inline-flex shrink-0 items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-medium leading-tight',
  {
    variants: {
      variant: {
        default: 'bg-[var(--prism-surface-2)] text-[var(--prism-text)]',
        muted: 'border border-[var(--prism-border)] bg-[var(--prism-surface)] text-[var(--prism-muted)]',
        primary: 'bg-indigo-500/15 text-indigo-400',
        'primary-solid': 'bg-indigo-500 text-white',
        info: 'bg-sky-500/15 text-sky-400',
        success: 'bg-emerald-500/15 text-emerald-400',
        warning: 'bg-amber-500/15 text-amber-400',
        danger: 'bg-rose-500/15 text-rose-400',
      },
    },
    defaultVariants: {
      variant: 'default',
    },
  },
)

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />
}
