import * as DialogPrimitive from '@radix-ui/react-dialog'
import { X } from 'lucide-react'
import type { ComponentPropsWithoutRef, ReactNode } from 'react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'

export const Dialog = DialogPrimitive.Root
export const DialogTrigger = DialogPrimitive.Trigger
export const DialogClose = DialogPrimitive.Close
export const DialogTitle = DialogPrimitive.Title
export const DialogDescription = DialogPrimitive.Description

export function DialogOverlay({
  className,
  ...props
}: ComponentPropsWithoutRef<typeof DialogPrimitive.Overlay>) {
  return (
    <DialogPrimitive.Overlay
      className={cn('fixed inset-0 z-40 bg-black/60 backdrop-blur-xs', className)}
      {...props}
    />
  )
}

export function DialogContent({
  className,
  children,
  ...props
}: ComponentPropsWithoutRef<typeof DialogPrimitive.Content>) {
  return (
    <DialogPrimitive.Portal>
      <DialogOverlay />
      <DialogPrimitive.Content
        className={cn(
          'fixed top-1/2 left-1/2 z-50 w-[calc(100vw-2rem)] max-w-xl -translate-x-1/2 -translate-y-1/2 overflow-hidden rounded-2xl border border-[var(--prism-border)] bg-[var(--prism-surface)] text-[var(--prism-text)] shadow-2xl outline-none',
          className,
        )}
        {...props}
      >
        {children}
      </DialogPrimitive.Content>
    </DialogPrimitive.Portal>
  )
}

export function DialogHeader({
  title,
  description,
  onClose,
  extra,
  className,
}: {
  title: ReactNode
  description?: ReactNode
  onClose?: () => void
  extra?: ReactNode
  className?: string
}) {
  return (
    <div
      className={cn(
        'flex shrink-0 items-center justify-between gap-3 border-b border-[var(--prism-border)] px-5 py-3.5',
        className,
      )}
    >
      <div className="min-w-0">
        <DialogTitle className="truncate text-sm font-semibold">{title}</DialogTitle>
        {description && (
          <DialogDescription className="truncate text-xs text-[var(--prism-muted)]">
            {description}
          </DialogDescription>
        )}
      </div>
      <div className="flex shrink-0 items-center gap-1.5">
        {extra}
        {onClose && (
          <Button variant="outline" size="icon" onClick={onClose} aria-label="关闭弹窗">
            <X className="h-4 w-4" />
          </Button>
        )}
      </div>
    </div>
  )
}

export function DialogFooter({
  className,
  children,
}: {
  className?: string
  children: ReactNode
}) {
  return (
    <div
      className={cn(
        'flex shrink-0 flex-wrap items-center justify-end gap-2 border-t border-[var(--prism-border)] bg-[var(--prism-surface)] px-5 py-3',
        className,
      )}
    >
      {children}
    </div>
  )
}

export function SheetContent({
  className,
  children,
  ...props
}: ComponentPropsWithoutRef<typeof DialogPrimitive.Content>) {
  return (
    <DialogPrimitive.Portal>
      <DialogOverlay />
      <DialogPrimitive.Content
        className={cn(
          'fixed top-0 right-0 bottom-0 z-50 flex w-full max-w-2xl flex-col overflow-hidden border-l border-[var(--prism-border)] bg-[var(--prism-surface)] pb-[var(--prism-safe-bottom)] text-[var(--prism-text)] shadow-2xl outline-none',
          className,
        )}
        {...props}
      >
        {children}
      </DialogPrimitive.Content>
    </DialogPrimitive.Portal>
  )
}
