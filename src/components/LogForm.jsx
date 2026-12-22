import { useMemo, useRef, useState } from 'react'
import { Plus, Wrench, X } from 'lucide-react'
import Modal from './Modal.jsx'
import { STATUS, STATUS_ORDER } from '../constants.js'
import { activeOptions, equipmentSuggestions, isValidDateString, newId, todayStr } from '../utils.js'

export default function LogForm({ log, initialDate, trial, logs, allOptions, onSave, onAddOption, onClose }) {
  const editing = Boolean(log)
  const firstRef = useRef(null)
  const idRef = useRef(log?.id || newId())
  const createdRef = useRef(log?.created_at || new Date().toISOString())
  const [form, setForm] = useState(() => ({
    log_date: log?.log_date || initialDate || todayStr(),
    equipment_code: log?.equipment_code || '',
    equipment_category: log?.equipment_category || '',
    project_code: log?.project_code || '',
    channel: log?.channel || '',
    fault_codes: [...(log?.fault_codes || [])],
    tags: [...(log?.tags || [])],
    description: log?.description || '',
    status: log?.status || 'pending',
  }))
  const [newCategory, setNewCategory] = useState('')
  const [newProject, setNewProject] = useState('')
  const [newFault, setNewFault] = useState('')
  const [newTag, setNewTag] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const categories = activeOptions(allOptions, 'equipment_category')
  const tags = activeOptions(allOptions, 'tags')
  const faultCodes = activeOptions(allOptions, 'fault_codes')
  const projects = activeOptions(allOptions, 'project_code')
  const suggestions = equipmentSuggestions(logs)

  // 根据历史记录推断某设备编号最近使用的设备分类
  const categoryByEquipment = useMemo(() => {
    const map = new Map()
    const sorted = [...(logs || [])]
      .filter(l => !l.deleted_at && l.equipment_code && l.equipment_category)
      .sort((a, b) => String(b.log_date).localeCompare(String(a.log_date)) || String(b.created_at).localeCompare(String(a.created_at)))
    for (const item of sorted) {
      if (!map.has(item.equipment_code)) map.set(item.equipment_code, item.equipment_category)
    }
    return map
  }, [logs])

  const visibleSuggestions = useMemo(() => {
    const q = form.equipment_code.trim().toLowerCase()
    return suggestions
      .filter(code => !q || code.toLowerCase().includes(q))
      .filter(code => code !== form.equipment_code.trim())
      .slice(0, 6)
  }, [suggestions, form.equipment_code])

  const setField = (key, value) => setForm(f => ({ ...f, [key]: value }))
  const toggleIn = (key, value) => setForm(f => ({
    ...f,
    [key]: f[key].includes(value) ? f[key].filter(v => v !== value) : [...f[key], value],
  }))

  function pickEquipment(code) {
    setForm(f => ({
      ...f,
      equipment_code: code,
      equipment_category: f.equipment_category || categoryByEquipment.get(code) || '',
    }))
  }

  async function handleAddOption(kind, name, after) {
    const trimmed = name.trim()
    if (!trimmed) return
    const existing = activeOptions(allOptions, kind)
    if (!existing.includes(trimmed)) {
      const ok = await onAddOption(kind, trimmed)
      if (!ok) return
    }
    after(trimmed)
  }

  async function addCategory() {
    const name = newCategory.trim()
    if (!name) return
    await handleAddOption('equipment_category', name, value => {
      setField('equipment_category', value)
      setNewCategory('')
    })
  }

  async function addProject() {
    const name = newProject.trim()
    if (!name) return
    await handleAddOption('project_code', name, value => {
      setField('project_code', value)
      setNewProject('')
    })
  }

  async function addTag() {
    const name = newTag.trim()
    if (!name) return
    await handleAddOption('tags', name, value => {
      setForm(f => ({ ...f, tags: f.tags.includes(value) ? f.tags : [...f.tags, value] }))
      setNewTag('')
    })
  }

  async function addFault() {
    const name = newFault.trim()
    if (!name) return
    await handleAddOption('fault_codes', name, value => {
      setForm(f => ({ ...f, fault_codes: f.fault_codes.includes(value) ? f.fault_codes : [...f.fault_codes, value] }))
      setNewFault('')
    })
  }

  async function handleSubmit(e) {
    e.preventDefault()
    if (busy) return
    const equipment = form.equipment_code.trim()
    if (!isValidDateString(form.log_date)) { setError('请选择有效的日期'); return }
    if (!equipment) { setError('请填写设备编号，例如 2-16-3'); return }
    setError('')
    setBusy(true)
    const record = {
      id: idRef.current,
      log_date: form.log_date,
      equipment_code: equipment,
      equipment_category: form.equipment_category.trim(),
      project_code: form.project_code,
      channel: form.channel.trim(),
      fault_codes: [...new Set(form.fault_codes.map(s => s.trim()).filter(Boolean))],
      tags: [...new Set(form.tags.map(s => s.trim()).filter(Boolean))],
      description: form.description,
      status: form.status,
      is_sample: Boolean(log?.is_sample),
      created_at: createdRef.current,
      deleted_at: log?.deleted_at || null,
    }
    const ok = await onSave(record)
    setBusy(false)
    if (ok) onClose()
  }

  const tagChip = (value, selected, onToggle) => (
    <button
      key={value}
      type="button"
      aria-pressed={selected}
      onClick={onToggle}
      className={`inline-flex min-h-10 items-center gap-1 rounded-full border px-3 py-1.5 text-sm font-medium transition active:scale-[0.98] ${
        selected
          ? 'border-brand-700 bg-brand-700 text-white shadow-sm'
          : 'border-slate-300 bg-white text-slate-700 hover:border-brand-400 hover:bg-brand-50'
      }`}
    >
      {selected && <X size={13} />}
      {value}
    </button>
  )

  const allCategories = form.equipment_category && !categories.includes(form.equipment_category)
    ? [...categories, form.equipment_category] : categories
  const allProjects = form.project_code && !projects.includes(form.project_code)
    ? [...projects, form.project_code] : projects
  const allTags = [...new Set([...tags, ...form.tags])]
  const allFaults = [...new Set([...faultCodes, ...form.fault_codes])]

  return (
    <Modal
      title={editing ? '编辑记录' : '新增记录'}
      subtitle={trial ? '本机离线保存 · 可在设置中连接云端同步' : '记录先保存在本机，联网后自动同步到云端'}
      onClose={onClose}
      size="max-w-2xl"
      footer={
        <div className="flex items-center justify-end gap-2">
          <button type="button" className="btn-secondary flex-1 sm:flex-none" onClick={onClose} disabled={busy}>取消</button>
          <button type="submit" form="log-form" className="btn-primary flex-[1.4] sm:flex-none sm:min-w-32" disabled={busy}>
            {busy ? '保存中…' : editing ? '保存修改' : '保存记录'}
          </button>
        </div>
      }
    >
      <form id="log-form" onSubmit={handleSubmit} className="space-y-4" noValidate>
        {error && <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-sm text-red-700">{error}</div>}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="log-date" className="mb-1.5 block text-sm font-semibold text-slate-700">日期 <span className="text-red-500">*</span></label>
            <input id="log-date" type="date" className="field" value={form.log_date} onChange={e => setField('log_date', e.target.value)} required />
          </div>
          <div>
            <label htmlFor="equipment" className="mb-1.5 block text-sm font-semibold text-slate-700">设备编号 <span className="text-red-500">*</span></label>
            <input
              ref={firstRef}
              id="equipment"
              type="text"
              className="field"
              list="equipment-suggestions"
              value={form.equipment_code}
              onChange={e => setField('equipment_code', e.target.value)}
              placeholder="例如 2-16-3"
              autoComplete="off"
              autoCapitalize="off"
              autoCorrect="off"
              spellCheck={false}
              required
            />
            <datalist id="equipment-suggestions">
              {suggestions.map(code => <option key={code} value={code} />)}
            </datalist>
            {visibleSuggestions.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {visibleSuggestions.map(code => (
                  <button key={code} type="button" onClick={() => pickEquipment(code)} className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-xs font-medium text-slate-600 hover:border-brand-300 hover:bg-brand-50">
                    <Wrench size={11} /> {code}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        <div>
          <p className="mb-2 text-sm font-semibold text-slate-700">设备分类 <span className="ml-1 text-xs font-normal text-slate-400">单选，可新增</span></p>
          <div className="flex flex-wrap gap-2">
            {allCategories.map(value => tagChip(
              value,
              form.equipment_category === value,
              () => setField('equipment_category', form.equipment_category === value ? '' : value)
            ))}
          </div>
          <div className="mt-2 flex gap-2">
            <input
              type="text"
              className="field min-w-0 flex-1 py-2"
              value={newCategory}
              onChange={e => setNewCategory(e.target.value)}
              placeholder="新增设备分类，如 静置架、堆垛机…"
              aria-label="新增设备分类"
              onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); addCategory() } }}
            />
            <button type="button" className="btn-secondary shrink-0 px-3 text-sm" onClick={addCategory} disabled={!newCategory.trim()}>
              <Plus size={16} /> 新增
            </button>
          </div>
        </div>

        <div>
          <label htmlFor="project-code" className="mb-1.5 block text-sm font-semibold text-slate-700">项目号</label>
          <select id="project-code" className="field" value={form.project_code} onChange={e => setField('project_code', e.target.value)}>
            <option value="">未选择项目号</option>
            {allProjects.map(name => <option key={name} value={name}>{name}</option>)}
          </select>
          <div className="mt-2 flex gap-2">
            <input
              type="text"
              className="field min-w-0 flex-1 py-2"
              value={newProject}
              onChange={e => setNewProject(e.target.value)}
              placeholder="新增自定义项目号…"
              aria-label="新增自定义项目号"
              onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); addProject() } }}
            />
            <button type="button" className="btn-secondary shrink-0 px-3 text-sm" onClick={addProject} disabled={!newProject.trim()}>
              <Plus size={16} /> 新增
            </button>
          </div>
        </div>

        <div>
          <label htmlFor="channel" className="mb-1.5 block text-sm font-semibold text-slate-700">通道号</label>
          <input
            id="channel"
            type="text"
            className="field"
            value={form.channel}
            onChange={e => setField('channel', e.target.value)}
            placeholder="兼容 1-4、1-16、28、61、9、多通道 等写法"
            autoComplete="off"
            autoCapitalize="off"
            spellCheck={false}
          />
        </div>

        <div>
          <p className="mb-2 text-sm font-semibold text-slate-700">故障码 <span className="ml-1 text-xs font-normal text-slate-400">可多选，可新增</span></p>
          <div className="flex flex-wrap gap-2">
            {allFaults.map(value => tagChip(value, form.fault_codes.includes(value), () => toggleIn('fault_codes', value)))}
          </div>
          <div className="mt-2 flex gap-2">
            <input
              type="text"
              className="field min-w-0 flex-1 py-2"
              value={newFault}
              onChange={e => setNewFault(e.target.value)}
              placeholder="新增故障码，如 0A…"
              aria-label="新增故障码"
              autoCapitalize="characters"
              onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); addFault() } }}
            />
            <button type="button" className="btn-secondary shrink-0 px-3 text-sm" onClick={addFault} disabled={!newFault.trim()}>
              <Plus size={16} /> 添加
            </button>
          </div>
        </div>

        <div>
          <p className="mb-2 text-sm font-semibold text-slate-700">问题现象标签 <span className="ml-1 text-xs font-normal text-slate-400">可多选，可新增</span></p>
          <div className="flex flex-wrap gap-2">
            {allTags.map(value => tagChip(value, form.tags.includes(value), () => toggleIn('tags', value)))}
          </div>
          <div className="mt-2 flex gap-2">
            <input
              type="text"
              className="field min-w-0 flex-1 py-2"
              value={newTag}
              onChange={e => setNewTag(e.target.value)}
              placeholder="新增现象标签，如 异响…"
              aria-label="新增问题现象标签"
              onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); addTag() } }}
            />
            <button type="button" className="btn-secondary shrink-0 px-3 text-sm" onClick={addTag} disabled={!newTag.trim()}>
              <Plus size={16} /> 添加
            </button>
          </div>
        </div>

        <div>
          <label htmlFor="description" className="mb-1.5 block text-sm font-semibold text-slate-700">原因与排查备注</label>
          <textarea
            id="description"
            rows={5}
            className="field resize-y leading-relaxed"
            value={form.description}
            onChange={e => setField('description', e.target.value)}
            placeholder="写下现场现象、排查过程、更换配件或后续安排…"
          />
        </div>

        <fieldset>
          <legend className="mb-2 text-sm font-semibold text-slate-700">处理状态</legend>
          <div className="grid grid-cols-2 gap-2">
            {STATUS_ORDER.map(s => {
              const st = STATUS[s]
              const selected = form.status === s
              return (
                <button
                  key={s}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => setField('status', s)}
                  className={`flex min-h-12 items-center gap-2 rounded-xl border px-3 py-2.5 text-left text-sm font-semibold transition active:scale-[0.99] ${
                    selected
                      ? s === 'do_not_touch'
                        ? 'border-red-600 bg-red-600 text-white shadow-sm'
                        : `border-brand-600 ${st.soft} ring-2 ring-brand-600/20`
                      : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300'
                  }`}
                >
                  <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${selected && s === 'do_not_touch' ? 'bg-white' : st.dot}`} />
                  {st.label}
                </button>
              )
            })}
            <div className="hidden items-center rounded-xl border border-dashed border-slate-200 px-3 text-xs leading-snug text-slate-400 sm:flex">
              勿动会置顶并标红，“已完成”会自动沉底。
            </div>
          </div>
        </fieldset>
      </form>
    </Modal>
  )
}
