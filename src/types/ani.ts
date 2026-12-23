export interface ApiResult<T = unknown> {
  code: number
  message: string
  data: T
  t?: number
}

export interface StandbyRssItem {
  label: string
  url: string
  offset: number
}

export interface AniItem {
  id: string
  url: string
  title: string
  type?: RssSubscriptionType
  jpTitle?: string
  mikanTitle?: string
  pinyin?: string
  pinyinInitials?: string
  season: number
  offset: number
  week: number // 1=周日, 2=周一 ... 7=周六
  weekLabel?: string
  year?: number
  month?: number
  date?: number
  releaseDate?: string | number
  cover?: string
  image?: string
  subgroup?: string
  standbyRssList?: StandbyRssItem[]
  currentEpisodeNumber: number
  totalEpisodeNumber: number
  score?: number
  enable: boolean
  ova?: boolean
  bgmUrl?: string
  tmdb?: {
    id?: string
    name?: string
    tmdbGroupId?: string
  }
  themoviedbName?: string
  exclude?: string[]
  match?: string[]
  globalExclude?: boolean
  customDownloadPath?: boolean
  customDownloadPathTemplate?: string
  customRenameTemplateEnable?: boolean
  customRenameTemplate?: string
  customEpisode?: boolean
  customEpisodeStr?: string
  customEpisodeGroupIndex?: number
  customPriorityKeywordsEnable?: boolean
  customPriorityKeywords?: string[]
  customTagsEnable?: boolean
  customTags?: string[]
  customCompleted?: boolean
  customCompletedPathTemplate?: string
  omit?: boolean
  downloadNew?: boolean
  message?: boolean
  upload?: boolean
  procrastinating?: boolean
  notDownload?: number[]
  lastDownloadTime?: number
  [key: string]: unknown
}

export interface PreviewAniItem {
  title: string
  reName?: string
  episode?: number
  formatSize?: string
  length?: number
  pubDate?: string
  match?: boolean
  infoHash?: string
  master?: boolean
  subgroup?: string
  hasDownloaded?: boolean
  torrentPath?: string
}

export interface TmdbGroupItem {
  id: string
  name: string
  typeName?: string
  groupCount?: number
  episodeCount?: number
}

export interface BgmMeInfo {
  id?: number
  username?: string
  nickname?: string
  sign?: string
  url?: string
  email?: string
  regTime?: string
  expiresDays?: number
  avatar?: {
    large?: string
    medium?: string
    small?: string
  }
}

export interface TgChatItem {
  id: string
  type?: string
  username?: string
}

export interface EmbyViewItem {
  id: string
  name: string
}

export interface PreviewAniResponse {
  downloadPath?: string
  items?: PreviewAniItem[]
  omitList?: number[]
}

export interface WeekAniGroup {
  weekLabel: string
  items: AniItem[]
}

export interface ListAniResponse {
  releaseDateList?: string[]
  weekList?: WeekAniGroup[]
  total?: number
}

export interface PlayItem {
  title: string
  name: string
  filename: string
  formatSize: string
  lastModify: number
}

export interface TorrentInfo {
  id?: string
  hash?: string
  name: string
  state: string
  category?: string
  tagList?: string[]
  completed?: number
  size?: number
  progress: number
  formatSize?: string
  savePath?: string
  [key: string]: unknown
}

export interface RssSourceAnime {
  id: string
  bgmId?: string
  bgmUrl?: string
  title: string
  cover?: string
  url?: string
  score?: number
  exists?: boolean
}

export interface RssSourceWeek {
  weekLabel: string
  items: RssSourceAnime[]
}

export interface RssSourceSeason {
  value: string
  label: string
  year?: number
  season?: string
  selected?: boolean
}

export interface RssSourceData {
  source?: string
  rssType?: RssSubscriptionType
  currentSeason?: string
  seasons?: RssSourceSeason[]
  weeks: RssSourceWeek[]
}

export type RssSourceId = 'mikan' | 'anibt' | 'ag'
export type RssSubscriptionType = 'mikan' | 'ani-bt' | 'anime-garden' | 'other'

export interface RssSourceGroup {
  id?: string
  animeKey?: string
  name: string
  rss: string
  bgmId?: string
  bgmUrl?: string
  updateDay?: string
  lastUpdatedAt?: string | number
  groupRegex?: {
    tags?: string[]
    regexList?: Array<Array<{ label?: string; regex?: string }>>
  }
  items?: Array<{
    title: string
    formatSize?: string
    publishedAt?: string | number
    magnet?: string
    torrent?: string
  }>
}

export interface PluginInfo {
  id: string
  name: string
  author?: string
  description?: string
  owner?: string
  repo?: string
  version: string
  filename: string
  minVersion?: string
  homepage?: string
  type: 'download' | 'webui' | 'notification' | string
  tags?: string[]
  installed?: boolean
  installedVersion?: string
  hasUpdate?: boolean
  compatible?: boolean
  sourceName?: string
  thirdParty?: boolean
}

export interface PluginSource {
  tags: string[]
  plugins: PluginInfo[]
  currentAniVersion?: string
}

export interface CustomPluginSource {
  name: string
  url: string
  enabled: boolean
}

export interface PluginSources {
  official: CustomPluginSource
  custom: CustomPluginSource[]
}

