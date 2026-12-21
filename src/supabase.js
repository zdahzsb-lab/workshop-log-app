import { createClient } from '@supabase/supabase-js'

/**
 * 安全提醒：
 * 前端只能使用公开的 Project URL 和 Publishable / anon 公钥。
 * anon/publishable key 是公开密钥，真正的数据隔离依靠数据库 RLS；
 * 绝对不要把 service_role 或 sb_secret_ 私钥填进环境变量、应用配置或聊天记录。
 */
export const REMEMBER_KEY = 'workshop-log-remember'
export const SUPABASE_CONFIG_KEY = 'workshop-log-supabase-config'
export const OFFLINE_MODE_KEY = 'workshop-log-offline-mode'
export const LOCAL_USER_ID = 'local-trial'

function safeStorage() {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null
  } catch {
    return null
  }
}

function decodeJwtRole(token) {
  const parts = String(token || '').split('.')
  if (parts.length !== 3) return null
  try {
    const b64 = parts[1].replace(/-/g, '+').replace(/_/g, '/')
    const padded = b64 + '='.repeat((4 - (b64.length % 4)) % 4)
    const json = atob(padded)
    return JSON.parse(json)?.role || 'invalid'
  } catch {
    return 'invalid'
  }
}

export function validateSupabaseConfig(rawUrl, rawKey) {
  const url = String(rawUrl || '').trim().replace(/\/+$/, '').replace(/\/rest\/v1$/i, '')
  const anonKey = String(rawKey || '').trim()
  if (!url || !anonKey) {
    return { ok: false, url, anonKey, error: '请填写完整的 Project URL 和 Publishable / anon 公钥' }
  }
  if (/你的|替换|YOUR_/i.test(url + anonKey)) {
    return { ok: false, url, anonKey, error: '请将示例占位文字替换为实际的 Supabase 项目信息' }
  }
  if (!/^(https:\/\/[^\s]+|http:\/\/(localhost|127\.0\.0\.1)(:\d+)?(\/[^\s]*)?)$/i.test(url)) {
    return { ok: false, url, anonKey, error: 'Project URL 需以 https:// 开头（例如 https://xxxx.supabase.co）' }
  }
  if (anonKey.startsWith('sb_secret_')) {
    return { ok: false, url, anonKey, error: '安全拦截：请勿填写 sb_secret_ 私钥，仅允许 Publishable 或 anon 公钥' }
  }
  const role = decodeJwtRole(anonKey)
  if (role && role !== 'anon') {
    return { ok: false, url, anonKey, error: '安全拦截：检测到非 anon 公钥（如 service_role），请改用 anon / Publishable 公钥' }
  }
  return { ok: true, url, anonKey }
}

function readRuntimeConfig() {
  const ls = safeStorage()
  if (!ls) return null
  try {
    const raw = ls.getItem(SUPABASE_CONFIG_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw)
    const check = validateSupabaseConfig(parsed?.url, parsed?.anonKey)
    return check.ok ? { url: check.url, anonKey: check.anonKey } : null
  } catch {
    return null
  }
}

export function getSupabaseConfig() {
  const runtime = readRuntimeConfig()
  if (runtime) return { ...runtime, source: 'runtime' }

  const envUrl = (import.meta.env?.VITE_SUPABASE_URL || '').trim()
  const envKey = (import.meta.env?.VITE_SUPABASE_ANON_KEY || '').trim()
  const envCheck = validateSupabaseConfig(envUrl, envKey)
  if (envCheck.ok) return { url: envCheck.url, anonKey: envCheck.anonKey, source: 'env' }

  return { url: '', anonKey: '', source: 'none' }
}

export function saveSupabaseConfig(rawUrl, rawKey) {
  const check = validateSupabaseConfig(rawUrl, rawKey)
  if (!check.ok) return check
  const ls = safeStorage()
  if (!ls) return { ok: false, error: '无法访问本机存储' }
  ls.setItem(SUPABASE_CONFIG_KEY, JSON.stringify({ url: check.url, anonKey: check.anonKey }))
  ls.removeItem(OFFLINE_MODE_KEY)
  return check
}

export function clearSupabaseConfig() {
  const ls = safeStorage()
  if (!ls) return
  ls.removeItem(SUPABASE_CONFIG_KEY)
  ls.removeItem(OFFLINE_MODE_KEY)
}

export function isOfflinePreferred() {
  return safeStorage()?.getItem(OFFLINE_MODE_KEY) === '1'
}

export function setOfflinePreferred(preferred) {
  const ls = safeStorage()
  if (!ls) return
  if (preferred) ls.setItem(OFFLINE_MODE_KEY, '1')
  else ls.removeItem(OFFLINE_MODE_KEY)
}

const activeConfig = getSupabaseConfig()

export const supabaseConfigSource = activeConfig.source
export const supabaseProjectUrl = activeConfig.url
export const isConfigured = activeConfig.source !== 'none'

/**
 * “记住登录”默认开启：会话存入 localStorage，App 再打开无需重输密码。
 * 关闭后改用 sessionStorage，关闭应用/标签后自动清空登录状态。
 */
const authStorage = {
  getItem(key) {
    const ls = safeStorage()
    if (!ls) return null
    return ls.getItem(REMEMBER_KEY) === '0'
      ? sessionStorage.getItem(key)
      : ls.getItem(key)
  },
  setItem(key, value) {
    const ls = safeStorage()
    if (!ls) return
    if (ls.getItem(REMEMBER_KEY) === '0') {
      ls.removeItem(key)
      sessionStorage.setItem(key, value)
    } else {
      sessionStorage.removeItem(key)
      ls.setItem(key, value)
    }
  },
  removeItem(key) {
    safeStorage()?.removeItem(key)
    try { sessionStorage.removeItem(key) } catch { /* ignore */ }
  },
}

export const supabase = isConfigured
  ? createClient(activeConfig.url, activeConfig.anonKey, {
      auth: {
        storage: authStorage,
        storageKey: 'workshop-log-auth',
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: false,
      },
    })
  : null
