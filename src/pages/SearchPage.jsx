import { useMemo, useState } from 'react'
import { Search, RotateCcw, Filter, SlidersHorizontal } from 'lucide-react'
import LogCard from '../components/LogCard.jsx'
import { STATUS, STATUS_ORDER } from '../constants.js'
import { activeOptions, sortByDate } from '../utils.js'

const EMPTY = {
  keyword: '', equipment: '', category: '', project: '', channel: '', fault: '', status: '', dateFrom: '', dateTo: '',
}

export default function SearchPage({ logs, allOptions, onEdit, onDelete, onHistory }) {
  const [filters, setFilters] = useState(EMPTY)
  const set = (key, value) => setFilters(f => ({ ...f, [key]: value }))

  const categories = useMemo(() => {
    const set0 = new Set(activeOptions(allOptions, 'equipment_category'))
    logs.forEach(l => { if (!l.deleted_at && l.equipment_category) set0.add(l.equipment_category) })
    return [...set0]
  }, [allOptions, logs])

  const projects = useMemo(() => {
    const set0 = new Set(activeOptions(allOptions, 'project_code'))
    logs.forEach(l => { if (!l.deleted_at && l.project_code) set0.add(l.project_code) })
    return [...set0].sort((a, b) => a.localeCompare(b, 'zh-CN', { numeric: true }))
  }, [allOptions, logs])

  const faults = useMemo(() => {
    const set0 = new Set(activeOptions(allOptions, 'fault_codes'))
    logs.forEach(l => (l.fault_codes || []).forEach(f => { if (!l.deleted_at) set0.add(f) }))
    return [...set0].sort((a, b) => a.localeCompare(b, 'zh-CN', { numeric: true }))
  }, [allOptions, logs])

  const hasFilter = Object.values(filters).some(v => String(v).trim())

  const results = useMemo(() => {
    const q = filters.keyword.trim().toLowerCase()
    const equipment = filters.equipment.trim().toLowerCase()
    const channel = filters.channel.trim().toLowerCase()
    const list = logs.filter(l => {
      if (l.deleted_at) return false
      if (equipment && !String(l.equipment_code).toLowerCase().includes(equipment)) return false
      if (filters.category && l.equipment_category !== filters.category) return false
      if (filters.project && l.project_code !== filters.project) return false
      if (channel && !String(l.channel).toLowerCase().includes(channel)) return false
      if (filters.fault && !(l.fault_codes || []).includes(filters.fault)) return false
      if (filters.status && l.status !== filters.status) return false
      if (filters.dateFrom && l.log_date < filters.dateFrom) return false
      if (filters.dateTo && l.log_date > filters.dateTo) return false
      if (q) {
        const haystack = [
          l.equipment_code, l.equipment_category, l.project_code, l.channel, l.description, l.log_date,
          ...(l.tags || []), ...(l.fault_codes || []), STATUS[l.status]?.label,
        ].join(' ').toLowerCase()
        if (!haystack.includes(q)) return false
      }
      return true
    })
    return sortByDate(list)
  }, [logs, filters])

  return (
    <div className="space-y-4">
      <section className="card p-4">
        <div className="mb-3 flex items-center gap-2">
          <SlidersHorizontal size={18} className="text-brand-700" />
          <h2 className="font-bold text-slate-800">全局筛选搜索</h2>
          {hasFilter && (
            <button type="button" onClick={() => setFilters(EMPTY)} className="ml-auto inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-brand-700 hover:bg-brand-50">
              <RotateCcw size={13} /> 清空条件
            </button>
          )}
        </div>

        <label className="relative block">
          <Search size={18} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            className="field pl-10"
            value={filters.keyword}
            onChange={e => set('keyword', e.target.value)}
            placeholder="搜索设备、分类、备注、标签、故障码…"
            aria-label="关键词"
          />
        </label>

        <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
          <div>
            <label htmlFor="f-equipment" className="mb-1 block text-xs font-semibold text-slate-500">设备号</label>
            <input id="f-equipment" className="field py-2" value={filters.equipment} onChange={e => set('equipment', e.target.value)} placeholder="如 2-16" autoCapitalize="off" spellCheck={false} />
          </div>
          <div>
            <label htmlFor="f-category" className="mb-1 block text-xs font-semibold text-slate-500">设备分类</label>
            <select id="f-category" className="field py-2" value={filters.category} onChange={e => set('category', e.target.value)}>
              <option value="">全部分类</option>
              {categories.map(c => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="f-project" className="mb-1 block text-xs font-semibold text-slate-500">项目号</label>
            <select id="f-project" className="field py-2" value={filters.project} onChange={e => set('project', e.target.value)}>
              <option value="">全部项目</option>
              {projects.map(p => <option key={p} value={p}>{p}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="f-channel" className="mb-1 block text-xs font-semibold text-slate-500">通道号</label>
            <input id="f-channel" className="field py-2" value={filters.channel} onChange={e => set('channel', e.target.value)} placeholder="如 1-4" autoCapitalize="off" spellCheck={false} />
          </div>
          <div>
            <label htmlFor="f-fault" className="mb-1 block text-xs font-semibold text-slate-500">故障码</label>
            <select id="f-fault" className="field py-2" value={filters.fault} onChange={e => set('fault', e.target.value)}>
              <option value="">全部故障码</option>
              {faults.map(f => <option key={f} value={f}>{f}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="f-status" className="mb-1 block text-xs font-semibold text-slate-500">处理状态</label>
            <select id="f-status" className="field py-2" value={filters.status} onChange={e => set('status', e.target.value)}>
              <option value="">全部状态</option>
              {STATUS_ORDER.map(s => <option key={s} value={s}>{STATUS[s].label}</option>)}
            </select>
          </div>
          <div className="col-span-2 sm:col-span-3">
            <span className="mb-1 block text-xs font-semibold text-slate-500">日期范围（可选）</span>
            <div className="flex items-center gap-1.5">
              <input type="date" className="field min-w-0 flex-1 px-2 py-2" value={filters.dateFrom} onChange={e => set('dateFrom', e.target.value)} aria-label="开始日期" />
              <span className="text-slate-400">–</span>
              <input type="date" className="field min-w-0 flex-1 px-2 py-2" value={filters.dateTo} onChange={e => set('dateTo', e.target.value)} aria-label="结束日期" />
            </div>
          </div>
        </div>
      </section>

      <div className="flex items-center justify-between px-1 text-sm text-slate-600">
        <span className="inline-flex items-center gap-1.5"><Filter size={14} /> 共找到 <strong className="text-slate-900">{results.length}</strong> 条记录</span>
        {filters.dateFrom && filters.dateTo && filters.dateFrom > filters.dateTo && <span className="text-xs text-red-600">开始日期晚于结束日期</span>}
      </div>

      {results.length === 0 ? (
        <div className="card px-6 py-10 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-400"><Search size={24} /></div>
          <p className="mt-3 font-semibold text-slate-600">{hasFilter ? '没有符合条件的记录' : '还没有可搜索的记录'}</p>
          <p className="mt-1 text-sm text-slate-400">{hasFilter ? '试试减少一两个条件，或清空条件重新搜索。' : '先在首页新增一条记录吧。'}</p>
        </div>
      ) : (
        <div className="space-y-3">
          {results.map(log => (
            <LogCard key={log.id} log={log} showDate onEdit={onEdit} onDelete={onDelete} onHistory={onHistory} />
          ))}
        </div>
      )}
    </div>
  )
}
