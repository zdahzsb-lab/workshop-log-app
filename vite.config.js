import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  plugins: [
    {
      name: 'validate-public-supabase-key',
      config(_, {mode}) {
        const key = loadEnv(mode, process.cwd(), 'VITE_SUPABASE_').VITE_SUPABASE_ANON_KEY?.trim()
        if (!key) return
        let role
        if (key.split('.').length === 3) {
          try { role = JSON.parse(Buffer.from(key.split('.')[1], 'base64url').toString()).role } catch { role = 'invalid' }
        }
        if (key.startsWith('sb_secret_') || (role && role !== 'anon')) throw Error('仅允许使用 Supabase 的 Publishable 或 anon 公钥，请检查环境变量。')
      },
    },
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      injectRegister: false,
      includeAssets: ['favicon.svg', 'apple-touch-icon.png'],
      manifest: {
        name: '设备维护与工作日志',
        short_name: '设备日志',
        description: '记录设备故障、现场排查与处理进度；离线可用，云端同步。',
        lang: 'zh-CN',
        theme_color: '#15635e',
        background_color: '#f2f5f4',
        display: 'standalone',
        orientation: 'portrait-primary',
        start_url: '/',
        scope: '/',
        icons: [
          { src: '/pwa-192x192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: '/pwa-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: '/pwa-maskable-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // 跳过 Service Worker 的 terser 压缩，避免部分 Node 环境下子进程提前退出
        mode: 'development',
        disableDevLogs: true,
        cleanupOutdatedCaches: true,
        clientsClaim: true,
        skipWaiting: true,
        globPatterns: ['**/*.{js,css,html,png,svg,ico,webmanifest}'],
        navigateFallback: '/index.html',
      },
    }),
  ],
  server: { host: '0.0.0.0', port: 5173 },
  preview: { host: '0.0.0.0', port: 4173 },
})