export interface PasskeyStatus {
  available: boolean
  hasPasskey: boolean
}

export interface PasskeyItem {
  id: string
  name: string
  rpId: string
  transports?: string[]
  backupState?: boolean
  createdAt?: number
  lastUsedAt?: number
}

export interface PasskeyOptionsResponse {
  challengeId: string
  publicKey: Record<string, unknown>
}

export interface LogItem {
  ts: number
  level: 'DEBUG' | 'INFO' | 'WARN' | 'ERROR' | string
  loggerName: string
  threadName: string
  message: string
}

export interface JvmInfo {
  heapUsed: number
  heapMax: number
  heapCommitted: number
  nonHeapUsed: number
  nonHeapCommitted: number
  nonHeapMax: number
  threadCount: number
  peakThreadCount: number
  daemonThreadCount: number
  uptime: number
  startTime: number
  javaVersion: string
  javaVendor?: string
  vmName?: string
  vmVersion?: string
  osName?: string
  osVersion?: string
  osArch?: string
  availableProcessors?: number
  timezone?: string
  fileEncoding?: string
  gcList?: Array<{ name: string; collectionCount: number; collectionTime: number }>
  inputArguments?: string[]
}

export interface AboutInfo {
  version: string
  gitInfo?: {
    branch?: string
    shortCommitId?: string
    commitId?: string
  }
}

export interface AppUpdateInfo {
  latest?: string
  update: boolean
  markdownBody?: string
  date?: string
  formatSize?: string
}

export interface NotificationItem {
  enable?: boolean
  retry?: number
  comment?: string
  notificationTemplate?: string
  notificationType?: string
  pluginName?: string
  pluginParams?: Record<string, unknown>
  [key: string]: unknown
}

export interface PluginParamField {
  key: string
  label: string
  type?: 'text' | 'password' | 'number' | 'switch' | 'select' | 'textarea' | string
  required?: boolean
  placeholder?: string
  desc?: string
  default?: unknown
  defaultValue?: unknown
  min?: number
  max?: number
  span?: number
  options?: Array<string | { label?: string; value: string | number }>
}

export interface DownloadPluginMeta {
  id: string
  name: string
  description?: string
  version?: string
  params?: {
    fields?: PluginParamField[]
    template?: boolean
  }
}

export interface AppConfig {
  // 常规与 RSS
  rss?: boolean
  rssSleepMinutes?: number
  rssTimeout?: number
  delayedDownload?: number
  downloadCount?: number
  rename?: boolean
  renameSleepSeconds?: number
  renameTemplate?: string
  maxFileNameBytes?: number
  renameDelYear?: boolean
  renameDelTmdbId?: boolean
  scrape?: boolean
  updateTotalEpisodeNumber?: boolean
  forceUpdateTotalEpisodeNumber?: boolean
  autoDisabled?: boolean
  skip5?: boolean
  downloadNew?: boolean
  standbyRss?: boolean
  coexist?: boolean
  omit?: boolean
  titleYear?: boolean
  sortType?: string
  logsMax?: number
  debug?: boolean

  // 下载器
  downloadToolType?: string
  downloadToolHost?: string
  downloadToolUsername?: string
  downloadToolPassword?: string
  downloadRetry?: number
  downloadPluginParams?: Record<string, unknown>
  downloadPathTemplate?: string
  ovaDownloadPathTemplate?: string
  customTags?: string[]
  delete?: boolean
  deleteStandbyRSSOnly?: boolean
  upLimit?: number
  dlLimit?: number
  ratioLimit?: number
  seedingTimeLimit?: number

  // 过滤与优先
  enabledExclude?: boolean
  importExclude?: boolean
  exclude?: string[]
  priorityKeywordsEnable?: boolean
  priorityKeywords?: string[]

  // 数据源与元数据
  mikanHost?: string
  tmdb?: boolean
  tmdbApi?: string
  tmdbApiKey?: string
  tmdbLanguage?: string
  tmdbId?: boolean
  tmdbIdPlexMode?: boolean
  tmdbRomaji?: boolean
  bgmApi?: string
  bgmTokenType?: 'INPUT' | 'AUTO' | string
  bgmToken?: string
  bgmAppID?: string
  bgmAppSecret?: string
  bgmRedirectUri?: string
  bgmJpName?: boolean
  bgmImageSize?: string

  // 代理
  proxy?: boolean
  proxyType?: string
  proxyHost?: string
  proxyPort?: number
  proxyUsername?: string
  proxyPassword?: string
  proxyList?: string

  // 通知
  notificationTemplate?: string
  notificationConfigList?: NotificationItem[]

  // 安全与登录
  login?: {
    username?: string
    password?: string
  }
  loginEffectiveHours?: number
  verifyLoginIp?: boolean
  multiLoginForbidden?: boolean
  limitLoginAttempts?: boolean
  innerIP?: boolean
  ipWhitelist?: boolean
  ipWhitelistStr?: string
  apiKey?: string

  // 备份与捐赠
  configBackup?: boolean
  configBackupDay?: number
  outTradeNo?: string
  expirationTime?: number
  verifyExpirationTime?: boolean
  tryOut?: boolean
  [key: string]: unknown
}

export interface RssStatus {
  running: boolean
  total: number
  completed: number
  currentTitle: string
}
