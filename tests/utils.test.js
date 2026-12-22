import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {
  activeOptions, buildBackup, buildCSV, buildXLSX, createSampleLogs, generateReport,
  isValidDateString, parseImportText, shiftDate, sortHomeActive, todayStr, validateBackup,
} from '../src/utils.js'

const base = over => ({
  id: '00000000-0000-4000-8000-000000000001',
  log_date: '2026-12-21', equipment_code: '2-16-3', project_code: 'A01', channel: '1-4',
  fault_codes: ['06'], tags: ['跳闸'], description: '备注', status: 'pending',
  is_sample: false, created_at: '2026-12-21T01:00:00.000Z', updated_at: '2026-12-21T01:00:00.000Z',
  deleted_at: null, ...over,
})

test('日期工具使用本地时区，能处理跨月跨年', () => {
  assert.equal(shiftDate('2026-03-01', -1), '2026-02-28')
  assert.equal(shiftDate('2026-01-01', -1), '2025-12-31')
  assert.equal(shiftDate('2025-12-31', 1), '2026-01-01')
  assert.equal(isValidDateString('2026-02-30'), false)
  assert.equal(isValidDateString('2026-12-21'), true)
  assert.match(todayStr(), /^\d{4}-\d{2}-\d{2}$/)
})

test('备忘录解析：行首设备号拆分，不匹配的行拼到上一条，开头未匹配行单独提示', () => {
  const text = [
    '12月21日记录',
    '2-16-3 跳闸，风机报警',
    '驱动箱报06',
    '  等配件到货',
    '',
    '3-15-1 勿动',
    '现场已挂警示牌',
  ].join('\n')
  const { items, leading } = parseImportText(text)
  assert.equal(items.length, 2)
  assert.deepEqual(leading, ['12月21日记录'])
  assert.equal(items[0].equipment_code, '2-16-3')
  assert.match(items[0].description, /跳闸，风机报警\n驱动箱报06\n等配件到货/)
  assert.equal(items[1].equipment_code, '3-15-1')
  assert.match(items[1].description, /勿动\n现场已挂警示牌/)
  assert.ok(items.every(i => i.key))
})

test('备忘录解析：完整日期格式不会被误认为设备号', () => {
  const { items, leading } = parseImportText('2026-12-21 标题\n2-36-4 已更换\n正常')
  assert.equal(items.length, 1)
  assert.equal(items[0].equipment_code, '2-36-4')
  assert.match(items[0].description, /已更换/)
  assert.equal(leading.length, 1)
})

test('首页排序：勿动置顶，其余按创建时间倒序', () => {
  const rows = sortHomeActive([
    base({ id: 'a', status: 'pending', created_at: '2026-12-21T03:00:00Z' }),
    base({ id: 'b', status: 'do_not_touch', created_at: '2026-12-21T01:00:00Z' }),
    base({ id: 'c', status: 'observing', created_at: '2026-12-21T02:00:00Z' }),
  ])
  assert.deepEqual(rows.map(r => r.id), ['b', 'a', 'c'])
})

test('日报按日期范围生成，包含设备分类、数量统计、纯文本和完整字段，排除软删除', () => {
  const logs = [
    base({ equipment_category: '化成', description: '第一行\n第二行', status: 'do_not_touch', tags: ['断电', '自动门坏'] }),
    base({ id: '00000000-0000-4000-8000-000000000002', log_date: '2026-12-20', status: 'done', equipment_code: '2-36-4', equipment_category: 'OCV' }),
    base({ id: '00000000-0000-4000-8000-000000000003', log_date: '2026-12-19', status: 'pending' }),
    base({ id: '00000000-0000-4000-8000-000000000004', deleted_at: '2026-12-21T02:00:00Z' }),
    base({ id: '00000000-0000-4000-8000-000000000005', log_date: '2026-12-21', status: 'investigating', equipment_code: '1-01-1', equipment_category: 'DCR' }),
    base({ id: '00000000-0000-4000-8000-000000000006', log_date: '2026-12-21', status: 'root_cause_unknown', equipment_code: '1-02-1', equipment_category: '物流线' }),
  ]
  const report = generateReport(logs, '2026-12-20', '2026-12-21')
  assert.match(report, /^【设备维护工作日报】/)
  assert.match(report, /共 4 条/)
  assert.match(report, /排查中 1/)
  assert.match(report, /未找到原因 1/)
  assert.match(report, /勿动 1/)
  assert.match(report, /已更换\/已完成 1/)
  assert.match(report, /\[2026-12-21\] 2-16-3 ｜ 勿动/)
  assert.match(report, /分类：化成 ｜ 项目：A01 ｜ 通道：1-4 ｜ 故障码：06/)
  assert.match(report, /现象：断电、自动门坏/)
  assert.match(report, /第一行\n   第二行/)
  assert.ok(!report.includes('2026-12-19'))
  assert.ok(!report.includes('000000000004'))
})

test('CSV 带 BOM、包含设备分类、正确转义引号，并防止 Excel 公式注入', () => {
  const csv = buildCSV([base({ equipment_category: '分容/充放电机', description: '=HYPERLINK("http://x")', tags: ['a,b', 'c"d'] })])
  assert.ok(csv.startsWith('\uFEFF'))
  const header = csv.slice(1).split('\r\n')[0]
  assert.match(header, /^"日期","设备编号","设备分类"/)
  assert.ok(csv.includes('"分容/充放电机"'))
  assert.ok(csv.includes(`"'=HYPERLINK(""http://x"")"`))
  assert.ok(csv.includes('"a,b、c""d"'))
  assert.ok(csv.includes('"待排查"'))
})

