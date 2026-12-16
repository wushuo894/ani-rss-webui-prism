import * as React from 'react'
import { cva, type VariantProps } from 'class-variance-authority'
import { cn } from '@/lib/utils'

const alertVariants = cva(
  'flex items-start gap-2 rounded-xl border px-3.5 py-2.5 text-xs',
  {
    variants: {
      variant: {
        info: 'border-indigo-500/30 bg-indigo-500/10 text-indigo-300',
        success: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-400',
        warning: 'border-amber-500/30 bg-amber-500/10 text-amber-300',
        danger: 'border-rose-500/30 bg-rose-500/10 text-rose-300',
      },
    },
    defaultVariants: {
      variant: 'info',
    },
  },
)

export interface AlertProps
  extends React.HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof alertVariants> {}

export function Alert({ className, variant, ...props }: AlertProps) {
  return <div role="alert" className={cn(alertVariants({ variant }), className)} {...props} />
}
