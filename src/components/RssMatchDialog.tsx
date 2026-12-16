import { useId, useState } from 'react'
import type { RssSourceGroup } from '@/types/ani'
import { getRssMatchRules } from '@/lib/rss'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogFooter, DialogHeader } from '@/components/ui/dialog'

interface RssMatchDialogProps {
  group: RssSourceGroup
  initialRules?: string[]
  confirmLabel: string
  onCancel: () => void
  onConfirm: (rules: string[]) => void
}

/** 展开字幕组提供的所有匹配组合，确认后仅回传选中的一组。 */
export function RssMatchDialog({ group, initialRules, confirmLabel, onCancel, onConfirm }: RssMatchDialogProps) {
  const radioName = useId()
  const combinations = (group.groupRegex?.regexList || []).flatMap((items, index) => {
    const rules = getRssMatchRules(group, index)
    if (!rules.length) return []
    const labels = items.flatMap((item) => {
      const regex = item.regex?.trim()
      return regex ? [item.label?.trim() || regex] : []
    })
    return [{ index, rules, labels }]
  })
  const [selected, setSelected] = useState(() => {
    if (!initialRules?.length) return -1
    const previous = combinations.find(({ rules }) => rules.length === initialRules.length &&
      rules.every((rule, index) => rule === initialRules[index]))
    return previous?.index ?? -1
  })
  const options = [...combinations, { index: -1, rules: [], labels: ['全部资源'] }]

  return (
    <Dialog open onOpenChange={(open) => { if (!open) onCancel() }}>
      <DialogContent className="flex max-h-[85vh] max-w-lg flex-col">
        <DialogHeader title="选择匹配方式" onClose={onCancel} />
        <form
          className="flex min-h-0 flex-col"
          onSubmit={(event) => {
            event.preventDefault()
            onConfirm(getRssMatchRules(group, selected))
          }}
        >
          <div className="space-y-3 overflow-y-auto p-5">
            <p className="break-words text-sm font-medium">{group.name?.trim() || '未知字幕组'}</p>
            <fieldset className="min-w-0 space-y-2">
              <legend className="sr-only">字幕组匹配方式</legend>
              {options.map(({ index, labels }) => (
                <label
                  key={index}
                  className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3 transition ${
                    selected === index
                      ? 'border-indigo-500/60 bg-indigo-500/10'
                      : 'border-[var(--prism-border)] hover:border-indigo-500/40'
                  }`}
                >
                  <input
                    type="radio"
                    name={radioName}
                    checked={selected === index}
                    onChange={() => setSelected(index)}
                    className="mt-0.5 h-4 w-4 shrink-0 accent-indigo-500"
                  />
                  <span className="flex min-w-0 flex-wrap gap-1.5">
                    {labels.map((label, labelIndex) => (
                      <span key={labelIndex} className="break-all rounded-md bg-[var(--prism-surface-2)] px-2 py-0.5 text-xs">
                        {label}
                      </span>
                    ))}
                  </span>
                </label>
              ))}
            </fieldset>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onCancel}>取消</Button>
            <Button type="submit" variant="primary">{confirmLabel}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
