import { openDB } from 'idb'
import { newId } from './utils.js'

/**
 * 每个账号单独一个 IndexedDB：
 *  - logs / options：本机最新数据
 *  - outbox：等待上传的操作（同一条记录只保留最后一次修改）
 * 云端写入成功、且上传期间没有被再次修改，才会移出 outbox。
 */

export const optionKey = (kind, name) => `${kind}\u001f${name}`
const qidFor = (entity, id) => `${entity}:${id}`
const tableName = entity => (entity === 'logs' ? 'work_logs' : 'work_options')

export const LOG_FIELDS = [
  'id', 'user_id', 'log_date', 'equipment_code', 'equipment_category', 'project_code', 'channel',
  'fault_codes', 'tags', 'description', 'status', 'is_sample',
  'created_at', 'updated_at', 'deleted_at',
]

function cleanLog(log, userId, now) {
  const faults = Array.isArray(log.fault_codes) ? log.fault_codes : []
  const tags = Array.isArray(log.tags) ? log.tags : []
  return {
    id: log.id || newId(),
    user_id: userId,
    log_date: log.log_date,
    equipment_code: String(log.equipment_code || '').trim(),
    equipment_category: String(log.equipment_category || '').trim(),
    project_code: String(log.project_code || ''),
    channel: String(log.channel || ''),
    fault_codes: [...new Set(faults.map(String).map(s => s.trim()).filter(Boolean))],
    tags: [...new Set(tags.map(String).map(s => s.trim()).filter(Boolean))],
    description: String(log.description || ''),
    status: log.status || 'pending',
    is_sample: Boolean(log.is_sample),
    created_at: log.created_at || now,
    updated_at: now,
    deleted_at: log.deleted_at || null,
  }
}

function cleanOption(opt, userId, now) {
  return {
    user_id: userId,
    kind: opt.kind,
    name: String(opt.name || '').trim(),
    created_at: opt.created_at || now,
    updated_at: now,
    deleted_at: opt.deleted_at || null,
  }
}

function cloudLog(log) {
  return Object.fromEntries(LOG_FIELDS.map(key => [key, log[key]]))
}

function cloudOption(opt) {
  return {
    user_id: opt.user_id,
    kind: opt.kind,
    name: opt.name,
    created_at: opt.created_at,
    updated_at: opt.updated_at,
    deleted_at: opt.deleted_at,
  }
}

