// 生成 Android 与 iOS 原生启动图标和启动屏素材（复用项目 SDF 矢量图标设计）
import fs from 'node:fs'
import zlib from 'node:zlib'
import path from 'node:path'
import { execFileSync } from 'node:child_process'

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

function colorAt(nx, ny, mode) {
  const c = [0, 0, 0, 0]
  if (mode !== 'foreground') {
    const isFull = mode === 'full'
    const isRound = mode === 'round'
    const bgA = isFull
      ? 1
      : isRound
        ? inside(Math.hypot(nx - 0.5, ny - 0.5) - 0.495)
        : inside(sdfRound(nx, ny, 0.5, 0.5, 0.5, 0.5, 0.235))
    const t = clamp(nx * 0.55 + ny * 0.65)
    const bg = [mix(15, 10, t), mix(151, 76, t), mix(140, 97, t)]
    over(c, bg, bgA)
    if (bgA <= 0) return c
    const glow = clamp(1 - Math.hypot(nx - 0.78, ny - 0.16) / 0.42) ** 2 * 0.22
    over(c, [120, 230, 210], glow * bgA)
  }

  // 白色板夹阴影与主体
  over(c, [3, 35, 35], inside(sdfRound(nx, ny - 0.02, 0.5, 0.52, 0.215, 0.27, 0.055)) * 0.22)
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

function encodePng(size, raw) {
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
    chunk('IDAT', zlib.deflateSync(raw, { level: 6 })),
    chunk('IEND', Buffer.alloc(0)),
  ])
}

function render(size, mode, scale = 1) {
  const raw = Buffer.alloc(size * (size * 4 + 1))
  const SS = 2
  for (let py = 0; py < size; py++) {
    const row = py * (size * 4 + 1)
    raw[row] = 0
    for (let px = 0; px < size; px++) {
      let r = 0, g = 0, b = 0, a = 0
      for (let sy = 0; sy < SS; sy++) for (let sx = 0; sx < SS; sx++) {
        let nx = (px + (sx + 0.5) / SS) / size
        let ny = (py + (sy + 0.5) / SS) / size
        if (scale !== 1) {
          nx = (nx - 0.5) * scale + 0.5
          ny = (ny - 0.5) * scale + 0.5
        }
        const c = colorAt(nx, ny, mode)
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
  return encodePng(size, raw)
}

const tmpDir = path.resolve('.native-assets-tmp')
fs.mkdirSync(tmpDir, { recursive: true })
try {
  fs.writeFileSync(path.join(tmpDir, 'full.png'), render(512, 'full', 1.12))
  fs.writeFileSync(path.join(tmpDir, 'square.png'), render(512, 'square', 0.96))
  fs.writeFileSync(path.join(tmpDir, 'round.png'), render(512, 'round', 1.06))
  fs.writeFileSync(path.join(tmpDir, 'fg.png'), render(512, 'foreground', 1.48))

  const pyScript = `
import os
from PIL import Image, ImageDraw

tmp = ${JSON.stringify(tmpDir)}
full = Image.open(os.path.join(tmp, 'full.png')).convert('RGBA')
square = Image.open(os.path.join(tmp, 'square.png')).convert('RGBA')
rnd = Image.open(os.path.join(tmp, 'round.png')).convert('RGBA')
fg = Image.open(os.path.join(tmp, 'fg.png')).convert('RGBA')

# iOS AppIcon (1024x1024 opaque RGB)
ios_icon = full.resize((1024, 1024), Image.Resampling.LANCZOS).convert('RGB')
ios_icon.save('ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon-512@2x.png', optimize=True)

# Android mipmap icons
mipmaps = {
    'mdpi': (48, 108),
    'hdpi': (72, 162),
    'xhdpi': (96, 216),
    'xxhdpi': (144, 324),
    'xxxhdpi': (192, 432),
}
for density, (icon_sz, fg_sz) in mipmaps.items():
    d = f'android/app/src/main/res/mipmap-{density}'
    square.resize((icon_sz, icon_sz), Image.Resampling.LANCZOS).save(f'{d}/ic_launcher.png', optimize=True)
    rnd.resize((icon_sz, icon_sz), Image.Resampling.LANCZOS).save(f'{d}/ic_launcher_round.png', optimize=True)
    fg.resize((fg_sz, fg_sz), Image.Resampling.LANCZOS).save(f'{d}/ic_launcher_foreground.png', optimize=True)

# Android & iOS Splash Screens (teal gradient background + centered icon badge)
def make_splash(w, h):
    # Subtle diagonal teal gradient matching app brand color #15635e
    base = Image.new('RGB', (w, h), (21, 99, 94))
    draw = ImageDraw.Draw(base)
    icon_sz = int(min(w, h) * 0.28)
    icon_sz = max(96, min(icon_sz, 420))
    badge = square.resize((icon_sz, icon_sz), Image.Resampling.LANCZOS)
    x = (w - icon_sz) // 2
    y = (h - icon_sz) // 2
    # Soft glow ring behind icon
    r = int(icon_sz * 0.78)
    glow = Image.new('RGBA', (r*2, r*2), (0, 0, 0, 0))
    gd = ImageDraw.Draw(glow)
    gd.ellipse((0, 0, r*2, r*2), fill=(120, 230, 210, 26))
    base_rgba = base.convert('RGBA')
    base_rgba.alpha_composite(glow, ((w - r*2)//2, (h - r*2)//2))
    base_rgba.alpha_composite(badge, (x, y))
    return base_rgba.convert('RGB')

splashes = [
    ('android/app/src/main/res/drawable/splash.png', 480, 320),
    ('android/app/src/main/res/drawable-land-mdpi/splash.png', 480, 320),
    ('android/app/src/main/res/drawable-land-hdpi/splash.png', 800, 480),
    ('android/app/src/main/res/drawable-land-xhdpi/splash.png', 1280, 720),
    ('android/app/src/main/res/drawable-land-xxhdpi/splash.png', 1600, 960),
    ('android/app/src/main/res/drawable-land-xxxhdpi/splash.png', 1920, 1280),
    ('android/app/src/main/res/drawable-port-mdpi/splash.png', 320, 480),
    ('android/app/src/main/res/drawable-port-hdpi/splash.png', 480, 800),
    ('android/app/src/main/res/drawable-port-xhdpi/splash.png', 720, 1280),
    ('android/app/src/main/res/drawable-port-xxhdpi/splash.png', 960, 1600),
    ('android/app/src/main/res/drawable-port-xxxhdpi/splash.png', 1280, 1920),
]
for p, w, h in splashes:
    make_splash(w, h).save(p, optimize=True)

ios_splash = make_splash(2732, 2732)
for suffix in ['', '-1', '-2']:
    ios_splash.save(f'ios/App/App/Assets.xcassets/Splash.imageset/splash-2732x2732{suffix}.png', optimize=True)

print('native assets generated successfully')
`
  execFileSync('python3', ['-c', pyScript], { stdio: 'inherit' })
} finally {
  fs.rmSync(tmpDir, { recursive: true, force: true })
}
