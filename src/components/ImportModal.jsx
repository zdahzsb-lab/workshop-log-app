import { useState } from 'react'
import { AlertTriangle, Trash2, ArrowLeft, ListChecks } from 'lucide-react'
import Modal from './Modal.jsx'
import { activeOptions, isValidDateString, parseImportText, todayStr } from '../utils.js'

export default function ImportModal({ initialDate, allOptions = [], onClose, onImport }) {
  const [step, setStep] = useState('input')
  const [text, setText] = useState('')
  const [items, setItems] = useState([])
  const [leading, setLeading] = useState([])
  const [date, setDate] = useState(initialDate || todayStr())
  const [defaultCategory, setDefaultCategory] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const categories = activeOptions(allOptions, 'equipment_category')

  function parse() {
    const parsed = parseImportText(text)
    if (parsed.items.length === 0) {
      setError('没有识别到以设备编号开头的行。设备编号应类似 2-16-3，后面跟一个空格或制表符。')
      return
    }
    if (!isValidDateString(date)) { setError('请先选择归属日期'); return }
    setError('')
    setItems(parsed.items.map(it => ({ ...it, equipment_category: defaultCategory })))
    setLeading(parsed.leading)
    setStep('preview')
  }

  function updateItem(key, field, value) {
    setItems(list => list.map(it => it.key === key ? { ...it, [field]: value } : it))
  }

  function applyDefaultCategory(value) {
    setDefaultCategory(value)
    setItems(list => list.map(it => ({ ...it, equipment_category: value })))
  }

  async function confirm() {
    if (busy) return
    if (!isValidDateString(date)) { setError('请选择归属日期'); return }
    if (items.length === 0) { setError('至少要保留一条记录'); return }
    if (items.some(it => !it.equipment_code.trim())) { setError('每条记录都必须填写设备编号，或删掉空记录'); return }
    setBusy(true)
    setError('')
    const ok = await onImport(items.map(it => ({
      equipment_code: it.equipment_code.trim(),
      equipment_category: String(it.equipment_category || '').trim(),
      description: it.description.trim(),
    })), date)
    setBusy(false)
    if (ok) onClose()
  }

  return (
    <Modal
      title="批量导入旧备忘录"
      subtitle={step === 'input' ? '粘贴多行文字，按行首设备号自动拆分' : `已拆分成 ${items.length} 条，核对后再写入`}
      onClose={onClose}
      size="max-w-2xl"
      footer={
        step === 'input' ? (
          <div className="flex gap-2">
            <button type="button" className="btn-secondary flex-1" onClick={onClose}>取消</button>
            <button type="button" className="btn-primary flex-[1.5]" onClick={parse} disabled={!text.trim()}>
              <ListChecks size={18} /> 解析并预览
            </button>
          </div>
        ) : (
          <div className="flex gap-2">
            <button type="button" className="btn-secondary flex-1" onClick={() => { setError(''); setStep('input') }} disabled={busy}>
              <ArrowLeft size={16} /> 返回修改
            </button>
            <button type="button" className="btn-primary flex-[1.5]" onClick={confirm} disabled={busy || items.length === 0}>
              {busy ? '正在保存…' : `确认导入 ${items.length} 条`}
            </button>
          </div>
        )
      }
    >
      {step === 'input' && (
        <div className="space-y-4">
          <div className="rounded-xl bg-brand-50 px-3.5 py-3 text-sm leading-relaxed text-brand-900">
            <p className="font-semibold">怎么拆分？</p>
            <p className="mt-1">行首是设备编号（如 <b>2-16-3</b>）加空格，就作为一条新记录；后面不匹配的行，会自动拼到上一条的备注里。</p>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="import-date" className="mb-1.5 block text-sm font-semibold text-slate-700">这批记录的归属日期</label>
              <input id="import-date" type="date" className="field" value={date} onChange={e => setDate(e.target.value)} />
              <p className="mt-1 text-xs text-slate-400">导入后仍可在单条记录里修改日期。</p>
            </div>
            <div>
              <label htmlFor="import-category" className="mb-1.5 block text-sm font-semibold text-slate-700">默认设备分类（可选）</label>
              <select id="import-category" className="field" value={defaultCategory} onChange={e => setDefaultCategory(e.target.value)}>
                <option value="">暂不指定分类</option>
                {categories.map(c => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="import-text" className="mb-1.5 block text-sm font-semibold text-slate-700">粘贴苹果备忘录内容</label>
            <textarea
              id="import-text"
              rows={11}
              className="field resize-y leading-relaxed"
              value={text}
              onChange={e => setText(e.target.value)}
              placeholder={'例如：\n2-16-3 跳闸，风机报警，已经报价\n驱动箱报06，等配件\n3-15-1 勿动，设备已断电\n现场已挂警示牌'}
              spellCheck={false}
            />
          </div>

          {error && <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-sm text-red-700">{error}</div>}
        </div>
      )}

      {step === 'preview' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3 sm:grid-cols-2">
            <div>
              <label htmlFor="preview-date" className="mb-1.5 block text-sm font-semibold text-slate-700">统一归属日期</label>
              <input id="preview-date" type="date" className="field" value={date} onChange={e => setDate(e.target.value)} />
            </div>
            <div>
              <label htmlFor="preview-category" className="mb-1.5 block text-sm font-semibold text-slate-700">统一设备分类</label>
              <select id="preview-category" className="field" value={defaultCategory} onChange={e => applyDefaultCategory(e.target.value)}>
                <option value="">暂不指定分类</option>
                {categories.map(c => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>
            <p className="text-xs text-slate-500 sm:col-span-2">新记录状态默认为“待排查”，也可在下方单独调整每条的设备分类。</p>
          </div>

          {leading.length > 0 && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
              <p className="flex items-center gap-1.5 font-semibold"><AlertTriangle size={15} /> 开头有 {leading.length} 行没有设备号，未导入：</p>
              <pre className="mt-1.5 max-h-24 overflow-auto whitespace-pre-wrap break-words font-sans">{leading.slice(0, 5).join('\n')}{leading.length > 5 ? '\n…' : ''}</pre>
              <p className="mt-1">如果这是标题或说明，可以返回删掉后再解析。</p>
            </div>
          )}

          <div className="space-y-3">
            {items.map((it, idx) => (
              <div key={it.key} className="rounded-2xl border border-slate-200 bg-white p-3">
                <div className="flex items-center gap-2">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-brand-50 text-xs font-bold text-brand-700">{idx + 1}</span>
                  <input
                    type="text"
                    className="field min-w-0 flex-1 py-2 font-bold"
                    value={it.equipment_code}
                    onChange={e => updateItem(it.key, 'equipment_code', e.target.value)}
                    aria-label={`第 ${idx + 1} 条设备编号`}
                    autoCapitalize="off"
                    spellCheck={false}
                  />
                  <select
                    className="field w-32 shrink-0 px-2 py-2 text-xs sm:w-36"
                    value={it.equipment_category || ''}
                    onChange={e => updateItem(it.key, 'equipment_category', e.target.value)}
                    aria-label={`第 ${idx + 1} 条设备分类`}
                  >
                    <option value="">未分类</option>
                    {categories.map(c => <option key={c} value={c}>{c}</option>)}
                  </select>
                  <button type="button" onClick={() => setItems(list => list.filter(x => x.key !== it.key))} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-slate-400 hover:bg-red-50 hover:text-red-600" aria-label={`删除第 ${idx + 1} 条`}>
                    <Trash2 size={17} />
                  </button>
                </div>
                <textarea
                  rows={Math.min(6, Math.max(2, it.description.split('\n').length + 1))}
                  className="field mt-2 resize-y py-2 text-sm leading-relaxed"
                  value={it.description}
                  onChange={e => updateItem(it.key, 'description', e.target.value)}
                  placeholder="备注（可修改）"
                  aria-label={`第 ${idx + 1} 条备注`}
                />
              </div>
            ))}
          </div>

          {error && <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-sm text-red-700">{error}</div>}
        </div>
      )}
    </Modal>
  )
}
