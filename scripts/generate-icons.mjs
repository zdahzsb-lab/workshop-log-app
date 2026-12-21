// 无需图片库：用像素与圆角矩形距离场生成 PWA 图标（运行：node scripts/generate-icons.mjs）
import fs from 'node:fs'
import zlib from 'node:zlib'
import path from 'node:path'

const out = path.resolve('public')
fs.mkdirSync(out, { recursive: true })

const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v))
const mix = (a, b, t) => a + (b - a) * t
const sdfRound = (x, y, cx, cy, hw, hh, r) => {
  const dx = Math.abs(x - cx) - (hw - r)
  const dy = Math.abs(y - cy) - (hh - r)
  return Math.hypot(Math.max(dx, 0), Math.max(dy, 0)) + Math.min(Math.max(dx, dy), 0) - r
}
const inside = (d, soft = 0.0018) => clamp(0.5 - d / soft)
const segDist = (x, y, ax, ay, bx, by) => {
  const vx = bx - ax, vy = by - ay
  const t = clamp(((x - ax) * vx + (y - ay) * vy) / (vx * vx + vy * vy))
  return Math.hypot(x - ax - vx * t, y - ay - vy * t)
}

function over(dst, src, a) {
  const outA = a + dst[3] * (1 - a)
  if (outA <= 0) return dst
  for (let i = 0; i < 3; i++) dst[i] = (src[i] * a + dst[i] * dst[3] * (1 - a)) / outA
  dst[3] = outA
  return dst
}

function colorAt(nx, ny, maskable) {
  const c = [0, 0, 0, 0]
  // 背景：蓝绿色渐变
  const bgEdge = maskable ? -1 : sdfRound(nx, ny, 0.5, 0.5, 0.5, 0.5, maskable ? 0 : 0.235)
  const bgA = maskable ? 1 : inside(bgEdge)
  const t = clamp((nx * 0.55 + ny * 0.65))
  const bg = [mix(15, 10, t), mix(151, 76, t), mix(140, 97, t)]
  over(c, bg, bgA)
  if (bgA <= 0) return c
  // 右上角柔和亮斑
  const glow = clamp(1 - Math.hypot(nx - 0.78, ny - 0.16) / 0.42) ** 2 * 0.2
  over(c, [120, 230, 210], glow * bgA)
  // 白色板夹阴影
  over(c, [3, 35, 35], inside(sdfRound(nx, ny + 0.02, 0.5, 0.52, 0.215, 0.27, 0.055)) * 0.22)
  // 白色板夹主体
  over(c, [250, 253, 252], inside(sdfRound(nx, ny, 0.5, 0.52, 0.215, 0.27, 0.055)))
  // 顶部夹子
  over(c, [175, 236, 225], inside(sdfRound(nx, ny, 0.5, 0.255, 0.095, 0.05, 0.045)))
  over(c, [22, 100, 94], inside(sdfRound(nx, ny, 0.5, 0.248, 0.032, 0.012, 0.012)) * 0.75)
  // 文本线
  const ink = [24, 111, 103]
  const line = (x1, x2, y, h = 0.017) =>
    over(c, ink, inside(sdfRound(nx, ny, (x1 + x2) / 2, y, (x2 - x1) / 2, h, h)) * 0.9)
  line(0.345, 0.635, 0.405)
  line(0.345, 0.595, 0.475)
  line(0.345, 0.53, 0.545)
  // 琥珀色完成徽章
  over(c, [255, 255, 255], inside(Math.hypot(nx - 0.675, ny - 0.69) - 0.155))
  over(c, [241, 157, 40], inside(Math.hypot(nx - 0.675, ny - 0.69) - 0.128))
  const tick = Math.min(
    segDist(nx, ny, 0.615, 0.69, 0.66, 0.735),
    segDist(nx, ny, 0.66, 0.735, 0.74, 0.645)
  ) - 0.023
  over(c, [255, 255, 255], inside(tick))
  return c
}

