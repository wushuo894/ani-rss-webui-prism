import type { RssSourceGroup } from '@/types/ani'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'

/** 让用户在数据源提供的匹配组合中选择一组。 */
export function RssMatchSelect({ group, value, onChange }: {
  group: RssSourceGroup
  value: number
  onChange: (value: number) => void
}) {
  const options = group.groupRegex?.regexList
  if (!options?.length) return null

  return (
    <Select value={String(value)} onValueChange={(next) => onChange(Number(next))}>
      <SelectTrigger aria-label={`${group.name}匹配规则`}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="-1">全部资源</SelectItem>
        {options.map((items, index) => (
          <SelectItem key={index} value={String(index)}>
            {items.map((item) => item.label || item.regex).filter(Boolean).join(' · ') || `组合 ${index + 1}`}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}
