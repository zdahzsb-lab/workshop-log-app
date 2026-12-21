import test from 'node:test'
import assert from 'node:assert/strict'
import { validateSupabaseConfig } from '../src/supabase.js'

const makeJwt = payload => {
  const b64 = obj => Buffer.from(JSON.stringify(obj)).toString('base64url')
  return `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64(payload)}.sig`
}

test('validateSupabaseConfig：接受合法 https URL 和 anon / publishable 公钥', () => {
  const r1 = validateSupabaseConfig('https://abcxyz.supabase.co/rest/v1/', 'sb_publishable_123456')
  assert.equal(r1.ok, true)
  assert.equal(r1.url, 'https://abcxyz.supabase.co')

  const r2 = validateSupabaseConfig('https://abcxyz.supabase.co', makeJwt({ role: 'anon' }))
  assert.equal(r2.ok, true)
})

test('validateSupabaseConfig：拦截私钥、service_role、占位文字和非 HTTPS 地址', () => {
  assert.equal(validateSupabaseConfig('http://evil.com', 'sb_publishable_1').ok, false)
  assert.equal(validateSupabaseConfig('https://abc.supabase.co', 'sb_secret_xyz').ok, false)
  assert.equal(validateSupabaseConfig('https://abc.supabase.co', makeJwt({ role: 'service_role' })).ok, false)
  assert.equal(validateSupabaseConfig('https://你的项目编号.supabase.co', 'sb_publishable_1').ok, false)
  assert.equal(validateSupabaseConfig('', '').ok, false)
})
