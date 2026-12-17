import { clsx, type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'
import type { AniItem } from '@/types/ani'

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

/** 匹配订阅标题、字幕组及后端提供的全拼和拼音首字母。 */
export function matchesAniSearch(item: AniItem, query: string): boolean {
  const keyword = query.trim().toLowerCase()
  if (!keyword) return true

  const text = [item.title, item.jpTitle, item.subgroup]
  if (text.some((value) => value?.toLowerCase().includes(keyword))) return true

  // 后端全拼没有音节分隔符，搜索时也接受输入中带空格的拼音。
  const pinyin = keyword.replace(/\s+/g, '')
  return [item.pinyin, item.pinyinInitials].some((value) =>
    value?.toLowerCase().replace(/\s+/g, '').includes(pinyin),
  )
}

/** 比较 JSON 表单字段，保留空字符串、false 和空列表等明确的修改。 */
export function changedFields<T extends object>(before: T, after: T): Partial<T> {
  const keys = Object.keys(after) as Array<keyof T>
  return Object.fromEntries(keys
    .filter((key) => JSON.stringify(before[key]) !== JSON.stringify(after[key]))
    .map((key) => [key, after[key]])) as Partial<T>
}
