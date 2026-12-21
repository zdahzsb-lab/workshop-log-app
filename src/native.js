import { Capacitor } from '@capacitor/core'
import { App as CapApp } from '@capacitor/app'
import { Filesystem, Directory } from '@capacitor/filesystem'
import { Share } from '@capacitor/share'
import { StatusBar, Style } from '@capacitor/status-bar'
import { SplashScreen } from '@capacitor/splash-screen'
import { downloadFile } from './utils.js'

export function isNativeApp() {
  try {
    return Capacitor.isNativePlatform()
  } catch {
    return false
  }
}

export function getPlatform() {
  try {
    return Capacitor.getPlatform()
  } catch {
    return 'web'
  }
}

function sanitizeFilename(name) {
  return String(name || 'export.txt').replace(/[\\/:*?"<>|]/g, '_')
}

function toBytes(content) {
  if (content instanceof Uint8Array) return content
  if (content instanceof ArrayBuffer) return new Uint8Array(content)
  if (ArrayBuffer.isView(content)) {
    return new Uint8Array(content.buffer, content.byteOffset, content.byteLength)
  }
  return new TextEncoder().encode(String(content ?? ''))
}

function bytesToBase64(bytes) {
  const chunkSize = 0x8000
  let binary = ''
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize)
    binary += String.fromCharCode(...slice)
  }
  return btoa(binary)
}

/**
 * 统一导出入口：
 *  - 原生 App（Android / iOS）：写入应用缓存目录并调起系统分享面板（可存至文件、发微信、WPS/Excel 打开），无需申请危险存储权限。
 *  - 浏览器 / PWA：沿用 Blob 下载。
 */
export async function saveOrShareFile(filename, content, mime) {
  const safeName = sanitizeFilename(filename)
  if (!isNativeApp()) {
    downloadFile(safeName, content, mime)
    return { native: false, shared: false }
  }
  const base64 = bytesToBase64(toBytes(content))
  const saved = await Filesystem.writeFile({
    path: `exports/${safeName}`,
    data: base64,
    directory: Directory.Cache,
    recursive: true,
  })
  try {
    await Share.share({
      title: safeName,
      url: saved.uri,
      dialogTitle: '保存或分享导出文件',
    })
    return { native: true, shared: true, uri: saved.uri }
  } catch (err) {
    const msg = String(err?.message || err || '')
    if (/cancel|abort|dismiss/i.test(msg)) {
      return { native: true, shared: false, canceled: true, uri: saved.uri }
    }
    throw err
  }
}

/**
 * 初始化原生壳：状态栏样式、启动屏隐藏、安卓物理返回键拦截。
 */
export async function initNativeShell({ onBackButton } = {}) {
  if (!isNativeApp()) return () => {}

  try {
    await StatusBar.setOverlaysWebView({ overlay: false })
  } catch { /* iOS 或部分机型不支持 */ }
  try {
    await StatusBar.setStyle({ style: Style.Light })
  } catch { /* ignore */ }
  if (getPlatform() === 'android') {
    try {
      await StatusBar.setBackgroundColor({ color: '#ffffff' })
    } catch { /* ignore */ }
  }
  try {
    await SplashScreen.hide({ fadeOutDuration: 200 })
  } catch { /* ignore */ }

  let backHandle = null
  if (onBackButton) {
    try {
      backHandle = await CapApp.addListener('backButton', ({ canGoBack }) => {
        const handled = onBackButton({ canGoBack })
        if (!handled) {
          if (canGoBack) window.history.back()
          else CapApp.minimizeApp().catch(() => CapApp.exitApp().catch(() => {}))
        }
      })
    } catch { /* ignore */ }
  }

  return () => {
    try { backHandle?.remove?.() } catch { /* ignore */ }
  }
}
