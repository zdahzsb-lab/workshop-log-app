import { useState } from 'react'
import { Cloud, ShieldCheck, Trash2, AlertTriangle } from 'lucide-react'
import Modal from './Modal.jsx'
import {
  clearSupabaseConfig, getSupabaseConfig, saveSupabaseConfig, validateSupabaseConfig,
} from '../supabase.js'

export default function CloudConfigModal({ onClose, onSaved, hasLocalLogs = false }) {
  const existing = getSupabaseConfig()
  const [url, setUrl] = useState(existing.source === 'runtime' ? existing.url : existing.url || '')
  const [anonKey, setAnonKey] = useState(existing.source === 'runtime' ? existing.anonKey : '')
  const [error, setError] = useState('')

  const canClear = existing.source === 'runtime'

  function handleSave(e) {
    e.preventDefault()
    const check = validateSupabaseConfig(url, anonKey)
    if (!check.ok) {
      setError(check.error)
      return
    }
    const res = saveSupabaseConfig(url, anonKey)
    if (!res.ok) {
      setError(res.error || '保存配置失败')
      return
    }
    setError('')
    onSaved?.('saved')
  }

  function handleClear() {
    if (!window.confirm('确定清除在 App 内保存的云端连接配置吗？\n清除后不会删除本机或云端的日志记录。')) return
    clearSupabaseConfig()
    onSaved?.('cleared')
  }

  return (
    <Modal
      title="Supabase 云端同步配置"
      subtitle="配置后可在手机与电脑之间实时双向同步"
      onClose={onClose}
      size="max-w-lg"
      footer={
        <div className="flex items-center gap-2">
          {canClear && (
            <button type="button" className="btn-danger px-3 text-sm" onClick={handleClear}>
              <Trash2 size={16} /> 清除配置
            </button>
          )}
          <button type="button" className="btn-secondary flex-1" onClick={onClose}>取消</button>
          <button type="submit" form="cloud-config-form" className="btn-primary flex-[1.3]">
            <Cloud size={17} /> 保存并前往登录
          </button>
        </div>
      }
    >
      <form id="cloud-config-form" onSubmit={handleSave} className="space-y-4" noValidate>
        {existing.source === 'env' && (
          <div className="rounded-xl border border-sky-200 bg-sky-50 px-3 py-2.5 text-xs leading-relaxed text-sky-900">
            当前已通过构建环境变量内置默认 Supabase 项目。如需切换其他项目，可在下方填入新地址覆盖。
          </div>
        )}

        {hasLocalLogs && (
          <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5 text-xs leading-relaxed text-amber-900">
            <AlertTriangle size={16} className="mt-0.5 shrink-0" />
            <span>
              本机离线版中的数据与云端账号<b>完全隔离</b>，不会自动合并。如需把现有记录带到云端，请先取消并在“导出与防丢备份”里导出 JSON，登录云端后再“从 JSON 恢复”。
            </span>
          </div>
        )}

        {error && (
          <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-sm leading-relaxed text-red-700">
            {error}
          </div>
        )}

        <div>
          <label htmlFor="sb-url" className="mb-1.5 block text-sm font-semibold text-slate-700">
            Project URL <span className="text-red-500">*</span>
          </label>
          <input
            id="sb-url"
            type="url"
            className="field"
            value={url}
            onChange={e => { setUrl(e.target.value); setError('') }}
            placeholder="https://你的项目编号.supabase.co"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
          />
          <p className="mt-1 text-xs text-slate-400">在 Supabase → Project Settings → Data API 复制（勿带 /rest/v1）。</p>
        </div>

        <div>
          <label htmlFor="sb-key" className="mb-1.5 block text-sm font-semibold text-slate-700">
            Publishable / anon 公钥 <span className="text-red-500">*</span>
          </label>
          <textarea
            id="sb-key"
            rows={3}
            className="field resize-none font-mono text-xs leading-relaxed"
            value={anonKey}
            onChange={e => { setAnonKey(e.target.value); setError('') }}
            placeholder="粘贴 sb_publishable_... 或 anon public 公钥"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
          />
          <p className="mt-1 text-xs text-slate-400">在 Supabase → Project Settings → API Keys 复制公开密钥。</p>
        </div>

        <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3 text-xs leading-relaxed text-emerald-900">
          <div className="mb-1 flex items-center gap-1.5 font-bold">
            <ShieldCheck size={15} /> 安全提示与前置步骤
          </div>
          <ol className="list-decimal space-y-1 pl-4">
            <li>在 Supabase SQL Editor 运行项目附带的 <code>setup.sql</code>。</li>
            <li>在 Authentication → Users 手动创建账号并开启 Auto Confirm。</li>
            <li><b>绝对不要填入 service_role 或 sb_secret_ 私钥</b>，App 会自动拦截。</li>
          </ol>
        </div>
      </form>
    </Modal>
  )
}
