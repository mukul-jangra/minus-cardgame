import { readFileSync, writeFileSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { PNG, resize } from './lib/downscale.mjs'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const source = PNG.sync.read(readFileSync(join(root, 'assets', 'icon_v2.png')))

const foreground = resize(source.data, source.width, source.height, 512, 512)
writeFileSync(
  join(root, 'assets', 'android-icon-foreground.png'),
  PNG.sync.write(foreground)
)

const background = new PNG({ width: 512, height: 512 })
for (let i = 0; i < background.data.length; i += 4) {
  background.data[i] = 252
  background.data[i + 1] = 253
  background.data[i + 2] = 253
  background.data[i + 3] = 255
}
writeFileSync(
  join(root, 'assets', 'android-icon-background.png'),
  PNG.sync.write(background)
)

const MONO_SIZE = 432
const ZONE = 0.66
const monoSrc = resize(source.data, source.width, source.height, MONO_SIZE, MONO_SIZE)
const monochrome = new PNG({ width: MONO_SIZE, height: MONO_SIZE })
const zoneSize = Math.floor(MONO_SIZE * ZONE)
const zoneOff = Math.floor((MONO_SIZE - zoneSize) / 2)
for (let y = 0; y < zoneSize; y++) {
  for (let x = 0; x < zoneSize; x++) {
    const i = ((y + zoneOff) * MONO_SIZE + (x + zoneOff)) * 4
    const r = monoSrc.data[i]
    const g = monoSrc.data[i + 1]
    const b = monoSrc.data[i + 2]
    const dist = Math.sqrt(
      (r - 252) * (r - 252) + (g - 252) * (g - 252) + (b - 253) * (b - 253)
    )
    const alpha = dist < 60 ? 0 : Math.min(255, Math.round((dist - 60) * 6))
    const o = (y * MONO_SIZE + x) * 4
    monochrome.data[o] = 0
    monochrome.data[o + 1] = 0
    monochrome.data[o + 2] = 0
    monochrome.data[o + 3] = alpha
  }
}
writeFileSync(
  join(root, 'assets', 'android-icon-monochrome.png'),
  PNG.sync.write(monochrome)
)

console.log('Regenerated assets/android-icon-foreground.png, android-icon-background.png, and android-icon-monochrome.png from icon_v2.png')