test('activeOptions 合并默认项、自定义项和删除标记（含设备分类预设）', () => {
  const opts = [
    { kind: 'tags', name: '异响', deleted_at: null },
    { kind: 'tags', name: '跳闸', deleted_at: '2026-12-21T00:00:00Z' },
    { kind: 'equipment_category', name: '静置架', deleted_at: null },
    { kind: 'fault_codes', name: '0A', deleted_at: null },
  ]
  const tags = activeOptions(opts, 'tags')
  assert.ok(tags.includes('异响'))
  assert.ok(tags.includes('逆变器坏'))
  assert.ok(!tags.includes('跳闸'))
  const cats = activeOptions(opts, 'equipment_category')
  for (const c of ['化成', '分容/充放电机', '预充电', 'DCR', 'OCV', '夹具机', '物流线', '静置架']) {
    assert.ok(cats.includes(c), `缺少设备分类：${c}`)
  }
  assert.deepEqual(activeOptions([], 'fault_codes'), ['05', '06', '0B'])
})

test('JSON 备份校验：拒绝无效数据，接受完整备份（兼容旧备份无设备分类）并去掉未知字段', () => {
  assert.throws(() => validateBackup(null), /不是有效/)
  assert.throws(() => validateBackup({ logs: [], options: [{}] }), /类别无效/)
  assert.throws(() => validateBackup({ logs: [base({ status: 'bad' })], options: [] }), /状态无效/)
  assert.throws(() => validateBackup({ logs: [base({ log_date: '2026-02-30' })], options: [] }), /日期无效/)
  assert.throws(() => validateBackup({ logs: [base({ equipment_code: '  ' })], options: [] }), /缺少设备编号/)
  assert.throws(() => validateBackup({ logs: [base(), base()], options: [] }), /重复的记录 id/)
  const backup = JSON.parse(JSON.stringify(buildBackup(
    [
      base({ created_at: '2026-12-21T01:00:00.000Z', equipment_category: '化成', status: 'investigating' }),
      base({ id: '00000000-0000-4000-8000-000000000002', created_at: '2026-12-21T01:00:00.000Z', status: 'root_cause_unknown' }),
    ],
    [{ kind: 'equipment_category', name: '静置架', created_at: '2026-12-21T01:00:00.000Z', deleted_at: null }],
  )))
  const validated = validateBackup(backup)
  assert.equal(validated.logs.length, 2)
  assert.equal(validated.logs[0].user_id, undefined)
  assert.equal(validated.logs[0].equipment_category, '化成')
  assert.equal(validated.logs[1].equipment_category, '')
  assert.equal(validated.options[0].name, '静置架')
  assert.deepEqual(validateBackup({ logs: [], options: [] }), { logs: [], options: [] })
})

test('7 条示例数据覆盖指定设备、设备分类、通道、故障码和全部 5 种示例状态', () => {
  const samples = createSampleLogs()
  assert.equal(samples.length, 7)
  assert.ok(samples.every(s => s.is_sample && s.id && !s.deleted_at && s.equipment_category))
  assert.equal(samples.filter(s => s.equipment_code === '2-16-3').length, 2)
  const multi = samples.find(s => s.equipment_code === '3-24-3')
  assert.equal(multi.channel, '1-16')
  assert.deepEqual(multi.fault_codes, ['06', '0B'])
  const four = samples.find(s => s.equipment_code === '4-29-4')
  assert.equal(four.channel, '1-4')
  assert.deepEqual(four.fault_codes, ['05'])
  assert.equal(samples.find(s => s.equipment_code === '3-15-1').status, 'do_not_touch')
  assert.equal(samples.find(s => s.equipment_code === '2-6-3').status, 'quoted')
  assert.equal(samples.find(s => s.equipment_code === '2-36-4').status, 'done')
  assert.deepEqual(new Set(samples.map(s => s.status)), new Set(['pending', 'observing', 'quoted', 'do_not_touch', 'done']))
})

test('建表脚本：两张表开启 RLS，包含设备分类、新状态及无破坏升级语句', () => {
  const sql = fs.readFileSync(new URL('../setup.sql', import.meta.url), 'utf8')
  assert.match(sql, /alter table public\.%I enable row level security/)
  assert.match(sql, /for all to authenticated using \(\(select auth\.uid\(\)\)=user_id\) with check \(\(select auth\.uid\(\)\)=user_id\)/)
  assert.match(sql, /revoke all on public\.%I from public,anon,authenticated/)
  assert.match(sql, /grant select,insert,update on public\.%I to authenticated/)
  assert.match(sql, /alter publication supabase_realtime add table public\.%I/)
  assert.match(sql, /equipment_category/)
  assert.match(sql, /investigating/)
  assert.match(sql, /root_cause_unknown/)
  assert.ok(!/service_role/i.test(sql.replace(/--[^\n]*/g, '')))
})

test('Excel 导出是有效的 .xlsx，含设备分类列，公式样文本按普通字符串写入', async () => {
  const data = await buildXLSX([base({ equipment_category: '化成', description: '=1+1' })])
  const bytes = new Uint8Array(data)
  assert.equal(bytes[0], 0x50)
  assert.equal(bytes[1], 0x4b) // ZIP 容器
  const XLSX = await import('xlsx')
  const wb = XLSX.read(bytes, { type: 'array' })
  const sheet = wb.Sheets[wb.SheetNames[0]]
  assert.equal(sheet.C2.v, '化成')
  const cell = sheet.H2
  assert.equal(cell.v, '=1+1')
  assert.equal(cell.t, 's')
  assert.equal(cell.f, undefined)
  assert.equal(sheet.A2.v, '2026-12-21')
  assert.equal(sheet.I2.v, '待排查')
})
