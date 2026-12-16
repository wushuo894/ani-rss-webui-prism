import * as TooltipPrimitive from '@radix-ui/react-tooltip'
import type { ComponentPropsWithoutRef, ReactNode } from 'react'

export const TooltipProvider = TooltipPrimitive.Provider
export const Tooltip = TooltipPrimitive.Root
export const TooltipTrigger = TooltipPrimitive.Trigger

export function TooltipContent({
  className = '',
  sideOffset = 6,
  ...props
}: ComponentPropsWithoutRef<typeof TooltipPrimitive.Content>) {
  return (
    <TooltipPrimitive.Portal>
      <TooltipPrimitive.Content
        sideOffset={sideOffset}
        className={`z-50 rounded-lg border border-[var(--prism-border)] bg-[var(--prism-surface)]/95 px-2.5 py-1 text-[11px] font-medium text-[var(--prism-text)] shadow-xl backdrop-blur-md ${className}`}
        {...props}
      />
    </TooltipPrimitive.Portal>
  )
}

/**
 * 便捷悬停提示封装（替代原生 title 属性）
 */
export function HintTooltip({
  content,
  children,
  side = 'bottom',
}: {
  content: string
  children: ReactNode
  side?: 'top' | 'bottom' | 'left' | 'right'
}) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>{children}</TooltipTrigger>
      <TooltipContent side={side}>{content}</TooltipContent>
    </Tooltip>
  )
}
