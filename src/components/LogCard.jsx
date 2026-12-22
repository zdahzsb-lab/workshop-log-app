import { useState } from 'react'
import { Wrench, Layers, FolderKanban, Hash, Clock, Pencil, Trash2, ChevronDown, ChevronUp } from 'lucide-react'
import { STATUS } from '../constants.js'
import { formatDateTime, formatShortDate } from '../utils.js'

export default function LogCard({ log, onHistory, onEdit, onDelete, showDate = false }) {
  const [expanded, setExpanded] = useState(false)
  const status = STATUS[log.status] || STATUS.pending
  const danger = log.status === 'do_not_touch'
  const desc = log.description || ''
  const isLong = desc.length > 170 || desc.split('\n').length > 4

  return (
    <article className={`card relative overflow-hidden p-4 transition ${danger ? 'border-2 border-red-500 bg-red-50/40 ring-2 ring-red-100' : 'border border-slate-200/70'}`}>
      {danger && <div className="absolute inset-y-0 left-0 w-1.5 bg-red-600" aria-hidden="true" />}
      <div className={`flex items-start justify-between gap-2 ${danger ? 'pl-1.5' : ''}`}>
        <button
          type="button"
          onClick={() => onHistory?.(log.equipment_code)}
          className="group -ml-1 inline-flex min-h-10 items-center gap-1.5 rounded-lg px-1 text-left text-lg font-extrabold tracking-tight text-slate-900 hover:text-brand-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-600/30"
          title="查看该设备的全部履历"
        >
          <Wrench size={17} className="text-brand-700" />
          <span className="underline decoration-brand-300 decoration-dotted underline-offset-4 group-hover:decoration-brand-600">{log.equipment_code}</span>
        </button>
        <span className={`chip shrink-0 border py-1.5 text-[13px] font-bold ${status.badge}`}>
          <span className={`h-1.5 w-1.5 rounded-full ${danger ? 'bg-white' : status.dot}`} />
          {status.label}
        </span>
      </div>

      {(log.equipment_category || log.project_code || log.channel || log.fault_codes?.length || showDate) && (
        <div className={`mt-2 flex flex-wrap items-center gap-1.5 text-xs text-slate-600 ${danger ? 'pl-1.5' : ''}`}>
          {showDate && (
            <span className="inline-flex items-center rounded-md bg-slate-100 px-2 py-1 font-semibold text-slate-700">
              {formatShortDate(log.log_date)}
            </span>
          )}
          {log.equipment_category && (
            <span className="inline-flex items-center gap-1 rounded-md border border-teal-200 bg-teal-50 px-2 py-1 font-semibold text-teal-900">
              <Layers size={12} /> {log.equipment_category}
            </span>
          )}
          {log.project_code && (
            <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-1">
              <FolderKanban size={12} /> 项目 {log.project_code}
            </span>
          )}
          {log.channel && (
            <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-1">
              <Hash size={12} /> 通道 {log.channel}
            </span>
          )}
          {(log.fault_codes || []).map(code => (
            <span key={code} className="inline-flex items-center rounded-md border border-amber-200 bg-amber-50 px-2 py-1 font-bold text-amber-900">
              故障 {code}
            </span>
          ))}
        </div>
      )}

      {log.tags?.length > 0 && (
        <div className={`mt-2.5 flex flex-wrap gap-1.5 ${danger ? 'pl-1.5' : ''}`}>
          {log.tags.map(tag => (
            <span key={tag} className="chip border-brand-200/80 bg-brand-50 text-brand-800">{tag}</span>
          ))}
        </div>
      )}

      {desc.trim() && (
        <div className={`mt-3 rounded-xl px-3 py-2.5 text-[15px] leading-relaxed text-slate-700 ${danger ? 'bg-white/80' : 'bg-slate-50'}`}>
          <p
            className={`whitespace-pre-wrap break-words ${!expanded && isLong ? 'line-clamp-5' : ''}`}
            style={!expanded && isLong ? { display: '-webkit-box', WebkitLineClamp: 5, WebkitBoxOrient: 'vertical', overflow: 'hidden' } : undefined}
          >
            {desc}
          </p>
          {isLong && (
            <button type="button" onClick={() => setExpanded(v => !v)} className="mt-1 inline-flex min-h-8 items-center gap-1 text-xs font-semibold text-brand-700">
              {expanded ? <>收起 <ChevronUp size={14} /></> : <>展开全部 <ChevronDown size={14} /></>}
            </button>
          )}
        </div>
      )}

      <div className="mt-3 flex items-center justify-between gap-2 border-t border-slate-200/70 pt-2 text-xs text-slate-500">
        <span className="inline-flex items-center gap-1">
          <Clock size={12} /> 更新 {formatDateTime(log.updated_at)}
        </span>
        {(onEdit || onDelete) && (
          <div className={`flex items-center gap-0.5 ${danger ? 'pr-0' : '-mr-1'}`}>
            {onEdit && (
              <button type="button" onClick={() => onEdit(log)} className="btn-ghost text-xs font-medium">
                <Pencil size={14} /> 编辑
              </button>
            )}
            {onDelete && (
              <button type="button" onClick={() => onDelete(log)} className="btn-ghost text-xs font-medium text-red-600 hover:bg-red-50" aria-label={`删除 ${log.equipment_code} 的记录`}>
                <Trash2 size={14} /> 删除
              </button>
            )}
          </div>
        )}
      </div>
    </article>
  )
}
