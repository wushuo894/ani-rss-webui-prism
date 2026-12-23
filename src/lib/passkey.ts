/**
 * Passkey (WebAuthn) 浏览器端封装工具
 */

function isIpHostname(hostname: string): boolean {
  if (!hostname) return false
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(hostname)) return true
  return hostname.includes(':')
}

/**
 * 获取当前环境不可用 Passkey 的友好提示，若可用则返回空字符串
 */
export function getPasskeyUnsupportedReason(): string {
  if (typeof window === 'undefined') {
    return '当前环境不支持通行密钥'
  }
  if (isIpHostname(window.location.hostname)) {
    return 'Passkey 仅支持通过 HTTPS 域名或 localhost 访问，不支持 IP 地址'
  }
  if (!window.isSecureContext) {
    return 'Passkey 需要在 HTTPS 或 localhost 安全上下文下使用'
  }
  if (typeof window.PublicKeyCredential === 'undefined' || !navigator.credentials) {
    return '当前浏览器不支持 WebAuthn 通行密钥'
  }
  return ''
}

function base64urlToBuffer(base64url: string): Uint8Array<ArrayBuffer> {
  const padding = '='.repeat((4 - (base64url.length % 4)) % 4)
  const base64 = (base64url + padding).replace(/-/g, '+').replace(/_/g, '/')
  const raw = atob(base64)
  const buffer = new ArrayBuffer(raw.length)
  const bytes = new Uint8Array(buffer)
  for (let i = 0; i < raw.length; i++) {
    bytes[i] = raw.charCodeAt(i)
  }
  return bytes
}

function bufferToBase64url(buffer: ArrayBuffer | Uint8Array): string {
  const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer)
  let binary = ''
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i])
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

function createPasskeyError(message: string): Error {
  const err = new Error(message)
  err.name = 'PasskeyError'
  return err
}

interface RawCredentialDescriptor {
  type: PublicKeyCredentialType
  id: string
  transports?: AuthenticatorTransport[]
}

/**
 * 发起浏览器 Passkey 注册
 */
export async function startPasskeyRegistration(publicKeyOptions: Record<string, unknown>) {
  const rawUser = publicKeyOptions.user as Record<string, unknown>
  const excludeCredentials = ((publicKeyOptions.excludeCredentials as RawCredentialDescriptor[]) || []).map(
    (item) => ({
      ...item,
      id: base64urlToBuffer(item.id),
    }),
  )

  const publicKey = {
    ...publicKeyOptions,
    challenge: base64urlToBuffer(String(publicKeyOptions.challenge)),
    user: {
      ...rawUser,
      id: base64urlToBuffer(String(rawUser.id)),
    },
    excludeCredentials,
  } as unknown as PublicKeyCredentialCreationOptions

  const credential = (await navigator.credentials.create({ publicKey })) as PublicKeyCredential | null
  if (!credential) {
    throw createPasskeyError('未获取到通行密钥凭据')
  }

  const response = credential.response as AuthenticatorAttestationResponse
  const transports = typeof response.getTransports === 'function' ? response.getTransports() : []

  return {
    credentialId: bufferToBase64url(credential.rawId),
    attestationObject: bufferToBase64url(response.attestationObject),
    clientDataJSON: bufferToBase64url(response.clientDataJSON),
    transports,
  }
}

/**
 * 发起浏览器 Passkey 登录验证
 */
export async function startPasskeyAuthentication(publicKeyOptions: Record<string, unknown>) {
  const allowCredentials = ((publicKeyOptions.allowCredentials as RawCredentialDescriptor[]) || []).map(
    (item) => ({
      ...item,
      id: base64urlToBuffer(item.id),
    }),
  )

  const publicKey = {
    ...publicKeyOptions,
    challenge: base64urlToBuffer(String(publicKeyOptions.challenge)),
    allowCredentials,
  } as unknown as PublicKeyCredentialRequestOptions

  const assertion = (await navigator.credentials.get({ publicKey })) as PublicKeyCredential | null
  if (!assertion) {
    throw createPasskeyError('未获取到通行密钥验证结果')
  }

  const response = assertion.response as AuthenticatorAssertionResponse
  return {
    credentialId: bufferToBase64url(assertion.rawId),
    authenticatorData: bufferToBase64url(response.authenticatorData),
    clientDataJSON: bufferToBase64url(response.clientDataJSON),
    signature: bufferToBase64url(response.signature),
    userHandle: response.userHandle ? bufferToBase64url(response.userHandle) : '',
  }
}

/**
 * 将 WebAuthn 浏览器异常转换为中文提示
 */
export function formatPasskeyError(err: unknown): string {
  if (!err || typeof err !== 'object') {
    return '操作失败'
  }
  const e = err as { name?: string; message?: string }
  if (e.name === 'NotAllowedError') {
    return '已取消验证或操作超时'
  }
  if (e.name === 'InvalidStateError') {
    return '当前设备已绑定过该通行密钥'
  }
  if (e.name === 'SecurityError') {
    return '当前访问地址不符合 Passkey 安全上下文要求（需 HTTPS 域名或 localhost）'
  }
  if (e.name === 'NotSupportedError') {
    return '当前设备或浏览器不支持所请求的认证方式'
  }
  return e.message || '通行密钥操作失败'
}
