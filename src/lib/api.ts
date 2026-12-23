import { md5 } from 'js-md5'
import { toast } from 'sonner'
import type {
  AboutInfo,
  AniItem,
  ApiResult,
  AppConfig,
  AppUpdateInfo,
  BgmMeInfo,
  CustomPluginSource,
  DownloadPluginMeta,
  EmbyViewItem,
  JvmInfo,
  ListAniResponse,
  LogItem,
  NotificationItem,
  PasskeyItem,
  PasskeyOptionsResponse,
  PasskeyStatus,
  PlayItem,
  PluginInfo,
  PluginSource,
  PluginSources,
  PreviewAniItem,
  PreviewAniResponse,
  RssSourceData,
  RssSourceGroup,
  RssSourceId,
  RssStatus,
  RssSubscriptionType,
  StandbyRssItem,
  TgChatItem,
  TmdbGroupItem,
  TorrentInfo,
} from '@/types/ani'

const AUTH_STORAGE_KEY = 'authorization'

type AuthListener = (token: string) => void
const authListeners = new Set<AuthListener>()

export function getAuthToken(): string {
  try {
    return localStorage.getItem(AUTH_STORAGE_KEY) || ''
  } catch {
    return ''
  }
}

export function setAuthToken(token: string) {
  try {
    if (token) {
      localStorage.setItem(AUTH_STORAGE_KEY, token)
    } else {
      localStorage.removeItem(AUTH_STORAGE_KEY)
    }
  } catch {
    // 忽略隐私模式存储限制
  }
  authListeners.forEach((fn) => fn(token))
}

export function subscribeAuth(fn: AuthListener) {
  authListeners.add(fn)
  return () => {
    authListeners.delete(fn)
  }
}

function base64Encode(value: string): string {
  const bytes = new TextEncoder().encode(value)
  let binary = ''
  bytes.forEach((b) => {
    binary += String.fromCharCode(b)
  })
  return window.btoa(binary)
}

export function getBaseUrl(): string {
  const { protocol, host, pathname } = window.location
  const normalized = pathname.endsWith('/') ? pathname : `${pathname}/`
  return `${protocol}//${host}${normalized}`
}