function render(size, { maskable = false } = {}) {
  const raw = Buffer.alloc(size * (size * 4 + 1))
  const SS = 2
  for (let py = 0; py < size; py++) {
    const row = py * (size * 4 + 1)
    raw[row] = 0
    for (let px = 0; px < size; px++) {
      let r = 0, g = 0, b = 0, a = 0
      for (let sy = 0; sy < SS; sy++) for (let sx = 0; sx < SS; sx++) {
        // maskable 将主体缩小到安全区；普通图标主体放大一点
        let nx = (px + (sx + 0.5) / SS) / size
        let ny = (py + (sy + 0.5) / SS) / size
        if (maskable) { nx = (nx - 0.5) * 1.18 + 0.5; ny = (ny - 0.5) * 1.18 + 0.5 }
        else { nx = (nx - 0.5) * 0.94 + 0.5; ny = (ny - 0.5) * 0.94 + 0.5 }
        const c = colorAt(nx, ny, maskable)
        r += c[0] * c[3]; g += c[1] * c[3]; b += c[2] * c[3]; a += c[3]
      }
      const n = SS * SS
      const al = a / n
      const p = row + 1 + px * 4
      raw[p] = al > 0 ? Math.round(r / a) : 0
      raw[p + 1] = al > 0 ? Math.round(g / a) : 0
      raw[p + 2] = al > 0 ? Math.round(b / a) : 0
      raw[p + 3] = Math.round(clamp(al) * 255)
    }
  }
  const crcTable = new Uint32Array(256)
  for (let n = 0; n < 256; n++) {
    let c = n
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    crcTable[n] = c >>> 0
  }
  const crc32 = buf => {
    let c = 0xffffffff
    for (const byte of buf) c = crcTable[(c ^ byte) & 255] ^ (c >>> 8)
    return (c ^ 0xffffffff) >>> 0
  }
  const chunk = (type, data) => {
    const len = Buffer.alloc(4); len.writeUInt32BE(data.length)
    const t = Buffer.from(type)
    const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(Buffer.concat([t, data])))
    return Buffer.concat([len, t, data, crc])
  }
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4)
  ihdr[8] = 8; ihdr[9] = 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])
  return Buffer.concat([
    sig, chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ])
}

for (const size of [192, 512]) {
  fs.writeFileSync(path.join(out, `pwa-${size}x${size}.png`), render(size))
}
fs.writeFileSync(path.join(out, 'pwa-maskable-512x512.png'), render(512, { maskable: true }))
fs.writeFileSync(path.join(out, 'apple-touch-icon.png'), render(180, { maskable: true }))
fs.writeFileSync(path.join(out, 'favicon.svg'), `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#0f978c"/><stop offset="1" stop-color="#0a4c61"/></linearGradient></defs>
<rect width="512" height="512" rx="118" fill="url(#g)"/>
<circle cx="398" cy="84" r="150" fill="#78e6d2" opacity=".14"/>
<rect x="150" y="134" width="212" height="266" rx="28" fill="#031f1e" opacity=".22"/>
<rect x="146" y="126" width="220" height="270" rx="28" fill="#fafdfc"/>
<rect x="204" y="102" width="98" height="52" rx="23" fill="#afece2"/>
<rect x="240" y="120" width="28" height="14" rx="7" fill="#15645e" opacity=".8"/>
<g fill="#186f67"><rect x="178" y="200" width="148" height="17" rx="8.5"/><rect x="178" y="243" width="124" height="17" rx="8.5"/><rect x="178" y="286" width="92" height="17" rx="8.5"/></g>
<circle cx="338" cy="352" r="68" fill="#fff"/><circle cx="338" cy="352" r="55" fill="#f19d28"/>
<path d="M306 352l22 23 42-48" fill="none" stroke="#fff" stroke-width="19" stroke-linecap="round" stroke-linejoin="round"/>
</svg>`)
console.log('icons generated in', out)
