import * as React from 'react'
import { cva, type VariantProps } from 'class-variance-authority'
import { cn } from '@/lib/utils'

const buttonVariants = cva(
  'inline-flex shrink-0 cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-xl font-medium transition select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40 disabled:pointer-events-none disabled:opacity-50',
  {
    variants: {
      variant: {
        primary: 'bg-indigo-500 text-white shadow-sm shadow-indigo-500/25 hover:bg-indigo-400',
        soft: 'border border-indigo-500/35 bg-indigo-500/12 text-indigo-400 hover:bg-indigo-500/20',
        secondary:
          'border border-[var(--prism-border)] bg-[var(--prism-surface-2)] text-[var(--prism-text)] hover:border-indigo-500/45',
        outline:
          'border border-[var(--prism-border)] bg-[var(--prism-surface)] text-[var(--prism-muted)] hover:border-indigo-500/45 hover:text-[var(--prism-text)]',
        ghost: 'text-[var(--prism-muted)] hover:bg-[var(--prism-surface-2)] hover:text-[var(--prism-text)]',
        danger:
          'border border-rose-500/30 bg-rose-500/12 text-rose-400 hover:bg-rose-500/20',
        'danger-solid': 'bg-rose-500 text-white shadow-sm hover:bg-rose-400',
        warning: 'bg-amber-500 text-black shadow-sm hover:bg-amber-400',
        'warning-soft':
          'border border-amber-500/30 bg-amber-500/12 text-amber-400 hover:bg-amber-500/20',
        success:
          'border border-emerald-500/30 bg-emerald-500/15 text-emerald-400 hover:bg-emerald-500/25',
      },
      size: {
        xs: 'h-7 rounded-lg px-2.5 text-[11px]',
        sm: 'h-8 px-3 text-xs',
        md: 'h-9 px-4 text-xs',
        icon: 'h-8 w-8 p-0',
        'icon-sm': 'h-7 w-7 rounded-lg p-0',
      },
    },
    defaultVariants: {
      variant: 'secondary',
      size: 'sm',
    },
  },
)

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, type = 'button', ...props }, ref) => (
    <button
      ref={ref}
      type={type}
      className={cn(buttonVariants({ variant, size }), className)}
      {...props}
    />
  ),
)
Button.displayName = 'Button'

export { buttonVariants }
