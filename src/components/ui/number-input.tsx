import { Minus, Plus } from 'lucide-react'

interface NumberInputProps {
  value: number
  onChange: (value: number) => void
  min?: number
  max?: number
  step?: number
  placeholder?: string
  disabled?: boolean
  className?: string
}

/**
 * 精致数字步进输入框（隐藏浏览器原生 spinner，提供 - / + 步进与边界约束）
 */
export function NumberInput({
  value,
  onChange,
  min,
  max,
  step = 1,
  placeholder,
  disabled = false,
  className = '',
}: NumberInputProps) {
  const safeVal = Number.isFinite(value) ? value : 0

  const clamp = (next: number) => {
    let result = next
    if (min !== undefined && result < min) result = min
    if (max !== undefined && result > max) result = max
    return result
  }

  const handleStep = (delta: number) => {
    if (disabled) return
    onChange(clamp(safeVal + delta))
  }

  const atMin = min !== undefined && safeVal <= min
  const atMax = max !== undefined && safeVal >= max

  return (
    <div
      className={`flex h-9 w-full items-center overflow-hidden rounded-xl border border-[var(--prism-border)] bg-[var(--prism-surface-2)] transition hover:border-indigo-500/35 focus-within:border-indigo-500/70 focus-within:ring-2 focus-within:ring-indigo-500/20 ${
        disabled ? 'opacity-50' : ''
      } ${className}`}
    >
      <button
        type="button"
        tabIndex={-1}
        disabled={disabled || atMin}
        onClick={() => handleStep(-step)}
        aria-label="减少"
        className="flex h-full w-8 shrink-0 cursor-pointer items-center justify-center border-r border-[var(--prism-border)] text-[var(--prism-muted)] transition hover:bg-indigo-500/10 hover:text-indigo-400 disabled:cursor-not-allowed disabled:opacity-35"
      >
        <Minus className="h-3 w-3" />
      </button>

      <input
        type="number"
        value={safeVal}
        min={min}
        max={max}
        step={step}
        disabled={disabled}
        placeholder={placeholder}
        onChange={(e) => {
          const raw = e.target.value
          if (raw === '' || raw === '-') {
            onChange(min !== undefined && min > 0 ? min : 0)
            return
          }
          const parsed = Number(raw)
          if (!Number.isNaN(parsed)) {
            onChange(clamp(parsed))
          }
        }}
        className="no-spinner h-full min-w-0 flex-1 bg-transparent px-2 text-center font-mono text-xs tabular-nums text-[var(--prism-text)] outline-none"
      />

      <button
        type="button"
        tabIndex={-1}
        disabled={disabled || atMax}
        onClick={() => handleStep(step)}
        aria-label="增加"
        className="flex h-full w-8 shrink-0 cursor-pointer items-center justify-center border-l border-[var(--prism-border)] text-[var(--prism-muted)] transition hover:bg-indigo-500/10 hover:text-indigo-400 disabled:cursor-not-allowed disabled:opacity-35"
      >
        <Plus className="h-3 w-3" />
      </button>
    </div>
  )
}
