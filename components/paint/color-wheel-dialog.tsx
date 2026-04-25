"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import { ArrowLeftRight } from "lucide-react"
import { hexToHsv, hsvToHex, hsvToRgb } from "@/lib/colors"

const BASIC_SWATCHES_ROW1 = [
  "#000000", "#808080", "#800000", "#808000", "#008000", "#008080", "#000080", "#800080",
  "#808040", "#004040", "#0080ff", "#004080", "#8000ff", "#804000", "#ff8040", "#00ff80",
]
const BASIC_SWATCHES_ROW2 = [
  "#ffffff", "#c0c0c0", "#ff0000", "#ffff00", "#00ff00", "#00ffff", "#0000ff", "#ff00ff",
  "#ffff80", "#00ff40", "#80ffff", "#8080ff", "#ff0080", "#ff8000", "#ffff00", "#80ff00",
]

const WHEEL_SIZE = 260
const VALUE_STRIP_W = 28

interface ColorWheelDialogProps {
  primaryColor: string
  secondaryColor: string
  onApply: (primary: string, secondary: string) => void
  onClose: () => void
}

function drawSaturationWheel(ctx: CanvasRenderingContext2D, size: number) {
  const cx = size / 2
  const cy = size / 2
  const rMax = Math.min(cx, cy) - 2
  const img = ctx.createImageData(size, size)
  const d = img.data
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = x - cx + 0.5
      const dy = y - cy + 0.5
      const dist = Math.sqrt(dx * dx + dy * dy)
      const i = (y * size + x) * 4
      if (dist > rMax) {
        d[i + 3] = 0
        continue
      }
      const sat = dist < 1e-6 ? 0 : Math.min(1, dist / rMax)
      let hue = (Math.atan2(dy, dx) * 180) / Math.PI
      if (hue < 0) hue += 360
      const { r, g, b } = hsvToRgb(hue, sat, 1)
      d[i] = r
      d[i + 1] = g
      d[i + 2] = b
      d[i + 3] = 255
    }
  }
  ctx.putImageData(img, 0, 0)
}

function drawValueStrip(ctx: CanvasRenderingContext2D, h: number, s: number, w: number, hgt: number) {
  const img = ctx.createImageData(w, hgt)
  const d = img.data
  for (let y = 0; y < hgt; y++) {
    const v = 1 - y / (hgt - 1 || 1)
    const { r, g, b } = hsvToRgb(h, s, v)
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4
      d[i] = r
      d[i + 1] = g
      d[i + 2] = b
      d[i + 3] = 255
    }
  }
  ctx.putImageData(img, 0, 0)
}

