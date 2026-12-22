import { OPTION_KINDS, STATUS, STATUS_ORDER } from './constants.js'

export function newId() {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID()
  // 局域网 HTTP 下没有 randomUUID，用时间戳 + 随机数兜底
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => {
    const r = Math.random() * 16 | 0
    const v = c === 'x' ? r : (r & 0x3 | 0x8)
    return v.toString(16)
  })
}

const pad = n => String(n).padStart(2, '0')

/** 使用本地时区的 YYYY-MM-DD，绝不用 UTC 截断日期。 */
export function toDateString(date = new Date()) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

export const todayStr = () => toDateString(new Date())

export function parseDateString(str) {
  const [y, m, d] = String(str).split('-').map(Number)
  return new Date(y, m - 1, d, 12, 0, 0)
}

export function isValidDateString(str) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(str))) return false
  const [y, m, d] = str.split('-').map(Number)
  const dt = new Date(y, m - 1, d, 12)
  return dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d
}

export function shiftDate(str, days) {
  const d = parseDateString(str)
  d.setDate(d.getDate() + days)
  return toDateString(d)
}

const WEEKDAYS = ['周日', '周一', '周二', '周三', '周四', '周五', '周六']

export function formatDateCN(str, withWeekday = true) {
  if (!isValidDateString(str)) return str || '—'
  const d = parseDateString(str)
  const base = `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日`
  return withWeekday ? `${base} ${WEEKDAYS[d.getDay()]}` : base
}

export function formatShortDate(str) {
  if (!isValidDateString(str)) return str || '—'
  const d = parseDateString(str)
  return `${d.getMonth() + 1}月${d.getDate()}日`
}

export function formatDateTime(iso) {
  if (!iso) return '—'
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return '—'
  return `${d.getMonth() + 1}/${d.getDate()} ${pad(d.getHours())}:${pad(d.getMinutes())}`
}

export function formatClock(date) {
  if (!date) return '—'
  const d = date instanceof Date ? date : new Date(date)
  if (Number.isNaN(d.getTime())) return '—'
  return `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`
}

/** 兼容旧选项：默认标签/故障码 + 云端自定义项 + 软删除标记。 */
export function activeOptions(allOptions, kind) {
  const defaults = OPTION_KINDS[kind]?.defaults || []
  const rows = (allOptions || []).filter(o => o.kind === kind)
  const deleted = new Set(rows.filter(o => o.deleted_at).map(o => o.name))
  const customs = rows
    .filter(o => !o.deleted_at && !defaults.includes(o.name))
    .map(o => o.name)
    .sort((a, b) => a.localeCompare(b, 'zh-CN', { numeric: true }))
  return [...defaults.filter(name => !deleted.has(name)), ...new Set(customs)]
}

export function equipmentSuggestions(logs) {
  const list = [...(logs || [])]
    .filter(l => !l.deleted_at && l.equipment_code)
    .sort((a, b) => String(b.log_date).localeCompare(String(a.log_date)) || String(b.created_at).localeCompare(String(a.created_at)))
  return [...new Set(list.map(l => l.equipment_code))]
}

/** 首页排序：勿动置顶，其余按创建时间倒序（同一天内）。 */
export function sortHomeActive(logs) {
  const weight = s => (s === 'do_not_touch' ? 0 : 1)
  return [...logs].sort((a, b) =>
    weight(a.status) - weight(b.status) ||
    String(b.created_at).localeCompare(String(a.created_at)))
}

export function sortByDate(logs) {
  return [...logs].sort((a, b) =>
    String(b.log_date).localeCompare(String(a.log_date)) ||
    String(b.created_at).localeCompare(String(a.created_at)))
}

export function sortForHistory(logs) {
  return [...logs].sort((a, b) =>
    String(b.log_date).localeCompare(String(a.log_date)) ||
    String(b.created_at).localeCompare(String(a.created_at)))
}

function csvCell(value) {
  let s = value == null ? '' : String(value)
  // 防止 Excel 把以 = + - @ 开头的内容当公式执行
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`
  return `"${s.replace(/"/g, '""')}"`
}

