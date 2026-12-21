import { useMemo, useState } from 'react'
import { Copy, Download, Share2, FileText, AlertTriangle } from 'lucide-react'
import Modal from './Modal.jsx'
import { copyText, generateReport, todayStr } from '../utils.js'
import { isNativeApp, saveOrShareFile } from '../native.js'

export default function ReportModal({ initialDate, logs, onClose, notify }) {
  const [mode, setMode] = useState('single')
  const [start, setStart] = useState(initialDate || todayStr())
  const [end, setEnd] = useState(initialDate || todayStr())
  const [copying, setCopying] = useState(false)

  const effectiveEnd = mode === 'single' ? start : end
  const invalid = !start || !effectiveEnd || start > effectiveEnd
  const report = useMemo(() => {
    if (invalid) return ''
    return generateReport(logs, start, effectiveEnd)
  }, [logs, start, effectiveEnd, invalid])
  const count = logs.filter(l => !l.deleted_at && l.log_date >= start && l.log_date <= effectiveEnd).length

  async function handleCopy() {
    if (invalid || copying) return
    setCopying(true)
    try {
      await copyText(report)
      notify?.('日报已复制，可以粘贴到工作群了', 'success')
    } catch (e) {
      notify?.(e.message || '复制失败，请长按文本框手动复制', 'error')
    } finally {
      setCopying(false)
    }
  }

  async function handleDownload() {
    if (invalid) return
    const name = `设备维护日报_${start}${mode === 'range' && end !== start ? `_至_${end}` : ''}.txt`
    try {
      const res = await saveOrShareFile(name, report, 'text/plain;charset=utf-8')
      if (res?.native && res.shared) notify?.('日报已生成，已打开分享面板', 'success')
      else if (!res?.native) notify?.('已下载日报 TXT', 'success')
    } catch (e) {
      notify?.('导出失败：' + (e?.message || '未知错误'), 'error')
    }
  }

  return (
    <Modal title="生成工作日报" subtitle="一键生成纯文本，可复制发到工作群" onClose={onClose} size="max-w-2xl">
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-2 rounded-xl bg-slate-100 p-1">
          <button type="button" onClick={() => setMode('single')} className={`min-h-10 rounded-lg text-sm font-semibold transition ${mode === 'single' ? 'bg-white text-brand-800 shadow-sm' : 'text-slate-500'}`}>按单日</button>
          <button type="button" onClick={() => setMode('range')} className={`min-h-10 rounded-lg text-sm font-semibold transition ${mode === 'range' ? 'bg-white text-brand-800 shadow-sm' : 'text-slate-500'}`}>按日期范围</button>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="report-start" className="mb-1.5 block text-sm font-semibold text-slate-700">{mode === 'single' ? '日报日期' : '开始日期'}</label>
            <input id="report-start" type="date" className="field" value={start} onChange={e => setStart(e.target.value)} />
          </div>
          {mode === 'range' && (
            <div>
              <label htmlFor="report-end" className="mb-1.5 block text-sm font-semibold text-slate-700">结束日期</label>
              <input id="report-end" type="date" className="field" value={end} min={start || undefined} onChange={e => setEnd(e.target.value)} />
            </div>
          )}
        </div>

        {invalid ? (
          <div className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-3 text-sm text-red-700">
            <AlertTriangle size={17} /> 结束日期不能早于开始日期，请重新选择。
          </div>
        ) : (
          <div className="flex items-center gap-1.5 px-1 text-xs text-slate-500">
            <FileText size={14} /> 这个范围共有 <strong className="text-slate-800">{count}</strong> 条记录（不含已删除）
          </div>
        )}

        <div>
          <label htmlFor="report-text" className="mb-1.5 block text-sm font-semibold text-slate-700">日报预览</label>
          <textarea
            id="report-text"
            readOnly
            rows={14}
            className="w-full resize-y rounded-xl border border-slate-300 bg-slate-50 p-3 font-mono text-[13px] leading-relaxed text-slate-800 focus:outline-none"
            value={invalid ? '' : report}
          />
        </div>

        <div className="grid grid-cols-2 gap-2">
          <button type="button" className="btn-secondary" onClick={handleDownload} disabled={invalid}>
            {isNativeApp() ? <Share2 size={17} /> : <Download size={17} />} {isNativeApp() ? '分享 TXT' : '下载 TXT'}
          </button>
          <button type="button" className="btn-primary" onClick={handleCopy} disabled={invalid || copying}>
            <Copy size={17} /> {copying ? '复制中…' : '复制日报'}
          </button>
        </div>
      </div>
    </Modal>
  )
}
