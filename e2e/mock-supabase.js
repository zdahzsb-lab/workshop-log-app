/**
 * 浏览器端到端测试专用的内存 Supabase 模拟器。
 * 不参与生产构建，也不会连接真实 Supabase。
 */
export const TEST_USER = {
  id: '11111111-1111-4111-8111-111111111111',
  email: 'worker@example.com',
  password: 'Passw0rd!',
}

function b64url(value) {
  return Buffer.from(JSON.stringify(value)).toString('base64url')
}

function makeSession() {
  const now = Math.floor(Date.now() / 1000)
  const user = {
    id: TEST_USER.id,
    aud: 'authenticated',
    role: 'authenticated',
    email: TEST_USER.email,
    email_confirmed_at: '2026-01-01T00:00:00.000Z',
    confirmed_at: '2026-01-01T00:00:00.000Z',
    phone: '',
    app_metadata: { provider: 'email', providers: ['email'] },
    user_metadata: {},
    identities: [],
    created_at: '2026-01-01T00:00:00.000Z',
    updated_at: '2026-01-01T00:00:00.000Z',
    is_anonymous: false,
  }
  return {
    access_token: `${b64url({ alg: 'HS256', typ: 'JWT' })}.${b64url({
      sub: user.id, email: user.email, role: 'authenticated', aud: 'authenticated', iat: now, exp: now + 3600,
    })}.mock-signature`,
    token_type: 'bearer',
    expires_in: 3600,
    expires_at: now + 3600,
    refresh_token: 'mock-refresh-token',
    user,
  }
}

function createServerState() {
  return {
    tables: { work_logs: new Map(), work_options: new Map() },
    clock: Date.parse('2026-01-01T00:00:00.000Z'),
    upserts: 0,
    stamp() {
      this.clock += 1000
      return new Date(this.clock).toISOString()
    },
    key(table, row) {
      return table === 'work_logs'
        ? `${row.user_id}|${row.id}`
        : `${row.user_id}|${row.kind}|${row.name}`
    },
  }
}

const cors = origin => ({
  'access-control-allow-origin': origin || '*',
  'access-control-allow-methods': 'GET,POST,PUT,PATCH,DELETE,OPTIONS,HEAD',
  'access-control-allow-headers': 'authorization,apikey,content-type,prefer,accept,x-client-info,range,content-profile,accept-profile,x-supabase-api-version',
  'access-control-expose-headers': 'content-range,content-profile',
  'access-control-max-age': '600',
})

/**
 * 给 Playwright 的 context 安装路由；返回共享的内存数据库状态。
 */
export async function installMockSupabase(context, { latencyMs = 15 } = {}) {
  const state = createServerState()
  const session = makeSession()
  const origin = 'http://127.0.0.1:5180'

  await context.route('https://mock.supabase.co/**', async route => {
    const request = route.request()
    const url = new URL(request.url())
    const headers = { ...cors(origin), 'content-type': 'application/json' }
    const json = (status, body, extra = {}) => route.fulfill({ status, headers: { ...headers, ...extra }, body: JSON.stringify(body) })
    const noContent = () => route.fulfill({ status: 204, headers: { ...cors(origin), 'access-control-allow-headers': cors(origin)['access-control-allow-headers'] } })

    if (request.method() === 'OPTIONS') return noContent()
    if (latencyMs) await new Promise(r => setTimeout(r, latencyMs))

    const path = url.pathname
    if (path.startsWith('/auth/v1/')) {
      if (path === '/auth/v1/token') {
        const grant = url.searchParams.get('grant_type')
        let body = {}
        try { body = request.postDataJSON() || {} } catch { /* ignore */ }
        if (grant === 'password') {
          if (body.email === TEST_USER.email && body.password === TEST_USER.password) return json(200, session)
          return json(400, { code: 400, error_code: 'invalid_credentials', msg: 'Invalid login credentials' })
        }
        if (grant === 'refresh_token') return json(200, makeSession())
        return json(400, { msg: 'unsupported grant type' })
      }
      if (path === '/auth/v1/logout') return noContent()
      if (path === '/auth/v1/user') return json(200, session.user)
      return json(404, { msg: 'not found' })
    }

    if (path.startsWith('/rest/v1/')) {
      const table = path.slice('/rest/v1/'.length)
      if (!state.tables[table]) return json(404, { code: '42P01', message: `relation "public.${table}" does not exist` })
      const accept = request.headers()['accept'] || ''
      const single = accept.includes('application/vnd.pgrst.object+json')
      if (request.method() === 'POST') {
        let payload
        try { payload = request.postDataJSON() } catch { return json(400, { message: 'invalid json' }) }
        const rows = Array.isArray(payload) ? payload : [payload]
        const out = []
        for (const row of rows) {
          if (row.user_id !== TEST_USER.id) {
            return json(403, { code: '42501', message: `new row violates row-level security policy for table "${table}"`, details: null, hint: null })
          }
          const existing = state.tables[table].get(state.key(table, row))
          if (existing && existing.user_id !== TEST_USER.id) {
            return json(403, { code: '42501', message: 'row-level security policy violation', details: null, hint: null })
          }
          const saved = { ...row, updated_at: state.stamp() }
          state.tables[table].set(state.key(table, saved), saved)
          out.push({ ...saved })
        }
        state.upserts += 1
        const body = single ? out[0] : out
        if (single && !body) return json(406, { code: 'PGRST116', message: 'JSON object requested, multiple (or no) rows returned' })
        return json(201, body, { 'content-range': `0-${out.length - 1}/${out.length}` })
      }
      if (request.method() === 'GET' || request.method() === 'HEAD') {
        const userId = url.searchParams.get('user_id')
        if (userId && userId !== `eq.${TEST_USER.id}`) {
          return json(403, { code: '42501', message: 'row-level security policy violation', details: null, hint: null })
        }
        let rows = [...state.tables[table].values()].filter(row => row.user_id === TEST_USER.id).map(row => ({ ...row }))
        const orders = (url.searchParams.get('order') || '').split(',').filter(Boolean).map(part => {
          const [col, dir] = part.split('.')
          return [col, dir !== 'desc']
        })
        rows.sort((a, b) => {
          for (const [col, asc] of orders) {
            const cmp = String(a[col] ?? '').localeCompare(String(b[col] ?? ''))
            if (cmp) return asc ? cmp : -cmp
          }
          return 0
        })
        const offset = Number(url.searchParams.get('offset') || 0)
        const limit = Number(url.searchParams.get('limit') || rows.length)
        rows = rows.slice(offset, offset + limit)
        const rangeHeader = rows.length ? `${offset}-${offset + rows.length - 1}/${offset + rows.length}` : `*/0`
        if (single) {
          if (rows.length !== 1) return json(406, { code: 'PGRST116', message: 'JSON object requested, multiple (or no) rows returned' })
          return json(200, rows[0], { 'content-range': rangeHeader })
        }
        return json(200, rows, { 'content-range': rangeHeader })
      }
      return json(405, { message: 'method not allowed' })
    }
    return json(404, { msg: 'unknown endpoint' })
  })

  return state
}

export function tableRows(state, table) {
  return [...state.tables[table].values()].map(row => ({ ...row }))
}
