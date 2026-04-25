import type { RefObject } from "react"

export function getCanvasPngBase64(canvasRef: RefObject<HTMLCanvasElement | null>, maxSide: number): string | null {
  const c = canvasRef.current
  if (!c || c.width === 0 || c.height === 0) return null
  const w0 = c.width
  const h0 = c.height
  const scale = Math.min(1, maxSide / Math.max(w0, h0))
  if (scale >= 1) {
    const data = c.toDataURL("image/png")
    const i = data.indexOf(",")
    return i >= 0 ? data.slice(i + 1) : null
  }
  const w = Math.max(1, Math.round(w0 * scale))
  const h = Math.max(1, Math.round(h0 * scale))
  const tmp = document.createElement("canvas")
  tmp.width = w
  tmp.height = h
  const tctx = tmp.getContext("2d")
  if (!tctx) return null
  tctx.drawImage(c, 0, 0, w, h)
  const data = tmp.toDataURL("image/png")
  const i = data.indexOf(",")
  return i >= 0 ? data.slice(i + 1) : null
}

export function getCanvasSquarePngBase64(canvasRef: RefObject<HTMLCanvasElement | null>, side: number): string | null {
  const c = canvasRef.current
  if (!c || c.width === 0 || c.height === 0) return null
  const s = Math.min(1024, Math.max(256, side))
  const tmp = document.createElement("canvas")
  tmp.width = s
  tmp.height = s
  const tctx = tmp.getContext("2d")
  if (!tctx) return null
  tctx.fillStyle = "#ffffff"
  tctx.fillRect(0, 0, s, s)
  const scale = Math.min(s / c.width, s / c.height)
  const w = c.width * scale
  const h = c.height * scale
  const ox = (s - w) / 2
  const oy = (s - h) / 2
  tctx.drawImage(c, ox, oy, w, h)
  const data = tmp.toDataURL("image/png")
  const i = data.indexOf(",")
  return i >= 0 ? data.slice(i + 1) : null
}

export async function drawB64OntoCanvas(canvasRef: RefObject<HTMLCanvasElement | null>, b64: string): Promise<void> {
  const c = canvasRef.current
  if (!c) throw new Error("Canvas not ready")
  const ctx = c.getContext("2d")
  if (!ctx) throw new Error("No 2d context")
  await new Promise<void>((resolve, reject) => {
    const img = new Image()
    img.onload = () => {
      try {
        ctx.fillStyle = "#ffffff"
        ctx.fillRect(0, 0, c.width, c.height)
        ctx.drawImage(img, 0, 0, c.width, c.height)
        resolve()
      } catch (e) {
        reject(e)
      }
    }
    img.onerror = () => reject(new Error("Failed to decode image"))
    img.src = `data:image/png;base64,${b64}`
  })
}