export async function openLocalStore(userId, dbName = `workshop-log:${userId}`) {
  const dbPromise = openDB(dbName, 1, {
    upgrade(db) {
      db.createObjectStore('logs', { keyPath: 'id' })
      db.createObjectStore('options', { keyPath: 'key' })
      db.createObjectStore('outbox', { keyPath: 'qid' })
    },
  })

  async function allLogs() {
    return (await dbPromise).getAll('logs')
  }
  async function allOptions() {
    return (await dbPromise).getAll('options')
  }
  async function outboxCount() {
    return (await dbPromise).count('outbox')
  }

  /** 批量保存记录到本机并写入待同步队列（新增、修改、导入都走这里）。 */
  async function saveLogs(logs) {
    const db = await dbPromise
    const now = new Date().toISOString()
    const saved = []
    const tx = db.transaction(['logs', 'outbox'], 'readwrite')
    for (const input of logs) {
      const rec = cleanLog(input, userId, now)
      tx.objectStore('logs').put(rec)
      tx.objectStore('outbox').put({
        qid: qidFor('logs', rec.id), entity: 'logs', data: cloudLog(rec), queuedAt: now,
      })
      saved.push(rec)
    }
    await tx.done
    return saved
  }

  async function softDeleteLog(id) {
    const db = await dbPromise
    const tx = db.transaction(['logs', 'outbox'], 'readwrite')
    const old = await tx.objectStore('logs').get(id)
    if (!old) { await tx.done; return null }
    const now = new Date().toISOString()
    const rec = { ...old, deleted_at: now, updated_at: now }
    tx.objectStore('logs').put(rec)
    tx.objectStore('outbox').put({
      qid: qidFor('logs', id), entity: 'logs', data: cloudLog(rec), queuedAt: now,
    })
    await tx.done
    return rec
  }

  async function saveOptions(options) {
    const db = await dbPromise
    const now = new Date().toISOString()
    const saved = []
    const tx = db.transaction(['options', 'outbox'], 'readwrite')
    const store = tx.objectStore('options')
    for (const input of options) {
      const key = optionKey(input.kind, input.name)
      const old = await store.get(key)
      const base = cleanOption({ ...input, created_at: input.created_at || old?.created_at }, userId, now)
      const rec = { ...base, key }
      await store.put(rec)
      tx.objectStore('outbox').put({
        qid: qidFor('options', key),
        entity: 'options',
        data: cloudOption(rec),
        queuedAt: now,
      })
      saved.push(rec)
    }
    await tx.done
    return saved
  }

  /** 新增标签 / 项目号 / 故障码；如果以前删过同名项，就恢复它。 */
  async function addOption(kind, name) {
    const trimmed = String(name || '').trim()
    if (!trimmed) throw new Error('名称不能为空')
    return (await saveOptions([{ kind, name: trimmed, deleted_at: null }]))[0]
  }

  /** 删除选项使用软删除，这样另一台设备也会同步消失。 */
  async function removeOption(kind, name) {
    return (await saveOptions([{ kind, name: String(name || '').trim(), deleted_at: new Date().toISOString() }]))[0]
  }

  /**
   * 以同类型最多 100 条为一批上传。每条都带 user_id，由数据库 RLS 再校验。
   * 服务器触发器会写入新的 updated_at，因此以服务器返回值为准。
   */
  async function flush(client) {
    const db = await dbPromise
    const entries = (await db.getAll('outbox')).sort((a, b) => a.queuedAt.localeCompare(b.queuedAt))
    let uploaded = 0
    for (const entity of ['logs','options']) {
      const table = tableName(entity)
      const conflict = entity === 'logs' ? 'user_id,id' : 'user_id,kind,name'
      const group = entries.filter(e => e.entity === entity)
      const id = row => entity === 'logs' ? row.id : optionKey(row.kind, row.name)
      for (let i = 0; i < group.length; i += 100) {
        const part = group.slice(i, i + 100)
        const { data, error } = await client.from(table)
          .upsert(part.map(e => e.data), { onConflict: conflict }).select('*')
        if (error) throw new Error(error.message || '云端写入失败')
        const returned = new Map(data.filter(r => r.user_id === userId).map(r => [id(r), r]))
        if (!part.every(e => returned.has(id(e.data)))) throw new Error('部分记录未获服务器确认，已保留队列')
        const tx = db.transaction(['outbox', entity], 'readwrite')
        const outbox = tx.objectStore('outbox')
        for (const entry of part) {
          // 上传期间若再次编辑，不移除新版队列，也不覆盖本机新版。
          const current = await outbox.get(entry.qid)
          if (current?.queuedAt !== entry.queuedAt || JSON.stringify(current.data) !== JSON.stringify(entry.data)) continue
          const row = returned.get(id(entry.data))
          await outbox.delete(entry.qid)
          await tx.objectStore(entity).put(entity === 'logs' ? row : {...row, key:id(row)})
          uploaded++
        }
        await tx.done
      }
    }
    return uploaded
  }

  /** 拉取云端数据：本机有待上传修改时，绝不被远端覆盖。 */
  const cursors = {}
  async function pull(client, full = false) {
    const db = await dbPromise
    const pageSize = 500
    for (const entity of ['logs', 'options']) {
      const table = tableName(entity)
      let from = 0
      const cursor = cursors[entity]
      const incremental = !full && cursor && Date.now() - cursor.checked < 600000
      let latest = incremental ? cursor.latest : 0
      while (true) {
        let query = client
          .from(table)
          .select('*')
          .eq('user_id', userId)
          .order('updated_at', { ascending: true })
        // 留出事务提交的交叠窗口；手动同步、重新打开和每十分钟进行一次全量复核。
        if (incremental && query.gte) query = query.gte('updated_at', new Date(cursor.latest - 10000).toISOString())
        query = entity === 'logs'
          ? query.order('id', { ascending: true })
          : query.order('kind', { ascending: true }).order('name', { ascending: true })
        const { data, error } = await query.range(from, from + pageSize - 1)
        if (error) throw new Error(error.message || '云端读取失败')
        if (!data?.length) break

        const tx = db.transaction([entity, 'outbox'], 'readwrite')
        const store = tx.objectStore(entity)
        const outbox = tx.objectStore('outbox')
        for (const row of data) {
          latest = Math.max(latest, Date.parse(row.updated_at))
          const key = entity === 'logs' ? row.id : optionKey(row.kind, row.name)
          const qid = qidFor(entity, key)
          if (await outbox.get(qid)) continue
          const local = await store.get(key)
          const remoteTime = new Date(row.updated_at).getTime()
          const localTime = local ? new Date(local.updated_at).getTime() : 0
          if (!local || remoteTime >= localTime) {
            await store.put(entity === 'logs' ? { ...row } : { ...row, key })
          }
        }
        await tx.done
        from += data.length
        if (data.length < pageSize) break
      }
      if (latest) cursors[entity] = {latest,checked:incremental ? cursor.checked : Date.now()}
    }
  }

  /** 恢复备份：按当前时间重新排队，让云端也更新为备份内容。 */
  async function restoreBackup(validated) {
    const db = await dbPromise
    const now = new Date().toISOString()
    const tx = db.transaction(['logs', 'options', 'outbox'], 'readwrite')
    const logsStore = tx.objectStore('logs')
    const optionsStore = tx.objectStore('options')
    const outbox = tx.objectStore('outbox')
    for (const raw of validated.logs) {
      const rec = cleanLog(raw, userId, now)
      // 保留备份里的原始创建时间和软删除标记，但更新时间改为现在。
      rec.created_at = raw.created_at || now
      rec.deleted_at = raw.deleted_at || null
      logsStore.put(rec)
      outbox.put({ qid: qidFor('logs', rec.id), entity: 'logs', data: cloudLog(rec), queuedAt: now })
    }
    for (const raw of validated.options) {
      const base = cleanOption(raw, userId, now)
      base.created_at = raw.created_at || now
      base.deleted_at = raw.deleted_at || null
      const rec = { ...base, key: optionKey(base.kind, base.name) }
      optionsStore.put(rec)
      outbox.put({ qid: qidFor('options', rec.key), entity: 'options', data: cloudOption(rec), queuedAt: now })
    }
    await tx.done
  }

  return {
    allLogs, allOptions, outboxCount, saveLogs, softDeleteLog,
    saveOptions, addOption, removeOption, flush, pull, restoreBackup,
  }
}
