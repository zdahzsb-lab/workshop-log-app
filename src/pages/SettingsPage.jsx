import { useRef, useState } from 'react'
import {
  LogOut, RefreshCw, CloudOff, Cloud, User, Download, Upload, Database,
  Trash2, Plus, Smartphone, Info, AlertTriangle, ListChecks, X, Check, HardDrive,
} from 'lucide-react'
import { OPTION_KINDS } from '../constants.js'
import { activeOptions, formatClock, friendlyError } from '../utils.js'
import { isNativeApp, getPlatform } from '../native.js'
import { isConfigured, supabaseProjectUrl } from '../supabase.js'

function statusMeta({ online, syncing, syncError, outboxCount }) {
  if (syncing) return { label: '同步中', cls: 'bg-sky-50 text-sky-800 border-sky-200', icon: RefreshCw, spin: true }
  if (!online) return { label: `离线待同步 · ${outboxCount}`, cls: 'bg-amber-50 text-amber-900 border-amber-300', icon: CloudOff }
  if (syncError) return { label: '同步失败', cls: 'bg-red-50 text-red-700 border-red-200', icon: CloudOff }
  if (outboxCount > 0) return { label: `同步中 · ${outboxCount}`, cls: 'bg-sky-50 text-sky-800 border-sky-200', icon: RefreshCw, spin: true }
  return { label: '已同步', cls: 'bg-emerald-50 text-emerald-800 border-emerald-200', icon: Check }
}