export function ColorWheelDialog({ primaryColor, secondaryColor, onApply, onClose }: ColorWheelDialogProps) {
  const [primary, setPrimary] = useState(primaryColor)
  const [secondary, setSecondary] = useState(secondaryColor)
  const [activeWell, setActiveWell] = useState<"primary" | "secondary">("primary")
  const [hsv, setHsv] = useState(() => hexToHsv(primaryColor))
  const activeWellRef = useRef<"primary" | "secondary">("primary")
  activeWellRef.current = activeWell

  const wheelRef = useRef<HTMLCanvasElement>(null)
  const valueRef = useRef<HTMLCanvasElement>(null)
  const wheelDragging = useRef(false)
  const valueDragging = useRef(false)

  const cx = WHEEL_SIZE / 2
  const cy = WHEEL_SIZE / 2
  const rMax = Math.min(cx, cy) - 2

  useEffect(() => {
    const c = wheelRef.current
    if (!c) return
    const ctx = c.getContext("2d", { willReadFrequently: true })
    if (!ctx) return
    drawSaturationWheel(ctx, WHEEL_SIZE)
  }, [])

  useEffect(() => {
    const c = valueRef.current
    if (!c) return
    const ctx = c.getContext("2d", { willReadFrequently: true })
    if (!ctx) return
    drawValueStrip(ctx, hsv.h, hsv.s, VALUE_STRIP_W, WHEEL_SIZE)
  }, [hsv.h, hsv.s])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose()
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [onClose])

  const pickWheelFromClient = useCallback(
    (clientX: number, clientY: number) => {
      const c = wheelRef.current
      if (!c) return
      const rect = c.getBoundingClientRect()
      const scaleX = WHEEL_SIZE / rect.width
      const scaleY = WHEEL_SIZE / rect.height
      const x = (clientX - rect.left) * scaleX - cx
      const y = (clientY - rect.top) * scaleY - cy
      const dist = Math.sqrt(x * x + y * y)
      const sat = dist >= rMax ? 1 : dist <= 0 ? 0 : dist / rMax
      let hue = (Math.atan2(y, x) * 180) / Math.PI
      if (hue < 0) hue += 360
      setHsv((prev) => {
        const next = { h: hue, s: sat, v: prev.v }
        const hex = hsvToHex(next.h, next.s, next.v)
        if (activeWellRef.current === "primary") setPrimary(hex)
        else setSecondary(hex)
        return next
      })
    },
    [cx, cy, rMax]
  )

  const pickValueFromClient = useCallback(
    (clientY: number) => {
      const c = valueRef.current
      if (!c) return
      const rect = c.getBoundingClientRect()
      const y = ((clientY - rect.top) / rect.height) * WHEEL_SIZE
      const v = Math.max(0, Math.min(1, 1 - y / WHEEL_SIZE))
      setHsv((prev) => {
        const next = { ...prev, v }
        const hex = hsvToHex(next.h, next.s, next.v)
        if (activeWellRef.current === "primary") setPrimary(hex)
        else setSecondary(hex)
        return next
      })
    },
    []
  )

  const onWheelPointerDown = (e: React.PointerEvent) => {
    e.preventDefault()
    wheelDragging.current = true
    ;(e.target as HTMLElement).setPointerCapture(e.pointerId)
    pickWheelFromClient(e.clientX, e.clientY)
  }

  const onWheelPointerMove = (e: React.PointerEvent) => {
    if (!wheelDragging.current) return
    pickWheelFromClient(e.clientX, e.clientY)
  }

  const onWheelPointerUp = (e: React.PointerEvent) => {
    wheelDragging.current = false
    try {
      ;(e.target as HTMLElement).releasePointerCapture(e.pointerId)
    } catch {
      /* ignore */
    }
  }

  const onValuePointerDown = (e: React.PointerEvent) => {
    e.preventDefault()
    valueDragging.current = true
    ;(e.target as HTMLElement).setPointerCapture(e.pointerId)
    pickValueFromClient(e.clientY)
  }

  const onValuePointerMove = (e: React.PointerEvent) => {
    if (!valueDragging.current) return
    pickValueFromClient(e.clientY)
  }

  const onValuePointerUp = (e: React.PointerEvent) => {
    valueDragging.current = false
    try {
      ;(e.target as HTMLElement).releasePointerCapture(e.pointerId)
    } catch {
      /* ignore */
    }
  }

  const selectWell = (well: "primary" | "secondary") => {
    setActiveWell(well)
    const hex = well === "primary" ? primary : secondary
    setHsv(hexToHsv(hex))
  }

  const swapColors = () => {
    const p = primary
    const s = secondary
    setPrimary(s)
    setSecondary(p)
    setHsv(hexToHsv(activeWell === "primary" ? s : p))
  }

  const applySwatch = (hex: string) => {
    setHsv(hexToHsv(hex))
    if (activeWell === "primary") setPrimary(hex)
    else setSecondary(hex)
  }

  const angleRad = (hsv.h * Math.PI) / 180
  const markerX = cx + Math.cos(angleRad) * rMax * hsv.s
  const markerY = cy + Math.sin(angleRad) * rMax * hsv.s

  const valueThumbY = (1 - hsv.v) * WHEEL_SIZE

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-sm"
      onClick={onClose}
      role="presentation"
    >
      <div
        className="paint-glass-window w-full max-w-lg shadow-2xl"
        role="dialog"
        aria-labelledby="color-dialog-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="paint-glass-title flex items-center justify-between px-2 py-1.5">
          <span id="color-dialog-title" className="text-sm font-bold text-neutral-800">
            Colors
          </span>
          <button
            type="button"
            onClick={onClose}
            className="flex h-6 w-6 items-center justify-center rounded text-sm font-bold text-red-600 hover:bg-red-500/15"
            aria-label="Close"
          >
            ×
          </button>
        </div>

        <div className="space-y-3 bg-[#ececec] p-4">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-2">
              <div className="relative h-10 w-10 shrink-0">
                <button
                  type="button"
                  title="Secondary color — click to edit"
                  onClick={() => selectWell("secondary")}
                  className={`absolute bottom-0 right-0 h-7 w-7 rounded-sm border border-neutral-500 shadow-sm ${
                    activeWell === "secondary" ? "ring-2 ring-blue-500 ring-offset-1" : ""
                  }`}
                  style={{ backgroundColor: secondary }}
                />
                <button
                  type="button"
                  title="Primary color — click to edit"
                  onClick={() => selectWell("primary")}
                  className={`absolute left-0 top-0 z-10 h-7 w-7 rounded-sm border border-neutral-500 shadow-sm ${
                    activeWell === "primary" ? "ring-2 ring-blue-500 ring-offset-1" : ""
                  }`}
                  style={{ backgroundColor: primary }}
                />
              </div>
              <button
                type="button"
                title="Swap colors"
                onClick={swapColors}
                className="rounded border border-neutral-400 bg-neutral-200 p-1 text-neutral-600 hover:bg-neutral-300"
              >
                <ArrowLeftRight className="h-4 w-4" />
              </button>
            </div>
            <button
              type="button"
              className="rounded border border-blue-600 bg-neutral-200 px-2 py-0.5 text-xs text-blue-800 hover:bg-neutral-300"
              disabled
              title="Coming soon"
            >
              More &gt;&gt;
            </button>
          </div>

          <div className="flex items-center justify-center gap-2">
            <div className="relative shrink-0" style={{ width: WHEEL_SIZE, height: WHEEL_SIZE }}>
              <canvas
                ref={wheelRef}
                width={WHEEL_SIZE}
                height={WHEEL_SIZE}
                className="touch-none cursor-crosshair rounded-full"
                onPointerDown={onWheelPointerDown}
                onPointerMove={onWheelPointerMove}
                onPointerUp={onWheelPointerUp}
                onPointerCancel={onWheelPointerUp}
              />
              <div
                className="pointer-events-none absolute h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow-md ring-1 ring-black/30"
                style={{ left: markerX, top: markerY }}
              />
            </div>
            <div className="relative shrink-0" style={{ width: VALUE_STRIP_W, height: WHEEL_SIZE }}>
              <canvas
                ref={valueRef}
                width={VALUE_STRIP_W}
                height={WHEEL_SIZE}
                className="touch-none cursor-ns-resize rounded-sm border border-neutral-400"
                onPointerDown={onValuePointerDown}
                onPointerMove={onValuePointerMove}
                onPointerUp={onValuePointerUp}
                onPointerCancel={onValuePointerUp}
              />
              <div
                className="pointer-events-none absolute right-0 left-0 h-0.5 -translate-y-1/2 bg-white shadow ring-1 ring-black/40"
                style={{ top: valueThumbY }}
              />
            </div>
          </div>

          <div>
            <p className="mb-1 text-xs text-neutral-500">Basic colors:</p>
            <div className="flex flex-col gap-0.5">
              <div className="flex flex-wrap gap-0.5">
                {BASIC_SWATCHES_ROW1.map((hex, idx) => (
                  <button
                    key={`r1-${idx}-${hex}`}
                    type="button"
                    className="h-4 w-4 shrink-0 border border-neutral-500 hover:border-neutral-800"
                    style={{ backgroundColor: hex }}
                    onClick={() => applySwatch(hex)}
                    title={hex}
                  />
                ))}
              </div>
              <div className="flex flex-wrap gap-0.5">
                {BASIC_SWATCHES_ROW2.map((hex, idx) => (
                  <button
                    key={`r2-${idx}-${hex}`}
                    type="button"
                    className="h-4 w-4 shrink-0 border border-neutral-500 hover:border-neutral-800"
                    style={{ backgroundColor: hex }}
                    onClick={() => applySwatch(hex)}
                    title={hex}
                  />
                ))}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap gap-2 border-t border-neutral-300 pt-3 text-xs text-neutral-600">
            <span>
              Hue {Math.round(hsv.h)}° · Sat {Math.round(hsv.s * 100)}% · Brightness {Math.round(hsv.v * 100)}%
            </span>
            <span className="ml-auto font-mono">{hsvToHex(hsv.h, hsv.s, hsv.v).toUpperCase()}</span>
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded border border-neutral-400 bg-neutral-200 px-4 py-1.5 text-sm text-neutral-800 hover:bg-neutral-300"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => onApply(primary, secondary)}
              className="rounded border border-neutral-500 bg-neutral-300 px-4 py-1.5 text-sm font-medium text-neutral-900 hover:bg-neutral-400"
            >
              OK
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

export function useColorWellDoubleOpen(onOpen: () => void) {
  const lastTapRef = useRef(0)

  const onDoubleClick = useCallback(
    (e: React.MouseEvent) => {
      e.preventDefault()
      e.stopPropagation()
      onOpen()
    },
    [onOpen]
  )

  const onPointerUp = useCallback(
    (e: React.PointerEvent) => {
      if (e.pointerType === "touch") {
        const now = Date.now()
        if (now - lastTapRef.current < 320) {
          e.preventDefault()
          e.stopPropagation()
          onOpen()
          lastTapRef.current = 0
        } else {
          lastTapRef.current = now
        }
      }
    },
    [onOpen]
  )

  return { onDoubleClick, onPointerUp }
}
