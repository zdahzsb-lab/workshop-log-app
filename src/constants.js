export const STATUS = {
  pending: {
    label: '待排查', short: '待排查',
    badge: 'bg-amber-50 text-amber-800 border-amber-200',
    dot: 'bg-amber-500',
    soft: 'bg-amber-50 text-amber-800',
  },
  observing: {
    label: '观察中', short: '观察中',
    badge: 'bg-sky-50 text-sky-800 border-sky-200',
    dot: 'bg-sky-500',
    soft: 'bg-sky-50 text-sky-800',
  },
  quoted: {
    label: '未更换/报价', short: '未更换',
    badge: 'bg-violet-50 text-violet-800 border-violet-200',
    dot: 'bg-violet-500',
    soft: 'bg-violet-50 text-violet-800',
  },
  do_not_touch: {
    label: '勿动', short: '勿动',
    badge: 'bg-red-600 text-white border-red-600',
    dot: 'bg-red-600',
    soft: 'bg-red-50 text-red-700',
  },
  done: {
    label: '已更换/已完成', short: '已完成',
    badge: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    dot: 'bg-emerald-500',
    soft: 'bg-emerald-50 text-emerald-800',
  },
}

export const STATUS_ORDER = ['pending', 'observing', 'quoted', 'do_not_touch', 'done']

export const DEFAULT_TAGS = [
  '逆变器坏', '输入电流线烧', '跳空开', '跳闸', '驱动板坏', '风机报警',
  '无输出', '查不到日志', '发不起流程', '未采集到电压', '断电', '自动门坏',
]

export const DEFAULT_FAULT_CODES = ['05', '06', '0B']
export const DEFAULT_PROJECT_CODES = []

export const OPTION_KINDS = {
  tags: { label: '问题现象标签', defaults: DEFAULT_TAGS, placeholder: '输入新的现象标签，例如：异响' },
  fault_codes: { label: '故障码', defaults: DEFAULT_FAULT_CODES, placeholder: '输入故障码，例如：0A' },
  project_code: { label: '项目号', defaults: DEFAULT_PROJECT_CODES, placeholder: '输入项目号，例如：A01' },
}
