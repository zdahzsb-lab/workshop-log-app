import 'fake-indexeddb/auto'
import test from 'node:test'
import assert from 'node:assert/strict'
import { openLocalStore } from '../src/store.js'
import { createMockSupabase, serverLogs, serverOptions } from './helpers.js'
import { activeOptions } from '../src/utils.js'

let counter = 0
function log(over = {}) {
  counter += 1
  return {
    id: `00000000-0000-4000-8000-${String(counter).padStart(12, '0')}`,
    log_date: '2026-12-21', equipment_code: '2-16-3', project_code: 'A01', channel: '1-4',
    fault_codes: ['06'], tags: ['跳闸'], description: '初始备注', status: 'pending',
    is_sample: false, created_at: '2026-12-21T01:00:00.000Z', deleted_at: null,
    ...over,
  }
}

test('离线保存到 IndexedDB，网络失败保留 outbox，恢复后补传并回写服务器时间', async () => {
  const user = 'offline-user'
  const { server, client } = createMockSupabase(user)
  const store = await openLocalStore(user)
  const rows = [log(), log({ equipment_code: '3-15-1' })]
  await store.saveLogs(rows)
  assert.equal((await store.allLogs()).length, 2)
  assert.equal(await store.outboxCount(), 2)

  server.failNetwork = true
  await assert.rejects(store.flush(client), /Failed to fetch/)
  assert.equal(await store.outboxCount(), 2)
  assert.equal(serverLogs(server).length, 0)

  server.failNetwork = false
  await store.flush(client)
  assert.equal(await store.outboxCount(), 0)
  const local = await store.allLogs()
  const remote = serverLogs(server)
  assert.equal(remote.length, 2)
  for (const row of local) {
    assert.equal(row.updated_at, remote.find(r => r.id === row.id).updated_at)
    assert.equal(row.user_id, user)
  }
})

test('同一条记录多次修改只保留一次队列，补传最新内容', async () => {
  const user = 'edit-user'
  const { server, client } = createMockSupabase(user)
  const store = await openLocalStore(user)
  const row = log()
  await store.saveLogs([row])
  await store.saveLogs([{ ...row, description: '第一次修改' }])
  await store.saveLogs([{ ...row, description: '第二次修改', tags: ['跳闸', '风机报警'] }])
  assert.equal(await store.outboxCount(), 1)
  await store.flush(client)
  assert.equal(await store.outboxCount(), 0)
  assert.equal(serverLogs(server)[0].description, '第二次修改')
  assert.deepEqual(serverLogs(server)[0].tags, ['跳闸', '风机报警'])
})

test('两台设备：未上传的本机修改不被远端覆盖，最后到达修改生效，软删除可同步', async () => {
  const user = 'shared-user'
  const { server, client } = createMockSupabase(user)
  const a = await openLocalStore(user, `workshop-log:${user}:device-a`)
  const b = await openLocalStore(user, `workshop-log:${user}:device-b`)
  const row = log()

  await a.saveLogs([row])
  await a.flush(client)
  await b.pull(client)
  assert.equal((await b.allLogs())[0].description, '初始备注')

  // A 离线修改，尚未上传
  await a.saveLogs([{ ...row, description: 'A 离线修改' }])
  await a.pull(client) // 即使拉取，也不能覆盖待上传修改
  assert.equal((await a.allLogs())[0].description, 'A 离线修改')

  // B 先上传了另一版修改
  const bOld = (await b.allLogs())[0]
  await b.saveLogs([{ ...bOld, description: 'B 在线修改' }])
  await b.flush(client)
  await a.pull(client)
  assert.equal((await a.allLogs())[0].description, 'A 离线修改')

  // A 后补传，最后到达的版本生效
  await a.flush(client)
  await b.pull(client)
  assert.equal((await b.allLogs())[0].description, 'A 离线修改')

  // B 软删除 -> A 拉取后也带上 deleted_at
  await b.softDeleteLog(row.id)
  await b.flush(client)
  await a.pull(client)
  assert.ok((await a.allLogs())[0].deleted_at)
  assert.equal(await a.outboxCount(), 0)
})

test('自定义选项和预设选项的删除/恢复跨设备同步', async () => {
  const user = 'options-user'
  const { client } = createMockSupabase(user)
  const a = await openLocalStore(user, `workshop-log:${user}:a`)
  const b = await openLocalStore(user, `workshop-log:${user}:b`)
  await a.addOption('tags', '异响')
  await a.removeOption('tags', '跳闸')
  await a.addOption('fault_codes', '0A')
  await a.flush(client)

  await b.pull(client)
  const tagsB = activeOptions(await b.allOptions(), 'tags')
  assert.ok(tagsB.includes('异响'))
  assert.ok(!tagsB.includes('跳闸'))
  assert.ok(tagsB.includes('逆变器坏'))
  assert.ok(activeOptions(await b.allOptions(), 'fault_codes').includes('0A'))

  // 另一台设备恢复“跳闸”
  await b.addOption('tags', '跳闸')
  await b.flush(client)
  await a.pull(client)
  assert.ok(activeOptions(await a.allOptions(), 'tags').includes('跳闸'))
})

test('恢复备份写入队列并覆盖云端，同时强制绑定当前 user_id', async () => {
  const user = 'restore-user'
  const { client } = createMockSupabase(user)
  const store = await openLocalStore(user)
  const row = log({ id: '00000000-0000-4000-8000-000000009999', description: '来自备份', user_id: 'attacker-id' })
  await store.restoreBackup({
    logs: [{ ...row, updated_at: '2020-01-01T00:00:00.000Z' }],
    options: [{ kind: 'tags', name: '备份标签', created_at: '2020-01-01T00:00:00.000Z', deleted_at: null }],
  })
  assert.equal(await store.outboxCount(), 2)
  await store.flush(client)
  const local = await store.allLogs()
  assert.equal(local[0].user_id, user)
  assert.equal(local[0].description, '来自备份')
  const remote = serverLogs(client.server)
  assert.equal(remote[0].user_id, user)
  assert.ok(serverOptions(client.server).some(o => o.name === '备份标签'))
})

test('模拟 RLS：另一账号不能读取或写入别人的 user_id', async () => {
  const { server, client } = createMockSupabase('user-a')
  const a = await openLocalStore('user-a', 'db-sec-a')
  await a.saveLogs([log()])
  await a.flush(client)
  assert.equal(serverLogs(server).length, 1)

  server.currentUser = 'user-b'
  const read = await client.from('work_logs').select('*').eq('user_id', 'user-a')
  assert.match(read.error.message, /row-level security/)
  const write = await client.from('work_logs').upsert({ ...log(), user_id: 'user-a' }).select('*').single()
  assert.match(write.error.message, /row-level security/)

  server.currentUser = 'user-b'
  const b = await openLocalStore('user-b', 'db-sec-b')
  await b.pull(client)
  assert.equal((await b.allLogs()).length, 0)
})

test('分页拉取超过一页的数据', async () => {
  const user = 'paging-user'
  const { client } = createMockSupabase(user)
  const a = await openLocalStore(user, `workshop-log:${user}:writer`)
  const b = await openLocalStore(user, `workshop-log:${user}:reader`)
  const rows = Array.from({ length: 505 }, (_, i) => log({ equipment_code: `P-${i}` }))
  await a.saveLogs(rows)
  await a.flush(client)
  await b.pull(client)
  assert.equal((await b.allLogs()).length, 505)
})