export function buildCSV(logs) {
  const header = ['日期', '设备编号', '设备分类', '项目号', '通道号', '故障码', '问题现象标签', '原因与排查备注', '处理状态', '创建时间', '更新时间']
  const rows = sortByDate(logs).map(l => [
    l.log_date, l.equipment_code, l.equipment_category || '', l.project_code, l.channel,
    (l.fault_codes || []).join('、'), (l.tags || []).join('、'),
    l.description, STATUS[l.status]?.label || l.status, l.created_at, l.updated_at,
  ])
  return '\uFEFF' + [header, ...rows].map(row => row.map(csvCell).join(',')).join('\r\n') + '\r\n'
}

function exportTableRows(logs) {
  const header = ['日期', '设备编号', '设备分类', '项目号', '通道号', '故障码', '问题现象标签', '原因与排查备注', '处理状态', '创建时间', '更新时间']
  const rows = sortByDate(logs).map(l => [
    l.log_date, l.equipment_code, l.equipment_category || '', l.project_code, l.channel,
    (l.fault_codes || []).join('、'), (l.tags || []).join('、'),
    l.description, STATUS[l.status]?.label || l.status, l.created_at, l.updated_at,
  ])
  return [header, ...rows]
}

/** 真正的 .xlsx 文件；按需加载 SheetJS，不拖慢首屏。 */
export async function buildXLSX(logs) {
  const XLSX = await import('xlsx')
  const ws = XLSX.utils.aoa_to_sheet(exportTableRows(logs))
  ws['!cols'] = [{ wch: 12 }, { wch: 13 }, { wch: 15 }, { wch: 10 }, { wch: 10 }, { wch: 12 }, { wch: 28 }, { wch: 52 }, { wch: 16 }, { wch: 25 }, { wch: 25 }]
  ws['!autofilter'] = { ref: ws['!ref'] }
  const wb = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(wb, ws, '设备维护日志')
  return XLSX.write(wb, { bookType: 'xlsx', type: 'array' })
}

function indentLines(text, prefix) {
  return String(text || '').split('\n').join(`\n${prefix}`)
}

export function generateReport(logs, start, end) {
  const inRange = sortByDate(logs.filter(l => !l.deleted_at && l.log_date >= start && l.log_date <= end))
  const counts = Object.fromEntries(STATUS_ORDER.map(s => [s, 0]))
  inRange.forEach(l => { if (counts[l.status] != null) counts[l.status] += 1 })
  const title = start === end ? formatDateCN(start) : `${start} 至 ${end}`
  const lines = []
  lines.push('【设备维护工作日报】')
  lines.push(`日期：${title}`)
  lines.push(`共 ${inRange.length} 条 ｜ ` + STATUS_ORDER.map(s => `${STATUS[s].label} ${counts[s]}`).join(' · '))
  if (!inRange.length) {
    lines.push('')
    lines.push('当日暂无记录。')
  }
  inRange.forEach((l, i) => {
    lines.push('')
    lines.push(`${i + 1}. [${l.log_date}] ${l.equipment_code} ｜ ${STATUS[l.status]?.label || l.status}`)
    const meta = []
    if (l.equipment_category) meta.push(`分类：${l.equipment_category}`)
    if (l.project_code) meta.push(`项目：${l.project_code}`)
    if (l.channel) meta.push(`通道：${l.channel}`)
    if (l.fault_codes?.length) meta.push(`故障码：${l.fault_codes.join('、')}`)
    if (meta.length) lines.push(`   ${meta.join(' ｜ ')}`)
    if (l.tags?.length) lines.push(`   现象：${l.tags.join('、')}`)
    if (l.description?.trim()) {
      lines.push('   备注：')
      lines.push(`   ${indentLines(l.description.trim(), '   ')}`)
    }
  })
  return lines.join('\n')
}

/**
 * 苹果备忘录粘贴解析：
 *  - 行首为 1~3 位数字用连字符连接（如 2-16-3）视为一台新设备
 *  - 其余行拼到上一条备注末尾
 *  - 第一条设备之前不匹配的行单独返回，UI 会提示
 */
const EQUIPMENT_LINE = /^\s*(\d{1,3}(?:-\d{1,3})+)(?:\s+(.*)|$)/

