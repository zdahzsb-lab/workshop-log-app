import { useEffect, useMemo, useState } from 'react'
import { CalendarDays, ChevronLeft, ChevronRight, ClipboardPaste, FileText, ChevronDown, Inbox } from 'lucide-react'
import LogCard from '../components/LogCard.jsx'
import { STATUS, STATUS_ORDER } from '../constants.js'
import { formatDateCN, parseDateString, shiftDate, sortByDate, sortHomeActive, todayStr } from '../utils.js'

const WEEKDAYS = ['周日', '周一', '周二', '周三', '周四', '周五', '周六']

export default function HomePage({
  logs, selectedDate, setSelectedDate, onEdit, onDelete, onHistory, onImport, onReport,
}) {
  const [doneOpen, setDoneOpen] = useState(false)
  const today = todayStr()
  const dayLogs = useMemo(
    () => logs.filter(l => !l.deleted_at && l.log_date === selectedDate),
    [logs, selectedDate]
  )
  const active = useMemo(() => sortHomeActive(dayLogs.filter(l => l.status !== 'done')), [dayLogs])
  const done = useMemo(() => sortByDate(dayLogs.filter(l => l.status === 'done')), [dayLogs])
  const counts = useMemo(() => {
    const c = Object.fromEntries(STATUS_ORDER.map(s => [s, 0]))
    dayLogs.forEach(l => { if (c[l.status] != null) c[l.status] += 1 })
    return c
  }, [dayLogs])

  useEffect(() => { setDoneOpen(false) }, [selectedDate])

  const weekday = WEEKDAYS[parseDateString(selectedDate).getDay()]

  return (
    <div className="space-y-4">
      <section className="card p-3 sm:p-4">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setSelectedDate(shiftDate(selectedDate, -1))}
            className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 shadow-sm active:scale-95 hover:bg-slate-50"
            aria-label="前一天"
          >
            <ChevronLeft size={24} />
          </button>

          <label className="relative flex min-h-12 min-w-0 flex-1 cursor-pointer items-center justify-center gap-2 rounded-xl border border-brand-200 bg-brand-50 px-2 text-center text-brand-800 active:scale-[0.99]">
            <CalendarDays size={18} className="shrink-0" />
            <span className="truncate text-[15px] font-bold">{formatDateCN(selectedDate, false)}</span>
            <span className="shrink-0 text-xs font-medium text-brand-600">{weekday}</span>
            <input
              type="date"
              value={selectedDate}
              onChange={e => { if (e.target.value) setSelectedDate(e.target.value) }}
              className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
              aria-label="点击选择日期"
            />
          </label>

          <button
            type="button"
            onClick={() => setSelectedDate(shiftDate(selectedDate, 1))}
            className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 shadow-sm active:scale-95 hover:bg-slate-50"
            aria-label="后一天"
          >
            <ChevronRight size={24} />
          </button>
        </div>

        <div className="mt-2.5 flex items-center justify-between gap-2 px-1">
          <div className="text-xs text-slate-500">
            {selectedDate === today ? '正在查看今天' : '正在查看历史日期'}
            <span className="mx-1.5 text-slate-300">·</span>
            点击日期可打开日历
          </div>
          <button
            type="button"
            onClick={() => setSelectedDate(today)}
            disabled={selectedDate === today}
            className="inline-flex min-h-9 items-center rounded-lg border border-brand-200 bg-white px-3 text-xs font-bold text-brand-700 shadow-sm hover:bg-brand-50 disabled:cursor-default disabled:border-transparent disabled:bg-transparent disabled:text-slate-400 disabled:shadow-none"
          >
            今天
          </button>
        </div>

        <div className="mt-3 grid grid-cols-2 gap-2">
          <button type="button" onClick={() => onImport(selectedDate)} className="btn-secondary text-sm">
            <ClipboardPaste size={17} /> 批量导入
          </button>
          <button type="button" onClick={() => onReport(selectedDate)} className="btn-secondary text-sm">
            <FileText size={17} /> 生成日报
          </button>
        </div>
      </section>

      <section className="card p-3.5 sm:p-4" aria-label="当天状态统计">
        <div className="mb-2.5 flex items-baseline justify-between">
          <h2 className="text-sm font-bold text-slate-800">当天记录统计</h2>
          <span className="text-xs text-slate-500">共 <strong className="text-base font-bold text-slate-800">{dayLogs.length}</strong> 条</span>
        </div>
        <div className="grid grid-cols-4 gap-1.5 sm:gap-2.5">
          <div className="rounded-xl bg-brand-50/70 px-1 py-2 text-center">
            <div className="text-[11px] font-semibold text-brand-800">全部</div>
            <div className="mt-0.5 text-xl font-extrabold text-brand-900">{dayLogs.length}</div>
          </div>
          {STATUS_ORDER.map(s => (
            <div key={s} className="rounded-xl bg-slate-50 px-1 py-2 text-center">
              <div className="flex items-center justify-center gap-1 text-[11px] font-medium text-slate-500">
                <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${STATUS[s].dot}`} />
                <span className="truncate">{STATUS[s].short}</span>
              </div>
              <div className="mt-0.5 text-xl font-extrabold text-slate-800">{counts[s]}</div>
            </div>
          ))}
        </div>
      </section>

      <section aria-label="当天记录">
        {active.length === 0 && done.length === 0 && (
          <div className="card flex flex-col items-center px-6 py-12 text-center">
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-50 text-brand-600">
              <Inbox size={28} />
            </div>
            <h3 className="mt-3 font-bold text-slate-700">这一天还没有记录</h3>
            <p className="mt-1 max-w-xs text-sm leading-relaxed text-slate-500">点下方“新增记录”随手记一笔；车间没信号也能先保存在本机。</p>
          </div>
        )}

        {active.length > 0 && (
          <div className="space-y-3">
            {active.map(log => (
              <LogCard key={log.id} log={log} onEdit={onEdit} onDelete={onDelete} onHistory={onHistory} />
            ))}
          </div>
        )}

        {done.length > 0 && (
          <div className="mt-4">
            <button
              type="button"
              onClick={() => setDoneOpen(v => !v)}
              className="flex min-h-12 w-full items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50/70 px-4 text-sm font-semibold text-emerald-900"
              aria-expanded={doneOpen}
            >
              <span className="flex items-center gap-2">
                <span className="h-2 w-2 rounded-full bg-emerald-500" />
                已更换 / 已完成（{done.length}）
              </span>
              <ChevronDown size={18} className={`transition-transform ${doneOpen ? 'rotate-180' : ''}`} />
            </button>
            {doneOpen && (
              <div className="mt-3 space-y-3 opacity-95">
                {done.map(log => (
                  <LogCard key={log.id} log={log} onEdit={onEdit} onDelete={onDelete} onHistory={onHistory} />
                ))}
              </div>
            )}
          </div>
        )}

        {active.length > 0 && (
          <p className="mt-4 text-center text-xs text-slate-400">“勿动”已自动置顶并标红；“已完成”收在底部</p>
        )}
      </section>
    </div>
  )
}
