import { useCallback, useEffect, useRef, useState } from 'react'
import {
  Home as HomeIcon, Search as SearchIcon, Settings as SettingsIcon,
  Plus, CloudOff, RefreshCw, Check, LoaderCircle,
} from 'lucide-react'
import {
  supabase as supa, isConfigured, isOfflinePreferred, setOfflinePreferred, LOCAL_USER_ID,
} from './supabase.js'
import { openLocalStore } from './store.js'
import {
  activeOptions, buildBackup, buildCSV, buildXLSX, createSampleLogs,
  friendlyError, newId, todayStr, validateBackup, formatShortDate,
} from './utils.js'
import { initNativeShell, saveOrShareFile } from './native.js'
import LoginPage from './components/LoginPage.jsx'
import HomePage from './pages/HomePage.jsx'
import SearchPage from './pages/SearchPage.jsx'
import SettingsPage from './pages/SettingsPage.jsx'
import LogForm from './components/LogForm.jsx'
import HistoryModal from './components/HistoryModal.jsx'
import ImportModal from './components/ImportModal.jsx'
import ReportModal from './components/ReportModal.jsx'
import CloudConfigModal from './components/CloudConfigModal.jsx'

function headerSyncInfo({ syncing, online, syncError, outboxCount }) {
  if (syncing) return { label: '同步中', cls: 'border-sky-200 bg-sky-50 text-sky-800', icon: RefreshCw, spin: true }
  if (!online) return { label: '离线待同步', cls: 'border-amber-300 bg-amber-50 text-amber-900', icon: CloudOff }
  if (syncError) return { label: '同步失败', cls: 'border-red-200 bg-red-50 text-red-700', icon: CloudOff }
  if (outboxCount > 0) return { label: '同步中', cls: 'border-sky-200 bg-sky-50 text-sky-800', icon: RefreshCw, spin: true }
  return { label: '已同步', cls: 'border-emerald-200 bg-emerald-50 text-emerald-800', icon: Check }
}