export function parseImportText(text) {
  const lines = String(text || '').replace(/\r\n?/g, '\n').split('\n')
  const items = []
  const leading = []
  for (const raw of lines) {
    const line = raw.replace(/\s+$/, '')
    if (!line.trim()) {
      if (items.length) items[items.length - 1].description += '\n'
      continue
    }
    const m = line.match(EQUIPMENT_LINE)
    if (m) {
      items.push({ key: newId(), equipment_code: m[1], description: (m[2] || '').trim() })
    } else if (items.length) {
      const last = items[items.length - 1]
      last.description += (last.description ? '\n' : '') + line.trim()
    } else {
      leading.push(line)
    }
  }
  return { items, leading }
}

export function validateBackup(input) {
  if (!input || typeof input !== 'object') throw new Error('不是有效的 JSON 备份文件')
  if (!Array.isArray(input.logs) || !Array.isArray(input.options)) {
    throw new Error('备份缺少 logs 或 options 数组')
  }
  const seenLogIds = new Set()
  const logs = input.logs.map((raw, i) => {
    const row = `第 ${i + 1} 条记录`
    if (!raw || typeof raw !== 'object') throw new Error(`${row}格式错误`)
    const equipment = String(raw.equipment_code || '').trim()
    if (!equipment) throw new Error(`${row}缺少设备编号`)
    if (!STATUS_ORDER.includes(raw.status)) throw new Error(`${row}的处理状态无效`)
    if (!isValidDateString(raw.log_date)) throw new Error(`${row}的日期无效`)
    if (!raw.id || typeof raw.id !== 'string') throw new Error(`${row}缺少 id`)
    if (!/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(raw.id)) throw new Error(`${row}的 id 格式错误`)
    if (seenLogIds.has(raw.id)) throw new Error(`备份中有重复的记录 id：${raw.id}`)
    seenLogIds.add(raw.id)
    const asStringArray = value => Array.isArray(value)
      ? value.map(v => String(v).trim()).filter(Boolean)
      : []
    const validIso = v => (v && !Number.isNaN(new Date(v).getTime()) ? new Date(v).toISOString() : null)
    return {
      id: raw.id,
      log_date: raw.log_date,
      equipment_code: equipment,
      equipment_category: String(raw.equipment_category || '').trim(),
      project_code: String(raw.project_code || ''),
      channel: String(raw.channel || ''),
      fault_codes: asStringArray(raw.fault_codes),
      tags: asStringArray(raw.tags),
      description: String(raw.description || ''),
      status: raw.status,
      is_sample: Boolean(raw.is_sample),
      created_at: validIso(raw.created_at),
      deleted_at: validIso(raw.deleted_at),
    }
  })
  const seenOptions = new Set()
  const options = []
  input.options.forEach((raw, i) => {
    if (!raw || typeof raw !== 'object') throw new Error(`第 ${i + 1} 个选项格式错误`)
    if (typeof raw.kind !== 'string' || !Object.hasOwn(OPTION_KINDS, raw.kind)) throw new Error(`第 ${i + 1} 个选项类别无效`)
    const name = String(raw.name || '').trim()
    if (!name) throw new Error(`第 ${i + 1} 个选项名称为空`)
    const k = `${raw.kind}\u001f${name}`
    if (seenOptions.has(k)) return
    seenOptions.add(k)
    const validIso = v => (v && !Number.isNaN(new Date(v).getTime()) ? new Date(v).toISOString() : null)
    options.push({
      kind: raw.kind, name,
      created_at: validIso(raw.created_at),
      deleted_at: validIso(raw.deleted_at),
    })
  })
  return { logs, options }
}

export function buildBackup(logs, options) {
  return {
    app: '设备维护与工作日志',
    version: 1,
    exportedAt: new Date().toISOString(),
    logs,
    options,
  }
}