export function toApiUrl(path: string, params?: Record<string, string>): string {
  const url = new URL(path.replace(/^\//, ''), getBaseUrl())
  if (params) {
    url.search = new URLSearchParams(params).toString()
  }
  return url.toString()
}

export function toApiFile(filename: string): string {
  return toApiUrl('api/file', {
    filename: base64Encode(filename),
    s: getAuthToken(),
  })
}

export function proxyImage(imgUrl: string): string {
  return toApiUrl('api/proxyImage', {
    imgUrl: base64Encode(imgUrl),
    s: getAuthToken(),
  })
}

/**
 * 解析番剧封面地址（兼容本地 cover 文件名与远程 http 链接）
 */
export function resolveCoverUrl(ani: Pick<AniItem, 'cover' | 'image'>): string {
  if (ani.cover) {
    if (ani.cover.startsWith('http://') || ani.cover.startsWith('https://')) {
      return proxyImage(ani.cover)
    }
    return toApiFile(ani.cover)
  }
  if (ani.image) {
    return proxyImage(ani.image)
  }
  return toApiFile('cover.png')
}

async function request<T>(
  url: string,
  method: 'GET' | 'POST' | 'PUT' | 'DELETE',
  body?: unknown,
  options?: { silent?: boolean },
): Promise<ApiResult<T>> {
  const headers: Record<string, string> = {}
  const token = getAuthToken()
  if (token) {
    headers.Authorization = token
  }
  if (body !== undefined) {
    headers['Content-Type'] = 'application/json'
  }

  const response = await fetch(url, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : null,
  })
  const res = (await response.json()) as ApiResult<T>

  if (res.code >= 200 && res.code < 300) {
    return res
  }

  if (!options?.silent) {
    toast.error(res.message || '请求失败')
  }
  if (res.code === 403) {
    setAuthToken('')
  }
  throw new Error(res.message || `HTTP ${res.code}`)
}

type AniChanges = Pick<AniItem, 'id'> & Partial<AniItem>

export interface AniMovePaths {
  from: string
  to: string
}

/** 使用当前服务器数据构造完整订阅，适配整条保存接口。 */
async function prepareAniSave(changes: AniChanges) {
  const { data } = await api.listAni()
  const items = Array.isArray(data) ? data : data?.weekList?.flatMap((week) => week.items) || []
  const current = items.find((item) => item.id === changes.id)
  if (!current) {
    toast.error('订阅不存在或已被删除')
    throw new Error('订阅不存在或已被删除')
  }
  return { current, updated: { ...current, ...changes } }
}

/** 让后端用真实下载设置解析原路径和目标路径。 */
async function resolveAniMovePaths(current: AniItem, updated: AniItem): Promise<AniMovePaths> {
  const [before, after] = await Promise.all([current, updated].map((item) =>
    request<{ downloadPath: string }>('api/downloadPath', 'POST', item)))
  if (!before.data?.downloadPath || !after.data?.downloadPath) {
    toast.error('无法读取订阅的下载路径')
    throw new Error('无法读取订阅的下载路径')
  }
  return { from: before.data.downloadPath, to: after.data.downloadPath }
}

export const api = {
  // 鉴权与系统
  login: (username: string, password: string) =>
    request<string>('api/login', 'POST', { username, password: md5(password) }),
  testIpWhitelist: async () => {
    const res = await fetch('api/testIpWhitelist', { method: 'POST' })
    return (await res.json()) as ApiResult<void>
  },
  ping: async (): Promise<string | null> => {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), 3000)
    try {
      const res = await fetch('api/ping', { cache: 'no-store', signal: controller.signal })
      if (!res.ok) return null
      const json = (await res.json()) as ApiResult<string>
      if (json.code < 200 || json.code >= 300 || !Number.isFinite(json.code)) return null
      return typeof json.data === 'string' && json.data ? json.data : 'ok'
    } catch {
      return null
    } finally {
      clearTimeout(timer)
    }
  },
  /** 读取当前版本和 Git 构建信息。 */
  about: () => request<AboutInfo>('api/about', 'POST'),
  /** 单独查询 GitHub 发布信息。 */
  checkUpdate: () => request<AppUpdateInfo>('api/checkUpdate', 'POST'),
  jvm: () => request<JvmInfo>('api/jvm', 'POST'),
  verifyNo: (outTradeNo: string) => request<void>('api/verifyNo', 'POST', { outTradeNo }),
  restart: () => request<void>('api/service/restart', 'POST'),
  shutdown: () => request<void>('api/service/stop', 'POST'),

  // 订阅
  listAni: () => request<ListAniResponse | AniItem[]>('api/listAni', 'POST'),
  getAniMovePaths: async (changes: AniChanges): Promise<AniMovePaths> => {
    const { current, updated } = await prepareAniSave(changes)
    return resolveAniMovePaths(current, updated)
  },
  setAni: async (changes: AniChanges, confirmedMove?: AniMovePaths): Promise<ApiResult<void>> => {
    const { current, updated } = await prepareAniSave(changes)
    if (confirmedMove) {
      // 确认期间路径可能已由其他前端修改，只移动用户确认过的目录。
      const { from, to } = await resolveAniMovePaths(current, updated)
      if (from !== confirmedMove.from || to !== confirmedMove.to) {
        toast.warning('下载路径已变化，请重新保存并确认目标路径')
        throw new Error('下载路径已变化')
      }
    }
    return request<void>(`api/setAni?move=${Boolean(confirmedMove)}`, 'POST', updated)
  },
  addAni: (ani: Partial<AniItem>, override = false) =>
    request<void>(`api/addAni?override=${override}`, 'POST', ani, { silent: true }),
  deleteAni: (deleteFiles: boolean, ids: string[]) =>
    request<void>(`api/deleteAni?deleteFiles=${deleteFiles}`, 'POST', ids),
  batchEnable: (value: boolean, ids: string[]) =>
    request<void>(`api/batchEnable?value=${value}`, 'POST', ids),
  batchScrape: (force: boolean, ids: string[]) =>
    request<void>(`api/batchScrape?force=${force}`, 'POST', ids),
  updateTotalEpisodeNumber: (force: boolean, ids: string[]) =>
    request<void>(`api/updateTotalEpisodeNumber?force=${force}`, 'POST', ids),
  searchBgm: (name: string) =>
    request<Array<{ id: number; name: string; name_cn?: string; date?: string; image?: string; url?: string }>>(
      `api/searchBgm?name=${encodeURIComponent(name)}`,
      'POST',
    ),
  refreshAll: () => request<void>('api/refreshAll', 'POST'),
  refreshAni: (ani: Pick<AniItem, 'id'>) => request<void>('api/refreshAni', 'POST', { id: ani.id }),
  rssStatus: () => request<RssStatus>('api/rssStatus', 'GET', undefined, { silent: true }),
  refreshCover: (ani: AniItem) => request<string>('api/refreshCover', 'POST', ani),
  getThemoviedbName: (dto: { title?: string; ova?: boolean; tmdbId?: string }) =>
    request<{
      tmdb?: { id?: string; name?: string; date?: string; tmdbGroupId?: string }
      themoviedbName?: string
    }>('api/getThemoviedbName', 'POST', dto),
  getThemoviedbGroup: (ani: AniItem) => request<TmdbGroupItem[]>('api/getThemoviedbGroup', 'POST', ani),
  getBgmTitle: (ani: AniItem) => request<string>('api/getBgmTitle', 'POST', ani),
  previewAni: (ani: AniItem) => request<PreviewAniResponse | PreviewAniItem[]>('api/previewAni', 'POST', ani),
  deleteTorrent: (id: string, hash: string) =>
    request<void>(
      `api/deleteTorrent?id=${encodeURIComponent(id)}&hash=${encodeURIComponent(hash)}`,
      'POST',
    ),
  rate: (ani: Partial<AniItem>) => request<number>('api/rate', 'POST', ani),
  setRate: (ani: Partial<AniItem>) => request<number>('api/setRate', 'POST', ani),
  meBgm: () => request<BgmMeInfo>('api/meBgm', 'POST', undefined, { silent: true }),
  bgmOauthCallback: (code: string) =>
    request<void>(`api/bgm/oauth/callback?code=${encodeURIComponent(code)}`, 'POST', undefined, { silent: true }),
  uploadFile: async (file: File) => {
    const token = getAuthToken()
    const formData = new FormData()
    formData.append('file', file)
    const headers: Record<string, string> = {}
    if (token) headers.Authorization = token
    const resp = await fetch('api/upload', { method: 'POST', headers, body: formData })
    const res = (await resp.json()) as ApiResult<string>
    if (res.code >= 200 && res.code < 300) return res
    if (res.code === 403) setAuthToken('')
    toast.error(res.message || '上传失败')
    throw new Error(res.message || '上传失败')
  },
  importBackup: async (file: File) => {
    const token = getAuthToken()
    const formData = new FormData()
    formData.append('file', file)
    const headers: Record<string, string> = {}
    if (token) headers.Authorization = token
    const resp = await fetch('api/importBackup', { method: 'POST', headers, body: formData })
    const res = (await resp.json()) as ApiResult<void>
    if (res.code >= 200 && res.code < 300) return res
    if (res.code === 403) setAuthToken('')
    toast.error(res.message || '导入备份失败')
    throw new Error(res.message || '导入备份失败')
  },
  exportBackupUrl: () => `api/exportBackup?s=${encodeURIComponent(getAuthToken())}`,
  trackersUpdate: (cfg: AppConfig) => request<void>('api/trackersUpdate', 'POST', cfg),
  getTgUpdates: (item: NotificationItem) => request<TgChatItem[]>('api/getTgUpdates', 'POST', item),
  getEmbyViews: (item: NotificationItem) => request<EmbyViewItem[]>('api/getEmbyViews', 'POST', item),
  scrape: (force: boolean, ani: AniItem) => request<void>(`api/scrape?force=${force}`, 'POST', ani),
  playList: (ani: AniItem) => request<PlayItem[]>('api/playList', 'POST', ani),
  rssToAni: async (ani: {
    url: string
    bgmUrl?: string
    subgroup?: string
    type: RssSubscriptionType
    enable?: boolean
    standbyRssList?: StandbyRssItem[]
  }) => {
    const params = new URL(ani.url).searchParams
    const { type, bgmUrl, subgroup } = ani
    const needsExplicitBgm = (type === 'ani-bt' && !params.get('bgmId')) ||
      (type === 'anime-garden' && !params.get('subject'))
    // 带显式 Bangumi 链接的镜像走通用解析，随后保留实际来源和字幕组名。
    const response = await request<AniItem>('api/rssToAni', 'POST', {
      ...ani,
      type: needsExplicitBgm && bgmUrl ? 'other' : type,
      subgroup: type === 'mikan' && !bgmUrl ? undefined : subgroup,
    })
    if (response.data) {
      response.data = { ...response.data, type, subgroup: subgroup || response.data.subgroup }
    }
    return response
  },

  // 聚合发现
  rssSourceList: (params: {
    source: RssSourceId
    text?: string
    bgmUrl?: string
    year?: number
    season?: string
  }) => request<RssSourceData>('api/rssSource/list', 'POST', params),
  rssSourceGroups: (source: RssSourceId, id: string) =>
    request<RssSourceGroup[]>('api/rssSource/groups', 'POST', { source, id }),

  // 下载任务
  torrentsInfos: () => request<TorrentInfo[]>('api/torrentsInfos', 'POST'),

  // 配置与插件与日志
  config: () => request<AppConfig>('api/config', 'POST'),
  setConfig: async (cfg: Partial<AppConfig>): Promise<ApiResult<void>> => {
    const payload = structuredClone(cfg)
    // 后端 ConfigService.setConfig 依赖请求体中的 login.password 为空来判断未修改密码；
    // 若省略 login 字段，后端会保留内存中的已加密密码并误判为密码变更，导致重置 tokenId 使登录失效。
    const username = payload.login?.username?.trim() || (await api.config()).data?.login?.username
    if (!username) {
      toast.error('无法读取当前登录名')
      throw new Error('无法读取当前登录名')
    }
    const rawPassword = payload.login?.password?.trim()
    payload.login = { username, password: rawPassword ? md5(rawPassword) : '' }
    return request<void>('api/setConfig', 'POST', payload)
  },
  downloadTools: () => request<string[]>('api/downloadTools', 'POST'),
  downloadPlugins: () => request<DownloadPluginMeta[]>('api/downloadPlugins', 'POST'),
  downloadLoginTest: (cfg: AppConfig) => request<void>('api/downloadLoginTest', 'POST', cfg),
  testProxy: (url: string, cfg: AppConfig) =>
    request<{ status?: number; time?: number; title?: string }>(
      `api/testProxy?url=${encodeURIComponent(base64Encode(url))}`,
      'POST',
      cfg,
      { silent: true },
    ),
  testNotification: (item: NotificationItem) =>
    request<void>('api/testNotification', 'POST', item),
  newNotification: () => request<NotificationItem>('api/newNotification', 'POST'),
  notificationPlugins: () => request<DownloadPluginMeta[]>('api/notificationPlugins', 'POST'),
  clearCache: () => request<void>('api/clearCache', 'POST'),
  updateApp: () => request<void>('api/update', 'POST'),
  plugins: (refresh = false) => request<PluginSource>(`api/plugins?refresh=${refresh}`, 'POST'),
  pluginSources: () => request<PluginSources>('api/plugins/sources', 'POST'),
  savePluginSources: (sources: CustomPluginSource[]) =>
    request<void>('api/plugins/sources/save', 'POST', sources),
  installPlugin: (plugin: PluginInfo) => request<void>('api/plugins/install', 'POST', plugin),
  updateAllPlugins: () => request<string[]>('api/plugins/updateAll', 'POST'),
  deletePlugin: (filename: string) =>
    request<void>(`api/plugins/delete?filename=${encodeURIComponent(filename)}`, 'POST'),
  uploadPlugin: async (file: File): Promise<ApiResult<void>> => {
    const formData = new FormData()
    formData.append('file', file)
    const headers: Record<string, string> = {}
    const token = getAuthToken()
    if (token) headers.Authorization = token
    const response = await fetch('api/plugins/upload', {
      method: 'POST',
      headers,
      body: formData,
    })
    const res = (await response.json()) as ApiResult<void>
    if (res.code >= 200 && res.code < 300) return res
    if (res.code === 403) setAuthToken('')
    toast.error(res.message || '上传插件失败')
    throw new Error(res.message || `HTTP ${res.code}`)
  },

  // Passkey 通行密钥
  passkeyStatus: () => request<PasskeyStatus>('api/passkey/status', 'POST', undefined, { silent: true }),
  passkeyLoginOptions: () => request<PasskeyOptionsResponse>('api/passkey/login/options', 'POST'),
  passkeyLoginVerify: (payload: Record<string, unknown>) =>
    request<string>('api/passkey/login/verify', 'POST', payload),
  passkeyList: () => request<PasskeyItem[]>('api/passkey/list', 'POST'),
  passkeyRegisterOptions: () => request<PasskeyOptionsResponse>('api/passkey/register/options', 'POST'),
  passkeyRegisterVerify: (payload: Record<string, unknown>) =>
    request<PasskeyItem>('api/passkey/register/verify', 'POST', payload),
  passkeyRename: (id: string, name: string) =>
    request<void>('api/passkey/rename', 'POST', { id, name }),
  passkeyDelete: (id: string) =>
    request<void>('api/passkey/delete', 'POST', { id }),

  logs: () => request<LogItem[]>('api/logs', 'POST'),
  clearLogs: () => request<void>('api/clearLogs', 'POST'),
}

/**
 * 先记录当前进程，再执行重启或更新操作。仅在探测到新进程后刷新。
 */
export async function restartAndWait(
  onProgress: (msg: string) => void,
  trigger: () => Promise<boolean> = async () => {
    await api.restart()
    return true
  },
) {
  const prevId = await api.ping()
  if (!await trigger()) return
  onProgress('正在重启 ANI-RSS，等待服务恢复…')

  await new Promise((r) => setTimeout(r, 2500))
  let sawDown = false
  const deadline = Date.now() + 90_000

  while (Date.now() < deadline) {
    const nextId = await api.ping()
    if (!nextId) {
      sawDown = true
    } else if (prevId && prevId !== 'ok' && nextId !== 'ok' ? nextId !== prevId : sawDown) {
      window.location.reload()
      return
    }
    await new Promise((r) => setTimeout(r, 1500))
  }
  toast.error('等待服务恢复超时，请手动刷新页面')
}
