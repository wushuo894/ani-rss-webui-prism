import type { AniItem, RssSourceGroup, RssSourceId, RssSubscriptionType } from '@/types/ani'

/** 聚合查询标识与 RSS 解析接口的来源值不同。 */
export const RSS_SUBSCRIPTION_TYPES: Record<RssSourceId, RssSubscriptionType> = {
  mikan: 'mikan',
  anibt: 'ani-bt',
  ag: 'anime-garden',
}

/** 识别手动输入的 RSS，兼容具有相同查询参数的镜像。 */
export function detectRssType(url: URL): RssSubscriptionType {
  const { hostname, searchParams, pathname } = url
  if (searchParams.has('bangumiId') || /\/rss\/bangumi(?:\/|$)/i.test(pathname)) return 'mikan'
  if (searchParams.has('bgmId') || hostname === 'anibt.net' || searchParams.has('groupSlug')) return 'ani-bt'
  if (hostname === 'animes.garden' || hostname.endsWith('.animes.garden') ||
      (searchParams.has('subject') && searchParams.has('fansub'))) return 'anime-garden'
  return 'other'
}

/** 读取一组匹配条件，组内条件由后端同时匹配。 */
export function getRssMatchRules(group: RssSourceGroup, index: number): string[] {
  return (group.groupRegex?.regexList?.[index] || []).map((item) => item.regex?.trim() || '').filter(Boolean)
}

/** 将条件限定在所选字幕组，避免影响同一个订阅的其他源。 */
export function scopeRssMatchRules(subgroup: string, rules: string[]): string[] {
  return rules.map((rule) => `{{${subgroup}}}:${rule}`)
}

/** 提取已提交的订阅源，用于更新发现页的订阅标记。 */
export function getSubscribedRssUrls(ani: AniItem): string[] {
  return [...new Set([ani.url, ...(ani.standbyRssList || []).map((item) => item.url)].filter(Boolean))]
}

/** 检查 HTTP RSS 地址，避免将空值或其他协议写入订阅。 */
export function isRssUrl(value: string): boolean {
  try {
    const url = new URL(value.trim())
    return url.protocol === 'http:' || url.protocol === 'https:'
  } catch {
    return false
  }
}

/** 检查规则语法，先转换 Java 支持的常见修饰符，提交时保留原始规则。 */
export function getInvalidRssRule(rules: string[]): string | undefined {
  return rules.find((rule) => {
    const pattern = rule.replace(/^\{\{.+?\}\}:/, '')
    const compatible = pattern
      .replace(/\\Q([\s\S]*?)(?:\\E|$)/g, (_, literal: string) => literal.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
      .replace(/\(\?[idmsuxU-]+\)/g, '')
      .replace(/\(\?(?:[idmsuxU-]+:|>)/g, '(?:')
      .replace(/(\{\d+(?:,\d*)?\}|[?*+])\+/g, '$1')
    try {
      new RegExp(compatible)
      return false
    } catch {
      return true
    }
  })
}