export function createSampleLogs() {
  const today = todayStr()
  const yesterday = shiftDate(today, -1)
  const twoDaysAgo = shiftDate(today, -2)
  const base = (over) => ({
    id: newId(),
    equipment_category: '', project_code: '', channel: '', fault_codes: [], tags: [], description: '',
    status: 'pending', is_sample: true, created_at: new Date().toISOString(), deleted_at: null,
    ...over,
  })
  return [
    base({
      log_date: today, equipment_code: '2-16-3', equipment_category: '分容/充放电机', project_code: 'A01', channel: '1-4',
      fault_codes: ['06'], tags: ['跳闸', '风机报警'], status: 'quoted',
      description: '现场跳闸，排查为驱动箱风机报警，已报价更换风机，配件未到、暂未更换。',
    }),
    base({
      log_date: twoDaysAgo, equipment_code: '2-16-3', equipment_category: '分容/充放电机', project_code: 'A01', channel: '1-4',
      fault_codes: ['06'], tags: ['风机报警'], status: 'observing',
      description: '驱动箱报风机报警，清理滤网后暂时运行，继续观察是否复发。',
    }),
    base({
      log_date: today, equipment_code: '3-15-1', equipment_category: '化成', project_code: 'A01', channel: '1-4',
      tags: ['断电', '自动门坏'], status: 'do_not_touch',
      description: '设备已断电，现场挂“勿动”标识，等待负责人到场确认。',
    }),
    base({
      log_date: today, equipment_code: '3-24-3', equipment_category: '预充电', project_code: 'B02', channel: '1-16',
      fault_codes: ['06', '0B'], tags: ['无输出', '查不到日志'], status: 'pending',
      description: '多通道无输出，故障码 06、0B；现场未采集到电压，查不到运行日志，待进一步排查。',
    }),
    base({
      log_date: yesterday, equipment_code: '4-29-4', equipment_category: 'DCR', project_code: 'B02', channel: '1-4',
      fault_codes: ['05'], tags: ['跳空开'], status: 'observing',
      description: '通道 1-4 报 05，检查为跳空开，复位后电压正常，继续观察。',
    }),
    base({
      log_date: yesterday, equipment_code: '2-6-3', equipment_category: '夹具机', project_code: 'A01', channel: '1-4',
      fault_codes: ['05'], tags: ['输入电流线烧'], status: 'quoted',
      description: '输入电流线烧损，已报价，暂未更换，等待配件。',
    }),
    base({
      log_date: yesterday, equipment_code: '2-36-4', equipment_category: 'OCV', project_code: 'A01', channel: '28',
      tags: ['逆变器坏', '无输出'], status: 'done',
      description: '已更换逆变器，重新上电后输出正常，现场确认完成。',
    }),
  ]
}

export function downloadFile(filename, content, mime) {
  const blob = new Blob([content], { type: mime })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1500)
}

export async function copyText(text) {
  if (navigator.clipboard?.writeText && window.isSecureContext) {
    try {
      await navigator.clipboard.writeText(text)
      return
    } catch {
      // iOS 某些情况下不允许异步剪贴板，使用下面的兼容方案
    }
  }
  const ta = document.createElement('textarea')
  ta.value = text
  ta.setAttribute('readonly', '')
  ta.style.position = 'fixed'
  ta.style.opacity = '0'
  ta.style.top = '0'
  document.body.appendChild(ta)
  ta.focus()
  ta.select()
  ta.setSelectionRange(0, text.length)
  const ok = document.execCommand('copy')
  ta.remove()
  if (!ok) throw new Error('复制失败，请长按文本框手动复制')
}

export function friendlyError(err) {
  const raw = err?.message || String(err || '未知错误')
  if (/Failed to fetch|NetworkError|Load failed|fetch failed|network request failed/i.test(raw)) {
    return '网络连接失败，记录已保存在本机，稍后会自动重试'
  }
  if (/AUTH_REQUIRED|JWT|invalid.*token|not authenticated|Auth session missing|refresh token/i.test(raw)) {
    return '登录已失效，请退出后重新登录'
  }
  if (/relation .* does not exist|schema cache|Could not find the table/i.test(raw)) {
    return '云端还没有数据表，请先在 Supabase 的 SQL Editor 运行 setup.sql'
  }
  if (/row-level security|permission denied/i.test(raw)) {
    return '云端拒绝访问，请检查 RLS 策略以及登录账号'
  }
  if (/Invalid login credentials/i.test(raw)) return '邮箱或密码不正确'
  if (/Email not confirmed/i.test(raw)) return '邮箱尚未验证，请在 Supabase 后台手动确认该账号'
  if (/rate limit|too many/i.test(raw)) return '尝试次数过多，请稍后再试'
  return raw
}
