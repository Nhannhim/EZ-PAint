import type { TextBlock } from "../paint-app"

export type TransformHandle =
  | "move"
  | "rotate"
  | "nw"
  | "ne"
  | "sw"
  | "se"
  | "n"
  | "s"
  | "e"
  | "w"

const HANDLE = 6
const ROTATE_PAD = 22

export function measureTextBlock(ctx: CanvasRenderingContext2D, tb: TextBlock) {
  ctx.save()
  ctx.font = `${tb.fontSize}px ${tb.fontFamily}`
  const w = ctx.measureText(tb.text).width
  ctx.restore()
  const h = tb.fontSize
  return { w, h }
}

/** Baseline Y for fillText given top-left anchor (same as inline text). */
export function baselineY(tb: TextBlock) {
  return tb.y + tb.fontSize
}

/** Center of the text box in world space (for transform origin). */
export function textBlockCenter(tb: TextBlock, w: number, h: number) {
  return { cx: tb.x + w / 2, cy: tb.y + h / 2 }
}

export function drawTextBlockOnContext(ctx: CanvasRenderingContext2D, tb: TextBlock) {
  const { w, h } = measureTextBlock(ctx, tb)
  const { cx, cy } = textBlockCenter(tb, w, h)
  ctx.save()
  ctx.translate(cx, cy)
  ctx.rotate(tb.rotation)
  ctx.scale(tb.scale, tb.scale)
  ctx.translate(-cx, -cy)
  ctx.font = `${tb.fontSize}px ${tb.fontFamily}`
  ctx.fillStyle = tb.color
  ctx.fillText(tb.text, tb.x, baselineY(tb))
  ctx.restore()
}

/** Inverse-transform point to box-centered local space (width w, height h). */
export function worldToLocalOnTextBlock(mx: number, my: number, tb: TextBlock, w: number, h: number) {
  const { cx, cy } = textBlockCenter(tb, w, h)
  let dx = mx - cx
  let dy = my - cy
  const cos = Math.cos(-tb.rotation)
  const sin = Math.sin(-tb.rotation)
  let lx = dx * cos - dy * sin
  let ly = dx * sin + dy * cos
  const s = Math.max(tb.scale, 1e-6)
  lx /= s
  ly /= s
  return { lx, ly }
}

export function hitTextBody(mx: number, my: number, tb: TextBlock, w: number, h: number): boolean {
  const { lx, ly } = worldToLocalOnTextBlock(mx, my, tb, w, h)
  return lx >= -w / 2 && lx <= w / 2 && ly >= -h / 2 && ly <= h / 2
}

function localHandleCenters(w: number, h: number): { id: TransformHandle; lx: number; ly: number }[] {
  const hw = w / 2
  const hh = h / 2
  return [
    { id: "nw", lx: -hw, ly: -hh },
    { id: "ne", lx: hw, ly: -hh },
    { id: "sw", lx: -hw, ly: hh },
    { id: "se", lx: hw, ly: hh },
    { id: "n", lx: 0, ly: -hh },
    { id: "s", lx: 0, ly: hh },
    { id: "w", lx: -hw, ly: 0 },
    { id: "e", lx: hw, ly: 0 },
    { id: "rotate", lx: 0, ly: -hh - ROTATE_PAD },
  ]
}

export function hitTransformHandle(
  mx: number,
  my: number,
  tb: TextBlock,
  w: number,
  h: number
): TransformHandle | null {
  const { cx, cy } = textBlockCenter(tb, w, h)
  const cos = Math.cos(tb.rotation)
  const sin = Math.sin(tb.rotation)
  const s = Math.max(tb.scale, 1e-6)

  for (const { id, lx, ly } of localHandleCenters(w, h)) {
    const wx = cx + s * (lx * cos - ly * sin)
    const wy = cy + s * (lx * sin + ly * cos)
    if (Math.hypot(mx - wx, my - wy) <= HANDLE) return id
  }
  if (hitTextBody(mx, my, tb, w, h)) return "move"
  return null
}

/** Corners of the selection box in world space (before scale/rotate for rect stroke we draw in local). */
function obbWorldCorners(tb: TextBlock, w: number, h: number): { x: number; y: number }[] {
  const { cx, cy } = textBlockCenter(tb, w, h)
  const cos = Math.cos(tb.rotation)
  const sin = Math.sin(tb.rotation)
  const s = tb.scale
  const hw = w / 2
  const hh = h / 2
  const locals = [
    { lx: -hw, ly: -hh },
    { lx: hw, ly: -hh },
    { lx: hw, ly: hh },
    { lx: -hw, ly: hh },
  ]
  return locals.map(({ lx, ly }) => ({
    x: cx + s * (lx * cos - ly * sin),
    y: cy + s * (lx * sin + ly * cos),
  }))
}

export function drawTransformHandles(
  ctx: CanvasRenderingContext2D,
  tb: TextBlock,
  w: number,
  h: number
) {
  const corners = obbWorldCorners(tb, w, h)
  ctx.strokeStyle = "#2563eb"
  ctx.lineWidth = 1
  ctx.setLineDash([4, 3])
  ctx.beginPath()
  ctx.moveTo(corners[0]!.x, corners[0]!.y)
  for (let i = 1; i <= 4; i++) {
    const c = corners[i % 4]!
    ctx.lineTo(c.x, c.y)
  }
  ctx.stroke()
  ctx.setLineDash([])

  const { cx, cy } = textBlockCenter(tb, w, h)
  const cos = Math.cos(tb.rotation)
  const sin = Math.sin(tb.rotation)
  const s = tb.scale
  const knobR = HANDLE / 2

  for (const { id, lx, ly } of localHandleCenters(w, h)) {
    const wx = cx + s * (lx * cos - ly * sin)
    const wy = cy + s * (lx * sin + ly * cos)
    ctx.fillStyle = id === "rotate" ? "#fbbf24" : "#ffffff"
    ctx.strokeStyle = "#1e40af"
    ctx.lineWidth = 1
    ctx.beginPath()
    ctx.arc(wx, wy, knobR, 0, Math.PI * 2)
    ctx.fill()
    ctx.stroke()
  }
}

export function distance(a: { x: number; y: number }, b: { x: number; y: number }) {
  return Math.hypot(b.x - a.x, b.y - a.y)
}
