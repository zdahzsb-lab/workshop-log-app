import { useMemo } from 'react'
import { Wrench, Layers, Pencil, FolderKanban, Hash } from 'lucide-react'
import Modal from './Modal.jsx'
import { STATUS } from '../constants.js'
import { formatDateCN, sortForHistory } from '../utils.js'

export default function HistoryModal({ equipmentCode, logs, onClose, onEdit }) {
  const items = useMemo(
    () => sortForHistory(logs.filter(l => !l.deleted_at && l.equipment_code === equipmentCode)),
    [logs, equipmentCode]
  )
  const latestCategory = items.find(l => l.equipment_category)?.equipment_category || ''

  return (
    <Modal
      title={`设备履历 · ${equipmentCode}`}
      subtitle={`${latestCategory ? `${latestCategory} · ` : ''}共 ${items.length} 条历史记录，按日期倒序排列`}
      onClose={onClose}
      size="max-w-2xl"
    >
      {items.length === 0 ? (
        <p className="py-8 text-center text-sm text-slate-500">这台设备暂时没有其他记录。</p>
      ) : (
        <ol className="relative ml-2 space-y-4 border-l-2 border-slate-200 pb-2 pl-5">
          {items.map(log => {
            const st = STATUS[log.status] || STATUS.pending
            const danger = log.status === 'do_not_touch'
            return (
              <li key={log.id} className="relative">
                <span className={`absolute -left-[29px] top-4 flex h-4 w-4 items-center justify-center rounded-full border-2 border-white shadow ${danger ? 'bg-red-600' : st.dot}`} />
                <div className={`rounded-2xl border p-3.5 ${danger ? 'border-red-400 bg-red-50/50' : 'border-slate-200 bg-white'}`}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 text-sm font-bold text-slate-800">
                      <Wrench size={14} className="text-brand-700" />
                      {formatDateCN(log.log_date)}
                    </div>
                    <span className={`chip border py-1.5 ${st.badge}`}>{st.label}</span>
                  </div>
                  {(log.equipment_category || log.project_code || log.channel || log.fault_codes?.length) && (
                    <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                      {log.equipment_category && <span className="inline-flex items-center gap-1 rounded bg-teal-50 px-1.5 py-0.5 font-semibold text-teal-900"><Layers size={11} /> {log.equipment_category}</span>}
                      {log.project_code && <span className="inline-flex items-center gap-1"><FolderKanban size={12} /> {log.project_code}</span>}
                      {log.channel && <span className="inline-flex items-center gap-1"><Hash size={12} /> 通道 {log.channel}</span>}
                      {(log.fault_codes || []).map(code => <span key={code} className="rounded bg-amber-50 px-1.5 py-0.5 font-bold text-amber-900">故障 {code}</span>)}
                    </div>
                  )}
                  {log.tags?.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {log.tags.map(tag => <span key={tag} className="chip border-brand-200 bg-brand-50 text-brand-800">{tag}</span>)}
                    </div>
                  )}
                  {log.description?.trim() && (
                    <p className="mt-2 whitespace-pre-wrap break-words rounded-xl bg-slate-50 px-3 py-2 text-sm leading-relaxed text-slate-700">{log.description}</p>
                  )}
                  {onEdit && (
                    <div className="mt-2 flex justify-end">
                      <button type="button" onClick={() => onEdit(log)} className="btn-ghost text-xs font-semibold text-brand-700">
                        <Pencil size={13} /> 编辑这条
                      </button>
                    </div>
                  )}
                </div>
              </li>
            )
          })}
        </ol>
      )}
    </Modal>
  )
}