export default function App() {
  const [session, setSession] = useState(undefined)
  const [cloudConfigOpen, setCloudConfigOpen] = useState(false)
  const [offlineMode, setOfflineMode] = useState(() => !isConfigured || isOfflinePreferred())
  const trial = offlineMode || session?.user?.id === LOCAL_USER_ID
  const [logs, setLogs] = useState([])
  const [allOptions, setAllOptions] = useState([])
  const [outboxCount, setOutboxCount] = useState(0)
  const [online, setOnline] = useState(() => navigator.onLine)
  const [syncing, setSyncing] = useState(false)
  const [syncError, setSyncError] = useState('')
  const [lastSyncedAt, setLastSyncedAt] = useState(null)

  const [view, setView] = useState('home')
  const [selectedDate, setSelectedDate] = useState(() => todayStr())
  const [formState, setFormState] = useState(null)
  const [historyCode, setHistoryCode] = useState(null)
  const [importDate, setImportDate] = useState(null)
  const [reportDate, setReportDate] = useState(null)
  const [toast, setToast] = useState(null)

  const storeRef = useRef(null)
  const syncBusyRef = useRef(false)
  const syncAgainRef = useRef(false)
  const syncNowRef = useRef(null)
  const toastTimerRef = useRef(null)
  const uiStateRef = useRef({})
  uiStateRef.current = { cloudConfigOpen, formState, historyCode, importDate, reportDate, view }

  const userId = session?.user?.id || null

  const notify = useCallback((message, type = 'info') => {
    setToast({ message, type, id: Date.now() })
    clearTimeout(toastTimerRef.current)
    toastTimerRef.current = setTimeout(() => setToast(null), 3600)
  }, [])
  useEffect(() => () => clearTimeout(toastTimerRef.current), [])

  // 原生 App Shell：状态栏、启动屏隐藏、安卓返回键关闭弹窗或返回首页
  useEffect(() => {
    let cleanup = null
    let disposed = false
    initNativeShell({
      onBackButton: () => {
        const s = uiStateRef.current
        if (s.cloudConfigOpen) { setCloudConfigOpen(false); return true }
        if (s.formState) { setFormState(null); return true }
        if (s.historyCode) { setHistoryCode(null); return true }
        if (s.importDate !== null) { setImportDate(null); return true }
        if (s.reportDate !== null) { setReportDate(null); return true }
        if (s.view !== 'home') { setView('home'); return true }
        return false
      },
    }).then(fn => {
      if (disposed) fn?.()
      else cleanup = fn
    })
    return () => { disposed = true; cleanup?.() }
  }, [])

  // 监听浏览器在线状态（全局只注册一次）
  useEffect(() => {
    const up = () => setOnline(true)
    const down = () => setOnline(false)
    window.addEventListener('online', up)
    window.addEventListener('offline', down)
    return () => { window.removeEventListener('online', up); window.removeEventListener('offline', down) }
  }, [])

  // 登录态：未配置云端或用户选择本机离线时直接打开本机数据库；已配置时走 Supabase 登录
  useEffect(() => {
    if (offlineMode || !supa) {
      setSession({ user: { id: LOCAL_USER_ID } })
      return
    }
    let active = true
    setSession(undefined)
    supa.auth.getSession()
      .then(({ data }) => { if (active) setSession(data.session ?? null) })
      .catch(() => { if (active) setSession(null) })
    const { data: listener } = supa.auth.onAuthStateChange((_event, sess) => {
      if (active) setSession(sess ?? null)
    })
    return () => { active = false; listener.subscription.unsubscribe() }
  }, [offlineMode])

  const refreshLocal = useCallback(async () => {
    const store = storeRef.current
    if (!store) return
    const [l, o, c] = await Promise.all([store.allLogs(), store.allOptions(), store.outboxCount()])
    if (storeRef.current !== store) return
    setLogs(l)
    setAllOptions(o)
    setOutboxCount(c)
  }, [])

  /**
   * 同步流程：先把本机 outbox 逐个上传，再从云端增量拉取。
   * 上传期间新保存的记录会被再次标记，循环补传，防止覆盖。
   */
  const syncNow = useCallback(async (manual = false) => {
    const store = storeRef.current
    if (!store || !supa || offlineMode || userId === LOCAL_USER_ID) return false
    if (!navigator.onLine) {
      if (manual) notify('当前没有网络，记录已保存在本机，联网后会自动补传', 'info')
      return false
    }
    if (syncBusyRef.current) {
      syncAgainRef.current = true
      if (manual) notify('正在同步中，新修改会自动接着上传', 'info')
      return false
    }
    syncBusyRef.current = true
    setSyncing(true)
    let failed = false
    try {
      const { data: { session: current } } = await supa.auth.getSession()
      if (!current || current.user.id !== userId || storeRef.current !== store) throw new Error('AUTH_REQUIRED')
      do {
        syncAgainRef.current = false
        await store.flush(supa)
        await store.pull(supa, manual)
      } while (syncAgainRef.current && navigator.onLine)
      setSyncError('')
      setLastSyncedAt(new Date())
      if (manual) notify('本机与云端已同步', 'success')
      return true
    } catch (err) {
      failed = true
      setSyncError(err?.message || String(err))
      if (manual) notify('同步失败：' + friendlyError(err), 'error')
      return false
    } finally {
      syncBusyRef.current = false
      setSyncing(false)
      try { await refreshLocal() } catch { /* 页面关闭或账号切换时忽略 */ }
      if (!failed && syncAgainRef.current && navigator.onLine) {
        syncAgainRef.current = false
        setTimeout(() => syncNowRef.current?.(false), 0)
      }
    }
  }, [notify, offlineMode, refreshLocal, userId])
  syncNowRef.current = syncNow

  // 打开当前账号专属的本机数据库
  useEffect(() => {
    let cancelled = false
    storeRef.current = null
    syncAgainRef.current = false
    setLogs([]); setAllOptions([]); setOutboxCount(0)
    setSyncError(''); setLastSyncedAt(null); setSyncing(false)
    setView('home'); setSelectedDate(todayStr())
    setFormState(null); setHistoryCode(null); setImportDate(null); setReportDate(null)
    if (!userId) return

    ;(async () => {
      try {
        const store = await openLocalStore(userId)
        if (cancelled) return
        storeRef.current = store
        await refreshLocal()
        if (!cancelled && navigator.onLine) syncNowRef.current?.(false)
      } catch (err) {
        if (!cancelled) notify('无法打开本机数据库：' + (err?.message || '未知错误'), 'error')
      }
    })()
    return () => {
      cancelled = true
      storeRef.current = null
    }
  }, [userId, refreshLocal, notify])

  // 实时同步 + 断网恢复 / 切回前台 / 定时补同步
  useEffect(() => {
    if (!userId || !supa || offlineMode) return
    let timer = null
    const schedulePull = () => {
      if (timer) return
      timer = setTimeout(() => { timer = null; syncNowRef.current?.(false) }, 350)
    }
    const channel = supa
      .channel(`workshop-realtime-${userId}-${Math.random().toString(36).slice(2)}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'work_logs', filter: `user_id=eq.${userId}` }, schedulePull)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'work_options', filter: `user_id=eq.${userId}` }, schedulePull)
      .subscribe()

    const onOnline = () => { if (navigator.onLine) syncNowRef.current?.(false) }
    const onVisible = () => {
      if (document.visibilityState === 'visible' && navigator.onLine) syncNowRef.current?.(false)
    }
    const interval = setInterval(() => {
      if (document.visibilityState === 'visible' && navigator.onLine) syncNowRef.current?.(false)
    }, 30000)
    window.addEventListener('online', onOnline)
    window.addEventListener('focus', onVisible)
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      clearTimeout(timer)
      clearInterval(interval)
      window.removeEventListener('online', onOnline)
      window.removeEventListener('focus', onVisible)
      document.removeEventListener('visibilitychange', onVisible)
      supa.removeChannel(channel)
    }
  }, [userId, offlineMode])

  useEffect(() => { window.scrollTo({ top: 0 }) }, [view])

  /** 所有本机修改都先写 IndexedDB + outbox，再触发补传。 */
  const commitLocal = useCallback(async (op, successMessage) => {
    const store = storeRef.current
    if (!store) { notify('本机存储尚未就绪，请稍候再试', 'error'); return false }
    try {
      await op(store)
      await refreshLocal()
      notify(successMessage, 'success')
      if (navigator.onLine) syncNowRef.current?.(false)
      return true
    } catch (err) {
      notify('保存到本机失败：' + (err?.message || '未知错误'), 'error')
      return false
    }
  }, [notify, refreshLocal])

  const handleSaveLog = useCallback(async record => {
    const ok = await commitLocal(store => store.saveLogs([record]), '记录已保存')
    if (ok) setSelectedDate(record.log_date)
    return ok
  }, [commitLocal])

  const handleDeleteLog = useCallback(log => {
    const extra = trial ? '' : '\n删除后其他设备也会同步移除。'
    if (!window.confirm(`确定删除【${log.equipment_code} · ${formatShortDate(log.log_date)}】这条记录吗？${extra}`)) return
    commitLocal(store => store.softDeleteLog(log.id), '记录已删除')
  }, [commitLocal, trial])

  const handleAddOption = useCallback((kind, name) =>
    commitLocal(store => store.addOption(kind, name), `已添加“${name}”`), [commitLocal])
  const handleRemoveOption = useCallback((kind, name) =>
    commitLocal(store => store.removeOption(kind, name), `已删除“${name}”`), [commitLocal])

  const handleImport = useCallback(async (items, date) => {
    const records = items.map(it => ({
      id: newId(), log_date: date, equipment_code: it.equipment_code,
      equipment_category: it.equipment_category || '',
      project_code: '', channel: '', fault_codes: [], tags: [],
      description: it.description || '', status: 'pending', is_sample: false,
      created_at: new Date().toISOString(), deleted_at: null,
    }))
    return commitLocal(store => store.saveLogs(records), `已导入 ${records.length} 条记录`)
  }, [commitLocal])

  const handleExportCSV = useCallback(async () => {
    try {
      const active = logs.filter(l => !l.deleted_at)
      const res = await saveOrShareFile(`设备维护日志_${todayStr()}.csv`, buildCSV(active), 'text/csv;charset=utf-8')
      if (res?.canceled) return
      notify(res?.native ? `已生成 CSV（${active.length} 条），请在面板中保存或分享` : `已导出 ${active.length} 条记录为 CSV`, 'success')
    } catch (err) {
      notify('导出 CSV 失败：' + (err?.message || '未知错误'), 'error')
    }
  }, [logs, notify])

  const handleExportExcel = useCallback(async () => {
    try {
      const active = logs.filter(l => !l.deleted_at)
      const data = await buildXLSX(active)
      const res = await saveOrShareFile(`设备维护日志_${todayStr()}.xlsx`, data, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
      if (res?.canceled) return
      notify(res?.native ? `已生成 Excel（${active.length} 条），请在面板中保存或分享` : `已导出 ${active.length} 条记录为 Excel 表格`, 'success')
    } catch (err) {
      notify('导出 Excel 失败：' + (err?.message || '未知错误'), 'error')
    }
  }, [logs, notify])

  const handleExportJSON = useCallback(async () => {
    try {
      const backup = buildBackup(logs, allOptions)
      const res = await saveOrShareFile(`设备维护日志_完整备份_${todayStr()}.json`, JSON.stringify(backup, null, 2), 'application/json;charset=utf-8')
      if (res?.canceled) return
      notify(res?.native ? `已生成完整备份（${logs.length} 条记录），请妥善保存` : `已导出完整备份（${logs.length} 条记录、${allOptions.length} 个选项）`, 'success')
    } catch (err) {
      notify('导出 JSON 失败：' + (err?.message || '未知错误'), 'error')
    }
  }, [logs, allOptions, notify])

  const handleRestoreFile = useCallback(async file => {
    let parsed
    try {
      const text = await file.text()
      parsed = validateBackup(JSON.parse(text))
    } catch (err) {
      notify('无法恢复：' + (err instanceof SyntaxError ? '文件不是有效的 JSON' : err.message), 'error')
      return
    }
    const activeCount = parsed.logs.filter(l => !l.deleted_at).length
    const ok = window.confirm(`备份中有 ${parsed.logs.length} 条记录（有效 ${activeCount} 条）、${parsed.options.length} 个选项。\n恢复会按记录 id 覆盖同 id 的本机与云端记录，不会删除备份之外的数据。\n\n确定恢复吗？`)
    if (!ok) return
    await commitLocal(store => store.restoreBackup(parsed), `已在本机恢复 ${parsed.logs.length} 条记录`)
  }, [commitLocal, notify])

  const handleImportSamples = useCallback(async () => {
    if (logs.some(l => l.is_sample && !l.deleted_at)) { notify('已有示例数据，请先清空示例再重新导入', 'info'); return }
    const samples = createSampleLogs()
    const existingProjects = activeOptions(allOptions, 'project_code')
    const extraProjects = [...new Set(samples.map(l => l.project_code).filter(Boolean))]
      .filter(p => !existingProjects.includes(p))
    return commitLocal(async store => {
      for (const project of extraProjects) await store.addOption('project_code', project)
      await store.saveLogs(samples)
    }, '已导入 7 条测试示例数据，可回首页查看')
  }, [logs, allOptions, commitLocal, notify])

  const handleClearSamples = useCallback(async () => {
    const samples = logs.filter(l => l.is_sample && !l.deleted_at)
    if (!samples.length) { notify('当前没有示例数据', 'info'); return }
    if (!window.confirm(`确定清空 ${samples.length} 条示例数据吗？\n只会删除标为示例的记录，你自己创建的记录不受影响。`)) return
    await commitLocal(async store => {
      for (const log of samples) await store.softDeleteLog(log.id)
    }, `已清空 ${samples.length} 条示例数据`)
  }, [logs, commitLocal, notify])

  const handleLogout = useCallback(async () => {
    if (trial) {
      if (isConfigured) {
        setOfflinePreferred(false)
        setOfflineMode(false)
      }
      return
    }
    if (outboxCount > 0 && !window.confirm(`还有 ${outboxCount} 条修改尚未上传云端。\n退出后它们仍保留在本机，下次用同一账号登录会自动补传。确定现在退出吗？`)) return
    if (!supa) return
    try {
      const { error } = await supa.auth.signOut({ scope: 'local' })
      if (error) throw error
    } catch {
      notify('未能完成退出，请检查网络并重试', 'error')
    }
  }, [outboxCount, trial, notify])

  const handleUseLocal = useCallback(() => {
    setOfflinePreferred(true)
    setOfflineMode(true)
  }, [])

  const handleEnterCloud = useCallback(() => {
    if (!isConfigured) {
      setCloudConfigOpen(true)
      return
    }
    setOfflinePreferred(false)
    setOfflineMode(false)
  }, [])

  const handleCloudConfigSaved = useCallback(() => {
    setCloudConfigOpen(false)
    window.location.reload()
  }, [])

  const handleSyncClick = useCallback(() => { syncNowRef.current?.(true) }, [])
  const openEdit = useCallback(log => { setHistoryCode(null); setFormState({ log }) }, [])
  const openDelete = useCallback(log => handleDeleteLog(log), [handleDeleteLog])
  const hasLocalLogs = trial && logs.some(l => !l.deleted_at)

  if (!offlineMode && session === undefined) {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center gap-3 bg-slate-50 text-slate-500">
        <LoaderCircle size={28} className="animate-spin text-brand-700" />
        <p className="text-sm">正在打开设备日志…</p>
      </div>
    )
  }
  if (!offlineMode && !session) {
    return (
      <>
        <LoginPage
          onUseLocal={handleUseLocal}
          onOpenCloudConfig={() => setCloudConfigOpen(true)}
        />
        {cloudConfigOpen && (
          <CloudConfigModal
            hasLocalLogs={false}
            onClose={() => setCloudConfigOpen(false)}
            onSaved={handleCloudConfigSaved}
          />
        )}
      </>
    )
  }

  const syncInfo = headerSyncInfo({ syncing, online, syncError, outboxCount })
  const SyncIcon = syncInfo.icon
  const email = session?.user?.email || ''

  const navItems = [
    { id: 'home', label: '首页', icon: HomeIcon },
    { id: 'search', label: '搜索', icon: SearchIcon },
    { id: 'settings', label: '设置', icon: SettingsIcon },
  ]

  return (
    <div className="min-h-dvh bg-[#f2f5f4] text-slate-900">
      <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/90 pt-[env(safe-area-inset-top)] backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-5xl items-center gap-3 px-3 sm:px-6">
          <button type="button" onClick={() => setView('home')} className="flex min-w-0 items-center gap-2 text-left">
            <img src="/pwa-192x192.png" alt="" className="h-8 w-8 shrink-0 rounded-[9px] shadow-sm" />
            <div className="min-w-0 leading-tight">
              <div className="truncate text-[15px] font-extrabold tracking-tight text-slate-900">设备维护日志</div>
              <div className="hidden text-[10px] font-medium tracking-wide text-slate-400 sm:block">本地保存 · 云端同步</div>
            </div>
          </button>

          <nav className="ml-3 hidden items-center gap-1 md:flex" aria-label="主导航">
            {navItems.map(item => {
              const Icon = item.icon
              const active = view === item.id
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setView(item.id)}
                  className={`inline-flex min-h-10 items-center gap-1.5 rounded-xl px-3 text-sm font-semibold transition ${active ? 'bg-brand-50 text-brand-800' : 'text-slate-500 hover:bg-slate-100 hover:text-slate-700'}`}
                >
                  <Icon size={17} /> {item.label}
                </button>
              )
            })}
          </nav>

          {trial ? (
            <button
              type="button"
              className="ml-auto inline-flex min-h-9 shrink-0 items-center gap-1 rounded-full border border-amber-300 bg-amber-50 px-3 text-xs font-bold text-amber-900 active:scale-[0.98]"
              onClick={() => setView('settings')}
              title="点此查看本机存储或配置云端同步"
            >
              <CloudOff size={13} /> 本机离线
            </button>
          ) : (
            <button
              type="button"
              onClick={handleSyncClick}
              disabled={syncing}
              aria-label={`同步状态：${syncInfo.label}${outboxCount ? `，${outboxCount} 条待上传` : ''}，点击立即同步`}
              title="点击立即同步"
              className={`ml-auto inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-full border px-2.5 text-xs font-bold transition active:scale-[0.98] sm:px-3.5 ${syncInfo.cls}`}
            >
              <SyncIcon size={15} className={syncInfo.spin ? 'animate-spin' : ''} />
              <span>{syncInfo.label}</span>
              {outboxCount > 0 && <span className="rounded-full bg-white/70 px-1.5 py-0.5 text-[10px] font-extrabold">{outboxCount}</span>}
            </button>
          )}
        </div>
      </header>

      <main className={`mx-auto w-full max-w-3xl px-3 pt-4 sm:px-6 md:pt-6 ${view === 'home' ? 'pb-[calc(164px+env(safe-area-inset-bottom))] md:pb-28' : 'pb-[calc(98px+env(safe-area-inset-bottom))] md:pb-16'}`}>
        {view === 'home' && (
          <HomePage
            logs={logs}
            selectedDate={selectedDate}
            setSelectedDate={setSelectedDate}
            onEdit={openEdit}
            onDelete={openDelete}
            onHistory={code => setHistoryCode(code)}
            onImport={date => setImportDate(date)}
            onReport={date => setReportDate(date)}
          />
        )}
        {view === 'search' && (
          <SearchPage
            logs={logs}
            allOptions={allOptions}
            onEdit={openEdit}
            onDelete={openDelete}
            onHistory={code => setHistoryCode(code)}
          />
        )}
        {view === 'settings' && (
          <SettingsPage
            trial={trial}
            userEmail={email}
            logs={logs}
            allOptions={allOptions}
            outboxCount={outboxCount}
            online={online}
            syncing={syncing}
            lastSyncedAt={lastSyncedAt}
            syncError={syncError}
            onSync={handleSyncClick}
            onLogout={handleLogout}
            onOpenCloudConfig={() => setCloudConfigOpen(true)}
            onEnterCloud={handleEnterCloud}
            onAddOption={handleAddOption}
            onRemoveOption={handleRemoveOption}
            onExportCSV={handleExportCSV}
            onExportExcel={handleExportExcel}
            onExportJSON={handleExportJSON}
            onRestoreFile={handleRestoreFile}
            onImportSamples={handleImportSamples}
            onClearSamples={handleClearSamples}
            notify={notify}
          />
        )}
      </main>

      {view === 'home' && (
        <button
          type="button"
          onClick={() => setFormState({ log: null })}
          className="fixed bottom-[calc(76px+env(safe-area-inset-bottom))] left-1/2 z-30 flex h-14 w-[calc(100%-28px)] max-w-sm -translate-x-1/2 items-center justify-center gap-2 rounded-2xl bg-brand-700 px-5 text-base font-bold text-white shadow-[0_8px_24px_rgba(21,99,94,0.32)] transition active:scale-[0.98] hover:bg-brand-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-400 md:bottom-6"
        >
          <Plus size={23} strokeWidth={2.5} /> 新增记录
        </button>
      )}

      <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md md:hidden" aria-label="底部导航">
        <div className="mx-auto grid h-16 max-w-md grid-cols-3">
          {navItems.map(item => {
            const Icon = item.icon
            const active = view === item.id
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setView(item.id)}
                aria-current={active ? 'page' : undefined}
                className={`flex flex-col items-center justify-center gap-1 text-[11px] font-semibold transition ${active ? 'text-brand-800' : 'text-slate-400'}`}
              >
                <span className={`flex h-7 w-12 items-center justify-center rounded-full ${active ? 'bg-brand-50' : ''}`}>
                  <Icon size={20} strokeWidth={active ? 2.4 : 1.9} />
                </span>
                {item.label}
              </button>
            )
          })}
        </div>
      </nav>

      {formState && (
        <LogForm
          trial={trial}
          initialDate={selectedDate}
          log={formState.log}
          logs={logs}
          allOptions={allOptions}
          onSave={handleSaveLog}
          onAddOption={handleAddOption}
          onClose={() => setFormState(null)}
        />
      )}
      {historyCode && (
        <HistoryModal
          equipmentCode={historyCode}
          logs={logs}
          onClose={() => setHistoryCode(null)}
          onEdit={openEdit}
        />
      )}
      {importDate !== null && (
        <ImportModal
          initialDate={importDate}
          allOptions={allOptions}
          onClose={() => setImportDate(null)}
          onImport={handleImport}
        />
      )}
      {reportDate !== null && (
        <ReportModal
          initialDate={reportDate}
          logs={logs}
          onClose={() => setReportDate(null)}
          notify={notify}
        />
      )}
      {cloudConfigOpen && (
        <CloudConfigModal
          hasLocalLogs={hasLocalLogs}
          onClose={() => setCloudConfigOpen(false)}
          onSaved={handleCloudConfigSaved}
        />
      )}

      {toast && (
        <div
          role="status"
          className={`animate-toast fixed left-1/2 top-[calc(4rem+env(safe-area-inset-top))] z-[70] w-max max-w-[calc(100%-28px)] -translate-x-1/2 rounded-xl px-4 py-3 text-sm font-medium leading-relaxed text-white shadow-xl ${
            toast.type === 'error' ? 'bg-red-700' : toast.type === 'success' ? 'bg-brand-800' : 'bg-slate-800'
          }`}
        >
          {toast.message}
        </div>
      )}
    </div>
  )
}
