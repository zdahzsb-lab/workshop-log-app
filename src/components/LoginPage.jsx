import { useState } from 'react'
import { Eye, EyeOff, LoaderCircle, LockKeyhole, WifiOff } from 'lucide-react'
import { supabase, REMEMBER_KEY } from '../supabase.js'
import { friendlyError } from '../utils.js'

export default function LoginPage({ onUseLocal, onOpenCloudConfig }) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [remember, setRemember] = useState(() => localStorage.getItem(REMEMBER_KEY) !== '0')
  const [showPassword, setShowPassword] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  function toggleRemember(checked) {
    setRemember(checked)
    localStorage.setItem(REMEMBER_KEY, checked ? '1' : '0')
  }

  async function handleSubmit(e) {
    e.preventDefault()
    if (busy) return
    const mail = email.trim()
    if (!mail || !password) { setError('请输入邮箱和密码'); return }
    if (!navigator.onLine) {
      setError('当前设备处于离线状态。首次登录或切换账号需要联网；已经记住登录的设备可以直接离线打开。')
      return
    }
    setBusy(true)
    setError('')
    try {
      const { error: err } = await supabase.auth.signInWithPassword({ email: mail, password })
      if (err) throw err
      // 登录成功后由 App 的 onAuthStateChange 切换页面
    } catch (err) {
      setError(friendlyError(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="relative flex min-h-dvh items-center justify-center overflow-hidden bg-gradient-to-br from-[#e8f4f1] via-[#f3f6f5] to-[#e3edf0] px-4 pb-[calc(2.5rem+env(safe-area-inset-bottom))] pt-[calc(2.5rem+env(safe-area-inset-top))]">
      <div className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-brand-200/40 blur-2xl" />
      <div className="pointer-events-none absolute -bottom-28 -left-20 h-72 w-72 rounded-full bg-sky-200/30 blur-2xl" />

      <div className="relative w-full max-w-sm">
        <div className="mb-6 text-center">
          <img src="/pwa-192x192.png" alt="" className="mx-auto h-20 w-20 rounded-[22px] shadow-lg shadow-brand-900/15" />
          <h1 className="mt-4 text-2xl font-extrabold tracking-tight text-slate-900">设备维护与工作日志</h1>
          <p className="mt-1.5 text-sm text-slate-500">手机随手记 · 离线不丢 · 云端同步</p>
        </div>

        <form onSubmit={handleSubmit} className="card space-y-4 p-5 sm:p-6" noValidate>
          <div>
            <label htmlFor="login-email" className="mb-1.5 block text-sm font-semibold text-slate-700">邮箱</label>
            <input
              id="login-email"
              type="email"
              className="field"
              value={email}
              onChange={e => setEmail(e.target.value)}
              placeholder="输入你的登录邮箱"
              autoComplete="username"
              inputMode="email"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              required
            />
          </div>

          <div>
            <label htmlFor="login-password" className="mb-1.5 block text-sm font-semibold text-slate-700">密码</label>
            <div className="relative">
              <input
                id="login-password"
                type={showPassword ? 'text' : 'password'}
                className="field pr-12"
                value={password}
                onChange={e => setPassword(e.target.value)}
                placeholder="输入登录密码"
                autoComplete="current-password"
                required
              />
              <button
                type="button"
                onClick={() => setShowPassword(v => !v)}
                className="absolute right-1 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-600"
                aria-label={showPassword ? '隐藏密码' : '显示密码'}
              >
                {showPassword ? <EyeOff size={19} /> : <Eye size={19} />}
              </button>
            </div>
          </div>

          <label className="flex min-h-11 cursor-pointer items-center gap-2.5 text-sm text-slate-600">
            <input
              type="checkbox"
              checked={remember}
              onChange={e => toggleRemember(e.target.checked)}
              className="h-5 w-5 rounded border-slate-300 accent-brand-700"
            />
            <span>记住登录（这台设备下次打开不用再输密码）</span>
          </label>

          {error && (
            <div role="alert" className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-sm leading-relaxed text-red-700">
              {!navigator.onLine && <WifiOff size={16} className="mt-0.5 shrink-0" />}
              <span>{error}</span>
            </div>
          )}

          <button type="submit" className="btn-primary w-full py-3 text-base" disabled={busy}>
            {busy ? <><LoaderCircle size={19} className="animate-spin" /> 正在登录…</> : <><LockKeyhole size={18} /> 登录</>}
          </button>

          <p className="text-center text-xs leading-relaxed text-slate-400">账号由管理员在 Supabase 后台创建，本应用不开放注册。</p>
        </form>

        {(onUseLocal || onOpenCloudConfig) && (
          <div className="mt-3 flex gap-2">
            {onUseLocal && (
              <button type="button" onClick={onUseLocal} className="btn-secondary flex-1 text-xs">
                先使用本机离线版
              </button>
            )}
            {onOpenCloudConfig && (
              <button type="button" onClick={onOpenCloudConfig} className="btn-secondary flex-1 text-xs">
                修改云端配置
              </button>
            )}
          </div>
        )}

        <p className="mt-4 text-center text-[11px] leading-relaxed text-slate-400">
          仅使用公开的 anon key + 行级安全（RLS）保护数据<br />不会也不能在前端保存 service_role 私钥
        </p>
      </div>
    </div>
  )
}
