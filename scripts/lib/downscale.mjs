import pngjs from 'pngjs'

export const { PNG } = pngjs

export function resize(src, srcW, srcH, destW, destH) {
  const out = new PNG({ width: destW, height: destH })
  const xRatio = srcW / destW
  const yRatio = srcH / destH
  for (let y = 0; y < destH; y++) {
    const ys = Math.floor(y * yRatio)
    const ye = Math.max(ys + 1, Math.floor((y + 1) * yRatio))
    for (let x = 0; x < destW; x++) {
      const xs = Math.floor(x * xRatio)
      const xe = Math.max(xs + 1, Math.floor((x + 1) * xRatio))
      let r = 0, g = 0, b = 0, a = 0, n = 0
      for (let yy = ys; yy < ye; yy++) {
        for (let xx = xs; xx < xe; xx++) {
          const i = (yy * srcW + xx) * 4
          r += src[i]
          g += src[i + 1]
          b += src[i + 2]
          a += src[i + 3]
          n++
        }
      }
      const o = (y * destW + x) * 4
      out.data[o] = Math.round(r / n)
      out.data[o + 1] = Math.round(g / n)
      out.data[o + 2] = Math.round(b / n)
      out.data[o + 3] = Math.round(a / n)
    }
  }
  return out
}