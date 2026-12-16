import { useState, type KeyboardEvent } from 'react'
import { ArrowDown, ArrowUp, Plus, X } from 'lucide-react'
import { Input } from './input'
import { getInvalidRssRule } from '@/lib/rss'

type TagTone = 'indigo' | 'rose' | 'amber' | 'neutral'

interface TagListEditorProps {
  value: string[]
  onChange: (next: string[]) => void
  placeholder?: string
  presets?: string[]
  tone?: TagTone
  sortable?: boolean
  emptyText?: string
  regex?: boolean
}

const TONE_CLASS: Record<TagTone, string> = {
  indigo: 'border-indigo-500/30 bg-indigo-500/12 text-indigo-600 dark:text-indigo-300',
  rose: 'border-rose-500/30 bg-rose-500/12 text-rose-600 dark:text-rose-300',
  amber: 'border-amber-500/30 bg-amber-500/12 text-amber-700 dark:text-amber-300',
  neutral: 'border-[var(--prism-border)] bg-[var(--prism-surface)] text-[var(--prism-text)]',
}

/**
 * 标签式规则编辑器（支持回车添加、批量粘贴拆分、常用预设一键添加与可选上下排序）
 */
export function TagListEditor({
  value,
  onChange,
  placeholder = '输入规则后按回车添加…',
  presets = [],
  tone = 'indigo',
  sortable = false,
  emptyText = '暂无规则',
  regex = false,
}: TagListEditorProps) {
  const [input, setInput] = useState('')
  const [rejectedRule, setRejectedRule] = useState<string>()

  /** 正则按行添加，保留量词和字符类中的逗号。 */
  const addItems = (raw: string) => {
    const parts = raw
      .split(regex ? /\r?\n/ : /[\n,，]+/)
      .map((s) => s.trim())
      .filter(Boolean)
    if (!parts.length) return false
    const invalid = regex ? getInvalidRssRule(parts) : undefined
    setRejectedRule(invalid)
    if (invalid !== undefined) return false
    const next = [...value]
    for (const part of parts) {
      if (!next.includes(part)) {
        next.push(part)
      }
    }
    onChange(next)
    return true
  }

  const handleAdd = () => {
    if (!input.trim()) return
    if (addItems(input)) setInput('')
  }

  const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault()
      handleAdd()
    }
  }

  const removeAt = (idx: number) => {
    onChange(value.filter((_, i) => i !== idx))
  }

  const moveItem = (idx: number, delta: -1 | 1) => {
    const target = idx + delta
    if (target < 0 || target >= value.length) return
    const next = [...value]
    const [picked] = next.splice(idx, 1)
    next.splice(target, 0, picked)
    onChange(next)
  }

  const availablePresets = presets.filter((p) => !value.includes(p))

  return (
    <div className="space-y-2 rounded-xl border border-[var(--prism-border)] bg-[var(--prism-surface-2)]/45 p-2.5">
      {/* 已添加标签区 */}
      {value.length === 0 ? (
        <div className="px-1 py-1 text-[11px] text-[var(--prism-muted)]/75">{emptyText}</div>
      ) : (
        <div className="flex flex-wrap gap-1.5">
          {value.map((item, idx) => (
            <span
              key={`${item}-${idx}`}
              className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 font-mono text-[11px] ${TONE_CLASS[tone]}`}
            >
              {sortable && (
                <span className="mr-0.5 text-[10px] opacity-65">#{idx + 1}</span>
              )}
              <span className="max-w-[220px] truncate">{item}</span>
              {sortable && value.length > 1 && (
                <span className="ml-0.5 inline-flex items-center gap-0.5 border-l border-current/20 pl-1">
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => moveItem(idx, -1)}
                    aria-label="上移"
                    className="cursor-pointer opacity-70 transition hover:opacity-100 disabled:cursor-not-allowed disabled:opacity-25"
                  >
                    <ArrowUp className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === value.length - 1}
                    onClick={() => moveItem(idx, 1)}
                    aria-label="下移"
                    className="cursor-pointer opacity-70 transition hover:opacity-100 disabled:cursor-not-allowed disabled:opacity-25"
                  >
                    <ArrowDown className="h-3 w-3" />
                  </button>
                </span>
              )}
              <button
                type="button"
                onClick={() => removeAt(idx)}
                aria-label={`移除 ${item}`}
                className="ml-0.5 cursor-pointer rounded opacity-70 transition hover:opacity-100"
              >
                <X className="h-3 w-3" />
              </button>
            </span>
          ))}
        </div>
      )}

      {/* 输入与添加栏 */}
      <div className="flex items-center gap-1.5">
        <Input
          value={input}
          onChange={(e) => {
            setInput(e.target.value)
            setRejectedRule(undefined)
          }}
          onKeyDown={handleKeyDown}
          onPaste={(e) => {
            const text = e.clipboardData.getData('text')
            if (text.includes('\n')) {
              e.preventDefault()
              addItems(text)
            }
          }}
          placeholder={placeholder}
          className="h-8 bg-[var(--prism-surface)] font-mono"
        />
        <button
          type="button"
          onClick={handleAdd}
          disabled={!input.trim()}
          className="inline-flex h-8 shrink-0 cursor-pointer items-center gap-1 rounded-xl border border-[var(--prism-border)] bg-[var(--prism-surface)] px-2.5 text-xs font-medium text-[var(--prism-text)] transition hover:border-indigo-500/45 hover:text-indigo-400 disabled:cursor-not-allowed disabled:opacity-40"
        >
          <Plus className="h-3.5 w-3.5" />
          添加
        </button>
      </div>
      {rejectedRule !== undefined && (
        <p role="alert" className="break-all text-xs text-rose-500">正则语法有误：{rejectedRule}</p>
      )}

      {/* 快捷预设 */}
      {availablePresets.length > 0 && (
        <div className="flex flex-wrap items-center gap-1 pt-0.5">
          <span className="text-[10px] text-[var(--prism-muted)]">常用：</span>
          {availablePresets.map((preset) => (
            <button
              key={preset}
              type="button"
              onClick={() => addItems(preset)}
              className="cursor-pointer rounded-md border border-dashed border-[var(--prism-border)] bg-[var(--prism-surface)]/70 px-1.5 py-0.5 font-mono text-[10px] text-[var(--prism-muted)] transition hover:border-indigo-500/45 hover:text-[var(--prism-text)]"
            >
              + {preset}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
