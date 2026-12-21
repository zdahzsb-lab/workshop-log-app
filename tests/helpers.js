// 仅测试用的内存版 Supabase：模拟 RLS（只能读写 user_id 自己的行）和服务器 updated_at 触发器。
export function createMockSupabase(initialUser = 'user-a') {
  const server = {
    currentUser: initialUser,
    failNetwork: false,
    tables: { work_logs: new Map(), work_options: new Map() },
    clock: Date.parse('2026-01-01T00:00:00.000Z'),
    upserts: 0,
    nextStamp() {
      this.clock += 1000
      return new Date(this.clock).toISOString()
    },
    key(table, row) {
      return table === 'work_logs'
        ? `${row.user_id}|${row.id}`
        : `${row.user_id}|${row.kind}|${row.name}`
    },
  }

  function from(table) {
    const state = { op: 'select', payload: null, filters: [], orders: [], range: null }
    const execute = async () => {
      if (server.failNetwork) return { data: null, error: { message: 'Failed to fetch' } }
      if (!server.currentUser) return { data: null, error: { message: 'JWT expired' } }
      if (state.op === 'upsert') {
        const rows = Array.isArray(state.payload) ? state.payload : [state.payload]
        const out = []
        for (const row of rows) {
          if (row.user_id !== server.currentUser) {
            return { data: null, error: { message: 'new row violates row-level security policy' } }
          }
          const old = server.tables[table].get(server.key(table, row))
          if (old && old.user_id !== server.currentUser) {
            return { data: null, error: { message: 'row-level security policy violation' } }
          }
          const saved = { ...row, updated_at: server.nextStamp() }
          server.tables[table].set(server.key(table, saved), saved)
          out.push({ ...saved })
        }
        server.upserts += 1
        return { data: out, error: null }
      }
      for (const [col, val] of state.filters) {
        if (col === 'user_id' && val !== server.currentUser) {
          return { data: null, error: { message: 'row-level security policy violation' } }
        }
      }
      let rows = [...server.tables[table].values()].filter(row =>
        state.filters.every(([col, val]) => row[col] === val))
      rows.sort((a, b) => {
        for (const [col, asc] of state.orders) {
          const cmp = String(a[col]).localeCompare(String(b[col]))
          if (cmp) return asc ? cmp : -cmp
        }
        return 0
      })
      if (state.range) rows = rows.slice(state.range[0], state.range[1] + 1)
      return { data: rows.map(r => ({ ...r })), error: null }
    }
    const b = {
      upsert(payload) { state.op = 'upsert'; state.payload = payload; return b },
      select() { return b },
      eq(col, val) { state.filters.push([col, val]); return b },
      order(col, opts = {}) { state.orders.push([col, opts.ascending !== false]); return b },
      range(a, c) { state.range = [a, c]; return b },
      single() { return execute().then(r => ({ ...r, data: r.data?.[0] ?? null })) },
      then(resolve, reject) { return execute().then(resolve, reject) },
    }
    return b
  }

  return { server, client: { from, server } }
}

export function serverLogs(server) {
  return [...server.tables.work_logs.values()].map(r => ({ ...r }))
}

export function serverOptions(server) {
  return [...server.tables.work_options.values()].map(r => ({ ...r }))
}