export default function SettingsPage({
  trial, userEmail, logs, allOptions, outboxCount, online, syncing, lastSyncedAt, syncError,
  onSync, onLogout, onOpenCloudConfig, onEnterCloud, onAddOption, onRemoveOption,
  onExportCSV, onExportExcel, onExportJSON, onRestoreFile, onImportSamples, onClearSamples, notify,
}) {
  const [optionKind, setOptionKind] = useState('tags')
  const [newOption, setNewOption] = useState('')
  const [adding, setAdding] = useState(false)
  const fileRef = useRef(null)
  const sm = statusMeta({ online, syncing, syncError, outboxCount })
  const StatusIcon = sm.icon
  const list = activeOptions(allOptions, optionKind)
  const sampleCount = logs.filter(l => l.is_sample && !l.deleted_at).length
  const activeLogCount = logs.filter(l => !l.deleted_at).length
  const native = isNativeApp()
  const platformLabel = getPlatform() === 'android' ? 'Android 应用' : getPlatform() === 'ios' ? 'iOS 应用' : '网页 / PWA'

  async function addOption() {
    const name = newOption.trim()
    if (!name || adding) return
    if (list.includes(name)) {
      notify?.(`“${name}”已经存在`, 'info')
      return
    }
    setAdding(true)
    const ok = await onAddOption(optionKind, name)
    setAdding(false)
    if (ok) setNewOption('')
  }

  async function removeOption(name) {
    if (!window.confirm(`删除“${name}”？\n已有记录不会受影响，只是以后新增时不再显示它（之后也可以重新添加）。`)) return
    await onRemoveOption(optionKind, name)
  }

  async function pickFile(e) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    if (file.size > 20 * 1024 * 1024) {
      notify?.('备份文件超过 20MB，请确认选择了正确的 JSON 文件', 'error')
      return
    }
    await onRestoreFile(file)
  }

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      {trial ? <section className="card p-4 sm:p-5">
        <div className="flex items-start gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-700"><HardDrive size={22} /></div>
          <div className="min-w-0 flex-1">
            <h2 className="font-bold text-slate-800">本机存储与云端同步</h2>
            <p className="mt-0.5 text-xs text-slate-500">当前为本机离线模式，无需账号即可直接记日志</p>
          </div>
          <span className="chip border border-amber-300 bg-amber-50 py-1.5 text-amber-900">
            <CloudOff size={13} /> 本机离线
          </span>
        </div>

        <dl className="mt-4 grid grid-cols-2 gap-2 rounded-xl bg-slate-50 p-3 text-xs">
          <div>
            <dt className="text-slate-500">有效记录</dt>
            <dd className="mt-0.5 text-sm font-bold text-slate-800">{activeLogCount} 条</dd>
          </div>
          <div>
            <dt className="text-slate-500">本机记录（含已删除）</dt>
            <dd className="mt-0.5 text-sm font-bold text-slate-800">{logs.length} 条</dd>
          </div>
        </dl>

        <p className="mt-3 text-xs leading-relaxed text-slate-500">
          所有记录均持久化保存在本机数据库（IndexedDB）中，重启 App 不丢失。如需在手机与电脑之间实时同步，可随时在下方配置 Supabase 项目。
        </p>

        <div className="mt-4 flex flex-col gap-2 sm:flex-row">
          {isConfigured ? (
            <>
              <button type="button" className="btn-primary flex-1 text-sm" onClick={onEnterCloud}>
                <Cloud size={17} /> 登录云端账号
              </button>
              <button type="button" className="btn-secondary flex-1 text-sm" onClick={onOpenCloudConfig}>
                修改云端配置
              </button>
            </>
          ) : (
            <button type="button" className="btn-primary w-full text-sm" onClick={onOpenCloudConfig}>
              <Cloud size={17} /> 配置 Supabase 云端同步
            </button>
          )}
        </div>
        {isConfigured && supabaseProjectUrl && (
          <p className="mt-2 truncate text-[11px] text-slate-400">已配置：{supabaseProjectUrl}</p>
        )}
      </section> : <section className="card p-4 sm:p-5">
        <div className="flex items-start gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-700"><User size={22} /></div>
          <div className="min-w-0 flex-1">
            <h2 className="font-bold text-slate-800">账号与同步</h2>
            <p className="mt-0.5 truncate text-sm text-slate-500">{userEmail || '已登录'}</p>
          </div>
          <span className={`chip border py-1.5 ${sm.cls}`}>
            <StatusIcon size={13} className={sm.spin ? 'animate-spin' : ''} /> {sm.label}
          </span>
        </div>

        <dl className="mt-4 grid grid-cols-2 gap-2 rounded-xl bg-slate-50 p-3 text-xs">
          <div>
            <dt className="text-slate-500">待上传修改</dt>
            <dd className="mt-0.5 text-sm font-bold text-slate-800">{outboxCount} 条</dd>
          </div>
          <div>
            <dt className="text-slate-500">上次同步完成</dt>
            <dd className="mt-0.5 text-sm font-bold text-slate-800">{lastSyncedAt ? formatClock(lastSyncedAt) : '—'}</dd>
          </div>
          <div>
            <dt className="text-slate-500">本机记录（含已删除）</dt>
            <dd className="mt-0.5 text-sm font-bold text-slate-800">{logs.length} 条</dd>
          </div>
          <div>
            <dt className="text-slate-500">网络状态</dt>
            <dd className="mt-0.5 text-sm font-bold text-slate-800">{online ? '在线' : '离线（数据保存在本机）'}</dd>
          </div>
        </dl>

        {syncError && (
          <div className="mt-3 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-xs leading-relaxed text-red-700">
            <AlertTriangle size={15} className="mt-0.5 shrink-0" />
            <span>最近一次同步失败：{friendlyError({ message: syncError })}
            </span>
          </div>
        )}

        <div className="mt-4 flex gap-2">
          <button type="button" className="btn-primary flex-1" onClick={onSync} disabled={syncing}>
            <RefreshCw size={17} className={syncing ? 'animate-spin' : ''} /> {syncing ? '同步中…' : '立即同步'}
          </button>
          <button type="button" className="btn-secondary flex-1" onClick={onLogout}>
            <LogOut size={17} /> 退出登录
          </button>
        </div>
        <div className="mt-2.5 flex items-center justify-between gap-2 text-xs text-slate-400">
          <span className="truncate">{supabaseProjectUrl || '已连接云端'}</span>
          {onOpenCloudConfig && (
            <button type="button" onClick={onOpenCloudConfig} className="shrink-0 font-semibold text-brand-700 hover:underline">
              云端配置
            </button>
          )}
        </div>
        <p className="mt-2 text-xs leading-relaxed text-slate-400">
          同一账号的电脑和手机实时双向同步；实时连接不可用时会每隔约 30 秒、网络恢复或切回页面时自动补同步。退出不会清除本机尚未上传的记录。
        </p>
      </section>}

      <section className="card p-4 sm:p-5">
        <h2 className="font-bold text-slate-800">快捷选项管理</h2>
        <p className="mt-0.5 text-xs text-slate-500">新增或删除后{trial ? '保存在本机' : '自动同步到其他设备'}；已有记录中的标签不会丢失。</p>

        <div className="mt-3 grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1 sm:grid-cols-4">
          {Object.entries(OPTION_KINDS).map(([kind, cfg]) => (
            <button
              key={kind}
              type="button"
              onClick={() => setOptionKind(kind)}
              className={`min-h-10 rounded-lg px-1 text-[13px] font-semibold transition ${optionKind === kind ? 'bg-white text-brand-800 shadow-sm' : 'text-slate-500'}`}
            >
              {cfg.label}
            </button>
          ))}
        </div>

        <div className="mt-3 flex gap-2">
          <input
            type="text"
            className="field min-w-0 flex-1 py-2"
            value={newOption}
            onChange={e => setNewOption(e.target.value)}
            placeholder={OPTION_KINDS[optionKind].placeholder}
            aria-label={`新增${OPTION_KINDS[optionKind].label}`}
            onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); addOption() } }}
          />
          <button type="button" className="btn-secondary shrink-0 px-3 text-sm" onClick={addOption} disabled={!newOption.trim() || adding}>
            <Plus size={16} /> 添加
          </button>
        </div>

        {list.length === 0 ? (
          <p className="mt-4 rounded-xl bg-slate-50 px-3 py-4 text-center text-sm text-slate-400">还没有{OPTION_KINDS[optionKind].label}，在上方添加一个吧。</p>
        ) : (
          <div className="mt-3 flex flex-wrap gap-2">
            {list.map(name => (
              <span key={name} className="inline-flex min-h-9 items-center gap-1 rounded-full border border-slate-200 bg-slate-50 pl-3 text-sm text-slate-700">
                {name}
                <button
                  type="button"
                  onClick={() => removeOption(name)}
                  className="flex h-9 w-9 items-center justify-center rounded-full text-slate-400 hover:bg-red-50 hover:text-red-600"
                  aria-label={`删除${OPTION_KINDS[optionKind].label} ${name}`}
                >
                  <X size={14} />
                </button>
              </span>
            ))}
          </div>
        )}
      </section>

      <section className="card p-4 sm:p-5">
        <h2 className="font-bold text-slate-800">导出与防丢备份</h2>
        <p className="mt-0.5 text-xs leading-relaxed text-slate-500">
          CSV 和 Excel（.xlsx）可直接用 Excel/WPS 打开；JSON 是完整备份，包含已删除标记和自定义选项，恢复时按记录 id 覆盖，不会删除备份之外的本机记录。
        </p>
        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
          <button type="button" className="btn-secondary text-sm" onClick={onExportCSV}><Download size={16} /> 导出 CSV</button>
          <button type="button" className="btn-secondary text-sm" onClick={onExportExcel}><Download size={16} /> 导出 Excel</button>
          <button type="button" className="btn-secondary text-sm" onClick={onExportJSON}><Database size={16} /> 导出 JSON</button>
          <button type="button" className="btn-secondary text-sm" onClick={() => fileRef.current?.click()}><Upload size={16} /> 从 JSON 恢复</button>
        </div>
        <input ref={fileRef} type="file" accept="application/json,.json" className="hidden" onChange={pickFile} />
        <p className="mt-2.5 text-xs text-slate-400">
          {native
            ? '点击导出会调起系统分享面板，可保存到手机文件管理、发送到微信或直接用 WPS/Excel 打开。建议定期导出 JSON 备份。'
            : 'CSV 导出当前全部未删除记录；JSON 恢复后会自动排队同步到云端。建议定期把 JSON 备份保存到网盘或电脑。'}
        </p>
      </section>

      <section className="card p-4 sm:p-5">
        <div className="flex items-center gap-2">
          <ListChecks size={18} className="text-brand-700" />
          <h2 className="font-bold text-slate-800">测试与示例数据</h2>
        </div>
        <p className="mt-1 text-xs leading-relaxed text-slate-500">
          7 条示例覆盖：2-16-3 跳闸/风机报价、2-16-3 驱动箱风机报警、3-15-1 勿动、3-24-3 通道 1-16 故障 06/0B、4-29-4 通道 1-4 故障 05、2-6-3 未更换、2-36-4 已更换。当前剩余 {sampleCount} 条。
        </p>
        <div className="mt-3 flex flex-col gap-2 sm:flex-row">
          <button
            type="button"
            className="btn-primary flex-1 text-sm" onClick={onImportSamples}
            disabled={sampleCount > 0}
          >
            <Plus size={17} /> 导入 7 条测试示例数据
          </button>
          <button
            type="button"
            className="btn-danger flex-1 text-sm" onClick={onClearSamples}
            disabled={sampleCount === 0}
          >
            <Trash2 size={17} /> 清空示例数据
          </button>
        </div>
        {sampleCount > 0 && <p className="mt-2 text-xs text-slate-400">已有示例数据；如需重新导入，请先清空示例。</p>}
      </section>

      {native ? (
        <section className="card p-4 sm:p-5">
          <div className="flex items-center gap-2">
            <Smartphone size={18} className="text-brand-700" />
            <h2 className="font-bold text-slate-800">关于设备日志 App</h2>
          </div>
          <dl className="mt-3 grid grid-cols-2 gap-2 rounded-xl bg-slate-50 p-3 text-xs">
            <div>
              <dt className="text-slate-500">应用版本</dt>
              <dd className="mt-0.5 text-sm font-bold text-slate-800">v1.1.0</dd>
            </div>
            <div>
              <dt className="text-slate-500">运行环境</dt>
              <dd className="mt-0.5 text-sm font-bold text-slate-800">{platformLabel}</dd>
            </div>
            <div className="col-span-2">
              <dt className="text-slate-500">数据安全提醒</dt>
              <dd className="mt-0.5 leading-relaxed text-slate-600">卸载 App 或清除应用数据会删除本机未同步记录，请定期点击“导出 JSON”备份到网盘或微信收藏。</dd>
            </div>
          </dl>
        </section>
      ) : (
        <section className="card p-4 sm:p-5">
          <div className="flex items-center gap-2">
            <Smartphone size={18} className="text-brand-700" />
            <h2 className="font-bold text-slate-800">安装到手机主屏幕（PWA）</h2>
          </div>
          <div className="mt-3 space-y-3 text-sm leading-relaxed text-slate-600">
            <div className="rounded-xl bg-slate-50 p-3">
              <p className="font-semibold text-slate-800">iPhone / iPad</p>
              <p className="mt-1">用 <b>Safari</b> 打开已部署的 HTTPS 网址 → 点底部 <b>分享</b> 按钮（方框向上箭头）→ 选择 <b>添加到主屏幕</b> → 点右上角 <b>添加</b>。</p>
            </div>
            <div className="rounded-xl bg-slate-50 p-3">
              <p className="font-semibold text-slate-800">安卓手机 / 电脑 Chrome</p>
              <p className="mt-1">打开 HTTPS 网址后，点浏览器菜单里的 <b>安装应用</b> 或 <b>添加到主屏幕</b>。</p>
            </div>
            <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
              <Info size={15} className="mt-0.5 shrink-0" />
              <p>PWA 的离线启动与“添加到主屏幕”需要 <b>HTTPS</b>（本机 localhost 调试除外）。部署到 Vercel、Netlify 或 Cloudflare Pages 后会自带 HTTPS。</p>
            </div>
            <p className="text-xs text-slate-400">离线时仍可打开应用、看记录、新增和修改；顶部会显示“离线待同步”，恢复网络后自动补传。</p>
          </div>
        </section>
      )}

      <p className="px-2 pb-2 text-center text-xs text-slate-400">设备维护与工作日志 · 本地优先 · 可选 Supabase 云端同步</p>
    </div>
  )
}
