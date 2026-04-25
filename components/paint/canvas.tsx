"use client"

import { forwardRef, useEffect, useRef, useState, useCallback } from "react"
import type { PaintState, TextBlock, Tool } from "../paint-app"
import {
  drawTextBlockOnContext,
  drawTransformHandles,
  hitTransformHandle,
  measureTextBlock,
  textBlockCenter,
} from "./text-block-utils"
import type { TransformHandle } from "./text-block-utils"

type TextTransformDrag = {
  id: string
  kind: TransformHandle
  startMouse: { x: number; y: number }
  startBlock: TextBlock
  startW: number
  startH: number
}

function computeTextTransformPatch(d: TextTransformDrag, mx: number, my: number): Partial<TextBlock> {
  const tb = d.startBlock
  const { cx, cy } = textBlockCenter(tb, d.startW, d.startH)
  if (d.kind === "move") {
    return {
      x: tb.x + (mx - d.startMouse.x),
      y: tb.y + (my - d.startMouse.y),
    }
  }
  if (d.kind === "rotate") {
    const a0 = Math.atan2(d.startMouse.y - cy, d.startMouse.x - cx)
    const a1 = Math.atan2(my - cy, mx - cx)
    return { rotation: tb.rotation + (a1 - a0) }
  }
  const d0 = Math.hypot(d.startMouse.x - cx, d.startMouse.y - cy)
  const d1 = Math.hypot(mx - cx, my - cy)
  return { scale: Math.min(8, Math.max(0.15, tb.scale * (d1 / Math.max(d0, 1e-6)))) }
}

interface CanvasProps {
  state: PaintState
  width: number
  height: number
  onCursorMove: (pos: { x: number; y: number }) => void
  onSaveHistory: () => void
  onColorPick: (color: string) => void
  onZoomChange: (zoom: number) => void
  textBlocks: TextBlock[]
  selectedTextId: string | null
  onAddTextBlock: (block: TextBlock) => void
  onUpdateTextBlock: (id: string, patch: Partial<TextBlock>) => void
  onSelectTextBlock: (id: string | null) => void
  bakeTextBlocks: () => void
  textBlocksLatestRef: React.MutableRefObject<TextBlock[]>
}

export const Canvas = forwardRef<HTMLCanvasElement, CanvasProps>(
  (
    {
      state,
      width,
      height,
      onCursorMove,
      onSaveHistory,
      onColorPick,
      onZoomChange,
      textBlocks,
      selectedTextId,
      onAddTextBlock,
      onUpdateTextBlock,
      onSelectTextBlock,
      bakeTextBlocks,
      textBlocksLatestRef,
    },
    ref
  ) => {
    const stateRef = useRef(state)
    stateRef.current = state
    const canvasRef = ref as React.RefObject<HTMLCanvasElement>
    const textLayerRef = useRef<HTMLCanvasElement>(null)
    const overlayRef = useRef<HTMLCanvasElement>(null)
    const isDrawing = useRef(false)
    const lastPos = useRef({ x: 0, y: 0 })
    const startPos = useRef({ x: 0, y: 0 })
    const curvePoints = useRef<{ x: number; y: number }[]>([])
    const polygonPoints = useRef<{ x: number; y: number }[]>([])
    const [isPolygonActive, setIsPolygonActive] = useState(false)
    const airbrushInterval = useRef<NodeJS.Timeout | null>(null)

    const perfectStrokePoints = useRef<{ x: number; y: number }[]>([])
    const perfectPreStrokeSnapshot = useRef<ImageData | null>(null)
    const perfectHoldFired = useRef(false)
    /** Time of last new stroke sample (when idle ≥ PERFECT_HOLD_MS after this, snap). 0 = not enough samples yet. */
    const perfectLastStrokeSampleAt = useRef(0)
    const perfectCommittedEnd = useRef<{ x: number; y: number } | null>(null)
    const perfectStrokeColor = useRef("#000000")
    const perfectPointer = useRef({ x: 0, y: 0 })
    const perfectStrokeActive = useRef(false)
    const perfectPollRef = useRef<ReturnType<typeof setInterval> | null>(null)

    const [textEdit, setTextEdit] = useState<{ x: number; y: number } | null>(null)
    const [textBuffer, setTextBuffer] = useState("")
    const [caretOn, setCaretOn] = useState(true)
    const textInputRef = useRef<HTMLInputElement>(null)
    const prevToolRef = useRef<Tool | null>(null)
    const textEditRef = useRef(textEdit)
    const textBufferRef = useRef(textBuffer)
    textEditRef.current = textEdit
    textBufferRef.current = textBuffer

    const transformDragRef = useRef<TextTransformDrag | null>(null)
    const onUpdateTextBlockRef = useRef(onUpdateTextBlock)
    onUpdateTextBlockRef.current = onUpdateTextBlock
    const selectedTextIdRef = useRef(selectedTextId)
    selectedTextIdRef.current = selectedTextId

    const clearTextOverlay = useCallback(() => {
      const overlay = overlayRef.current
      if (!overlay) return
      const octx = overlay.getContext("2d")
      if (!octx) return
      octx.clearRect(0, 0, overlay.width, overlay.height)
    }, [])

    const finalizeTextSession = useCallback(
      (commit: boolean) => {
        const edit = textEditRef.current
        const buf = textBufferRef.current
        if (commit && edit && buf.trim()) {
          const s = stateRef.current
          const id =
            typeof crypto !== "undefined" && crypto.randomUUID
              ? crypto.randomUUID()
              : `tb-${Date.now()}-${Math.random().toString(16).slice(2)}`
          onAddTextBlock({
            id,
            x: edit.x,
            y: edit.y,
            text: buf.trim(),
            fontFamily: s.textFontFamily,
            fontSize: s.textFontSize,
            color: s.primaryColor,
            rotation: 0,
            scale: 1,
          })
        }
        clearTextOverlay()
        setTextEdit(null)
        setTextBuffer("")
      },
      [onAddTextBlock, clearTextOverlay]
    )

    const clearPerfectPoll = useCallback(() => {
      if (perfectPollRef.current) {
        clearInterval(perfectPollRef.current)
        perfectPollRef.current = null
      }
      perfectStrokeActive.current = false
    }, [])

    const drawTextTransformHandlesIfNeeded = (octx: CanvasRenderingContext2D) => {
      const main = canvasRef.current
      const mctx = main?.getContext("2d")
      if (!mctx) return
      if (stateRef.current.tool !== "text") return
      if (textEditRef.current) return
      const id = selectedTextIdRef.current
      if (!id) return
      const tb = textBlocksLatestRef.current.find((t) => t.id === id)
      if (!tb) return
      const { w, h } = measureTextBlock(mctx, tb)
      drawTransformHandles(octx, tb, w, h)
    }

    const paintPerfectChargeAndMaybeSnap = useCallback(
      (ctx: CanvasRenderingContext2D, coords: { x: number; y: number }) => {
        if (perfectHoldFired.current) return
        const overlay = overlayRef.current
        if (!overlay) return
        const octx = overlay.getContext("2d")
        if (!octx) return

        const lw = stateRef.current.brushSize
        const pts = perfectStrokePoints.current
        const sampleAt = perfectLastStrokeSampleAt.current
        const idleMs = sampleAt > 0 ? Date.now() - sampleAt : 0

        octx.clearRect(0, 0, overlay.width, overlay.height)
        if (pts.length >= 2 && sampleAt > 0) {
          const t = Math.min(1, idleMs / PERFECT_HOLD_MS)
          octx.strokeStyle = "rgba(99, 102, 241, 0.9)"
          octx.lineWidth = 2
          octx.beginPath()
          octx.arc(coords.x, coords.y, 16, -Math.PI / 2, -Math.PI / 2 + t * Math.PI * 2)
          octx.stroke()
        }

        if (pts.length >= 2 && sampleAt > 0 && idleMs >= PERFECT_HOLD_MS) {
          perfectHoldFired.current = true
          if (perfectPollRef.current) {
            clearInterval(perfectPollRef.current)
            perfectPollRef.current = null
          }
          octx.clearRect(0, 0, overlay.width, overlay.height)
          const snap = perfectPreStrokeSnapshot.current
          if (snap) ctx.putImageData(snap, 0, 0)
          const shape = classifyPerfectShape(pts)
          if (shape) {
            drawPerfectShape(ctx, shape, perfectStrokeColor.current, lw)
          }
        }
        drawTextTransformHandlesIfNeeded(octx)
      },
      []
    )

    // Initialize canvas with white background
    useEffect(() => {
      const canvas = canvasRef.current
      if (!canvas) return
      const ctx = canvas.getContext("2d")
      if (!ctx) return

      setTextEdit(null)
      setTextBuffer("")
      clearTextOverlay()

      ctx.fillStyle = "#ffffff"
      ctx.fillRect(0, 0, canvas.width, canvas.height)
      onSaveHistory()
    }, [width, height, clearTextOverlay, onSaveHistory])

    useEffect(() => {
      const prev = prevToolRef.current
      prevToolRef.current = state.tool
      if (prev === "text" && state.tool !== "text") {
        finalizeTextSession(true)
      }
    }, [state.tool, finalizeTextSession])

    useEffect(() => {
      if (textEdit) setCaretOn(true)
    }, [textEdit, textBuffer])

    useEffect(() => {
      if (!textEdit) return
      const id = setInterval(() => setCaretOn((c) => !c), 530)
      return () => clearInterval(id)
    }, [textEdit])

    useEffect(() => {
      const overlay = overlayRef.current
      const canvas = canvasRef.current
      if (!overlay || !canvas) return
      const octx = overlay.getContext("2d")
      const mctx = canvas.getContext("2d")
      if (!octx || !mctx) return
      octx.clearRect(0, 0, overlay.width, overlay.height)
      if (textEdit) {
        const s = stateRef.current
        octx.font = `${s.textFontSize}px ${s.textFontFamily}`
        octx.fillStyle = s.primaryColor
        const baseline = textEdit.y + s.textFontSize
        octx.fillText(textBuffer, textEdit.x, baseline)
        if (caretOn) {
          const cw = textBuffer.length ? octx.measureText(textBuffer).width : 0
          const caretX = textEdit.x + cw + 0.5
          octx.beginPath()
          octx.strokeStyle = s.primaryColor
          octx.lineWidth = 1
          octx.moveTo(caretX, textEdit.y)
          octx.lineTo(caretX, textEdit.y + s.textFontSize)
          octx.stroke()
        }
        return
      }
      drawTextTransformHandlesIfNeeded(octx)
    }, [
      textEdit,
      textBuffer,
      caretOn,
      state.tool,
      state.textFontFamily,
      state.textFontSize,
      state.primaryColor,
      selectedTextId,
      textBlocks,
    ])

    useEffect(() => {
      const tl = textLayerRef.current
      const canvas = canvasRef.current
      if (!tl || !canvas) return
      const tctx = tl.getContext("2d")
      if (!tctx) return
      tctx.clearRect(0, 0, tl.width, tl.height)
      for (const tb of textBlocks) {
        drawTextBlockOnContext(tctx, tb)
      }
    }, [textBlocks, width, height])

    const getCanvasCoordsFromClient = useCallback(
      (clientX: number, clientY: number) => {
        const canvas = canvasRef.current
        if (!canvas) return { x: 0, y: 0 }
        const rect = canvas.getBoundingClientRect()
        return {
          x: Math.floor((clientX - rect.left) / state.zoom),
          y: Math.floor((clientY - rect.top) / state.zoom),
        }
      },
      [state.zoom]
    )

    const getCanvasCoords = useCallback(
      (e: React.MouseEvent) => getCanvasCoordsFromClient(e.clientX, e.clientY),
      [getCanvasCoordsFromClient]
    )

    const drawLine = useCallback(
      (ctx: CanvasRenderingContext2D, x1: number, y1: number, x2: number, y2: number, color: string, size: number) => {
        ctx.strokeStyle = color
        ctx.lineWidth = size
        ctx.lineCap = "round"
        ctx.lineJoin = "round"
        ctx.beginPath()
        ctx.moveTo(x1, y1)
        ctx.lineTo(x2, y2)
        ctx.stroke()
      },
      []
    )

    const floodFill = useCallback((ctx: CanvasRenderingContext2D, startX: number, startY: number, fillColor: string) => {
      const imageData = ctx.getImageData(0, 0, ctx.canvas.width, ctx.canvas.height)
      const data = imageData.data
      const width = imageData.width
      const height = imageData.height

      const getPixelIndex = (x: number, y: number) => (y * width + x) * 4

      const startIndex = getPixelIndex(startX, startY)
      const startR = data[startIndex]
      const startG = data[startIndex + 1]
      const startB = data[startIndex + 2]
      const startA = data[startIndex + 3]

      const fillColorRgb = hexToRgb(fillColor)
      if (!fillColorRgb) return

      if (
        startR === fillColorRgb.r &&
        startG === fillColorRgb.g &&
        startB === fillColorRgb.b
      ) {
        return
      }

      const stack: [number, number][] = [[startX, startY]]
      const visited = new Set<number>()

      while (stack.length > 0) {
        const [x, y] = stack.pop()!
        const index = getPixelIndex(x, y)

        if (visited.has(index)) continue
        if (x < 0 || x >= width || y < 0 || y >= height) continue

        const r = data[index]
        const g = data[index + 1]
        const b = data[index + 2]
        const a = data[index + 3]

        if (
          Math.abs(r - startR) > 10 ||
          Math.abs(g - startG) > 10 ||
          Math.abs(b - startB) > 10 ||
          Math.abs(a - startA) > 10
        ) {
          continue
        }

        visited.add(index)
        data[index] = fillColorRgb.r
        data[index + 1] = fillColorRgb.g
        data[index + 2] = fillColorRgb.b
        data[index + 3] = 255

        stack.push([x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1])
      }

      ctx.putImageData(imageData, 0, 0)
    }, [])

    const sprayPaint = useCallback(
      (ctx: CanvasRenderingContext2D, x: number, y: number, color: string, size: number) => {
        const density = size * 2
        ctx.fillStyle = color
        for (let i = 0; i < density; i++) {
          const angle = Math.random() * Math.PI * 2
          const radius = Math.random() * size * 2
          const px = x + Math.cos(angle) * radius
          const py = y + Math.sin(angle) * radius
          ctx.fillRect(px, py, 1, 1)
        }
      },
      []
    )

    const drawShapePreview = useCallback(
      (tool: Tool, startX: number, startY: number, endX: number, endY: number) => {
        const overlay = overlayRef.current
        if (!overlay) return
        const ctx = overlay.getContext("2d")
        if (!ctx) return

        ctx.clearRect(0, 0, overlay.width, overlay.height)
        ctx.strokeStyle = state.primaryColor
        ctx.lineWidth = state.brushSize
        ctx.setLineDash([])

        const x = Math.min(startX, endX)
        const y = Math.min(startY, endY)
        const w = Math.abs(endX - startX)
        const h = Math.abs(endY - startY)

        switch (tool) {
          case "line":
            ctx.beginPath()
            ctx.moveTo(startX, startY)
            ctx.lineTo(endX, endY)
            ctx.stroke()
            break
          case "rectangle":
            ctx.strokeRect(x, y, w, h)
            break
          case "ellipse":
            ctx.beginPath()
            ctx.ellipse(x + w / 2, y + h / 2, w / 2, h / 2, 0, 0, Math.PI * 2)
            ctx.stroke()
            break
          case "rounded-rect":
            const radius = Math.min(20, w / 4, h / 4)
            ctx.beginPath()
            ctx.roundRect(x, y, w, h, radius)
            ctx.stroke()
            break
          case "select-rect":
            ctx.strokeStyle = "#000000"
            ctx.setLineDash([4, 4])
            ctx.strokeRect(x, y, w, h)
            break
        }
        drawTextTransformHandlesIfNeeded(ctx)
      },
      [state.primaryColor, state.brushSize]
    )

    const handleMouseDown = useCallback(
      (e: React.MouseEvent) => {
        const coords = getCanvasCoords(e)
        const canvas = canvasRef.current
        if (!canvas) return
        const ctx = canvas.getContext("2d")
        if (!ctx) return

        const color = e.button === 2 ? state.secondaryColor : state.primaryColor

        if (state.tool !== "text" && state.tool !== "magnifier" && state.tool !== "color-picker") {
          bakeTextBlocks()
        }

        if (state.tool === "magnifier") {
          if (e.button === 2) {
            onZoomChange(Math.max(0.25, state.zoom / 2))
          } else {
            onZoomChange(Math.min(8, state.zoom * 2))
          }
          return
        }

        if (state.tool === "color-picker") {
          const imageData = ctx.getImageData(coords.x, coords.y, 1, 1)
          const [r, g, b] = imageData.data
          onColorPick(rgbToHex(r, g, b))
          return
        }

        if (state.tool === "fill") {
          floodFill(ctx, coords.x, coords.y, color)
          onSaveHistory()
          return
        }

        if (state.tool === "text") {
          if (e.button !== 0) return
          finalizeTextSession(true)

          const blocks = textBlocksLatestRef.current
          for (let i = blocks.length - 1; i >= 0; i--) {
            const tb = blocks[i]!
            const { w: tw, h: th } = measureTextBlock(ctx, tb)
            const hit = hitTransformHandle(coords.x, coords.y, tb, tw, th)
            if (hit) {
              onSelectTextBlock(tb.id)
              const drag: TextTransformDrag = {
                id: tb.id,
                kind: hit,
                startMouse: coords,
                startBlock: { ...tb },
                startW: tw,
                startH: th,
              }
              transformDragRef.current = drag
              const onMove = (ev: MouseEvent) => {
                if (!transformDragRef.current) return
                const p = getCanvasCoordsFromClient(ev.clientX, ev.clientY)
                const patch = computeTextTransformPatch(transformDragRef.current, p.x, p.y)
                onUpdateTextBlockRef.current(transformDragRef.current.id, patch)
              }
              const onUp = () => {
                transformDragRef.current = null
                window.removeEventListener("mousemove", onMove)
                window.removeEventListener("mouseup", onUp)
              }
              window.addEventListener("mousemove", onMove)
              window.addEventListener("mouseup", onUp)
              return
            }
          }

          onSelectTextBlock(null)
          setTextEdit({ x: coords.x, y: coords.y })
          setTextBuffer("")
          requestAnimationFrame(() => textInputRef.current?.focus())
          return
        }

        if (state.tool === "polygon") {
          if (!isPolygonActive) {
            setIsPolygonActive(true)
            polygonPoints.current = [coords]
          } else {
            polygonPoints.current.push(coords)
          }
          return
        }

        isDrawing.current = true
        lastPos.current = coords
        startPos.current = coords

        if (state.tool === "airbrush") {
          airbrushInterval.current = setInterval(() => {
            if (isDrawing.current) {
              sprayPaint(ctx, lastPos.current.x, lastPos.current.y, color, state.brushSize)
            }
          }, 50)
        }

        if (state.tool === "pencil" || state.tool === "brush") {
          ctx.fillStyle = color
          ctx.beginPath()
          ctx.arc(coords.x, coords.y, state.brushSize / 2, 0, Math.PI * 2)
          ctx.fill()
        }

        if (state.tool === "perfect") {
          clearPerfectPoll()
          const overlay = overlayRef.current
          const octx = overlay?.getContext("2d")
          if (overlay && octx) octx.clearRect(0, 0, overlay.width, overlay.height)
          perfectStrokePoints.current = [coords]
          perfectPreStrokeSnapshot.current = ctx.getImageData(0, 0, canvas.width, canvas.height)
          perfectHoldFired.current = false
          perfectLastStrokeSampleAt.current = 0
          perfectCommittedEnd.current = null
          perfectStrokeColor.current = color
          perfectPointer.current = coords
          perfectStrokeActive.current = true
          perfectPollRef.current = setInterval(() => {
            if (!perfectStrokeActive.current || perfectHoldFired.current) return
            const c = canvasRef.current
            const xctx = c?.getContext("2d")
            if (!c || !xctx) return
            paintPerfectChargeAndMaybeSnap(xctx, perfectPointer.current)
          }, 50)
          ctx.fillStyle = color
          const r = Math.max(0.5, state.brushSize / 2)
          ctx.beginPath()
          ctx.arc(coords.x, coords.y, r, 0, Math.PI * 2)
          ctx.fill()
        }

        if (state.tool === "eraser") {
          ctx.fillStyle = state.secondaryColor
          ctx.fillRect(coords.x - state.brushSize, coords.y - state.brushSize, state.brushSize * 2, state.brushSize * 2)
        }
      },
      [
        state,
        getCanvasCoords,
        floodFill,
        sprayPaint,
        onColorPick,
        onSaveHistory,
        finalizeTextSession,
        onZoomChange,
        isPolygonActive,
        clearPerfectPoll,
        paintPerfectChargeAndMaybeSnap,
        bakeTextBlocks,
        getCanvasCoordsFromClient,
        onSelectTextBlock,
      ]
    )

    const handleMouseMove = useCallback(
      (e: React.MouseEvent) => {
        const coords = getCanvasCoords(e)
        onCursorMove(coords)

        if (!isDrawing.current) return

        const canvas = canvasRef.current
        if (!canvas) return
        const ctx = canvas.getContext("2d")
        if (!ctx) return

        const color = e.buttons === 2 ? state.secondaryColor : state.primaryColor

        switch (state.tool) {
          case "pencil":
            drawLine(ctx, lastPos.current.x, lastPos.current.y, coords.x, coords.y, color, 1)
            lastPos.current = coords
            break
          case "brush":
            drawLine(ctx, lastPos.current.x, lastPos.current.y, coords.x, coords.y, color, state.brushSize)
            lastPos.current = coords
            break
          case "eraser":
            ctx.fillStyle = state.secondaryColor
            ctx.fillRect(coords.x - state.brushSize, coords.y - state.brushSize, state.brushSize * 2, state.brushSize * 2)
            lastPos.current = coords
            break
          case "airbrush":
            lastPos.current = coords
            break
          case "perfect": {
            perfectPointer.current = coords
            if (perfectHoldFired.current) break

            const lw = state.brushSize
            const pts = perfectStrokePoints.current
            const lastRec = pts[pts.length - 1]
            const moved = Math.hypot(coords.x - lastRec.x, coords.y - lastRec.y) >= 2

            if (moved) {
              pts.push(coords)
              perfectLastStrokeSampleAt.current = Date.now()
              ctx.strokeStyle = color
              ctx.lineWidth = lw
              ctx.lineCap = "round"
              ctx.lineJoin = "round"
              const n = pts.length
              if (n === 2) {
                const p0 = pts[0]!
                const p1 = pts[1]!
                const mx = (p0.x + p1.x) / 2
                const my = (p0.y + p1.y) / 2
                ctx.beginPath()
                ctx.moveTo(p0.x, p0.y)
                ctx.quadraticCurveTo(p0.x, p0.y, mx, my)
                ctx.stroke()
                perfectCommittedEnd.current = { x: mx, y: my }
              } else if (n > 2) {
                const pr = pts[n - 2]!
                const curr = pts[n - 1]!
                const mx = (pr.x + curr.x) / 2
                const my = (pr.y + curr.y) / 2
                const ce = perfectCommittedEnd.current
                if (ce) {
                  ctx.beginPath()
                  ctx.moveTo(ce.x, ce.y)
                  ctx.quadraticCurveTo(pr.x, pr.y, mx, my)
                  ctx.stroke()
                  perfectCommittedEnd.current = { x: mx, y: my }
                }
              }
            }

            paintPerfectChargeAndMaybeSnap(ctx, coords)
            break
          }
          case "line":
          case "rectangle":
          case "ellipse":
          case "rounded-rect":
          case "select-rect":
            drawShapePreview(state.tool, startPos.current.x, startPos.current.y, coords.x, coords.y)
            break
        }
      },
      [state, getCanvasCoords, onCursorMove, drawLine, drawShapePreview, paintPerfectChargeAndMaybeSnap]
    )

    const handleMouseUp = useCallback(
      (e: React.MouseEvent) => {
        if (!isDrawing.current) return
        isDrawing.current = false
        clearPerfectPoll()

        if (airbrushInterval.current) {
          clearInterval(airbrushInterval.current)
          airbrushInterval.current = null
        }

        const canvas = canvasRef.current
        const overlay = overlayRef.current
        if (!canvas || !overlay) return
        const ctx = canvas.getContext("2d")
        const overlayCtx = overlay.getContext("2d")
        if (!ctx || !overlayCtx) return

        const coords = getCanvasCoords(e)
        const color =
          state.tool === "perfect"
            ? perfectStrokeColor.current
            : e.button === 2
              ? state.secondaryColor
              : state.primaryColor

        if (state.tool === "perfect" && !perfectHoldFired.current) {
          const ce = perfectCommittedEnd.current
          const pts = perfectStrokePoints.current
          if (ce && pts.length >= 2) {
            const lastPt = pts[pts.length - 1]!
            ctx.strokeStyle = color
            ctx.lineWidth = state.brushSize
            ctx.lineCap = "round"
            ctx.lineJoin = "round"
            ctx.beginPath()
            ctx.moveTo(ce.x, ce.y)
            ctx.quadraticCurveTo(lastPt.x, lastPt.y, coords.x, coords.y)
            ctx.stroke()
          }
        }

        ctx.strokeStyle = color
        ctx.lineWidth = state.brushSize
        ctx.lineCap = "round"

        const x = Math.min(startPos.current.x, coords.x)
        const y = Math.min(startPos.current.y, coords.y)
        const w = Math.abs(coords.x - startPos.current.x)
        const h = Math.abs(coords.y - startPos.current.y)

        switch (state.tool) {
          case "line":
            ctx.beginPath()
            ctx.moveTo(startPos.current.x, startPos.current.y)
            ctx.lineTo(coords.x, coords.y)
            ctx.stroke()
            break
          case "curve":
            curvePoints.current.push(coords)
            if (curvePoints.current.length >= 2) {
              ctx.beginPath()
              ctx.moveTo(curvePoints.current[0].x, curvePoints.current[0].y)
              if (curvePoints.current.length === 2) {
                ctx.lineTo(curvePoints.current[1].x, curvePoints.current[1].y)
              } else {
                ctx.quadraticCurveTo(
                  curvePoints.current[1].x,
                  curvePoints.current[1].y,
                  curvePoints.current[2]?.x || coords.x,
                  curvePoints.current[2]?.y || coords.y
                )
              }
              ctx.stroke()
              if (curvePoints.current.length >= 3) {
                curvePoints.current = []
              }
            }
            break
          case "rectangle":
            ctx.strokeRect(x, y, w, h)
            break
          case "ellipse":
            ctx.beginPath()
            ctx.ellipse(x + w / 2, y + h / 2, w / 2, h / 2, 0, 0, Math.PI * 2)
            ctx.stroke()
            break
          case "rounded-rect":
            const radius = Math.min(20, w / 4, h / 4)
            ctx.beginPath()
            ctx.roundRect(x, y, w, h, radius)
            ctx.stroke()
            break
        }

        overlayCtx.clearRect(0, 0, overlay.width, overlay.height)
        drawTextTransformHandlesIfNeeded(overlayCtx)
        onSaveHistory()
      },
      [state, getCanvasCoords, onSaveHistory]
    )

    const handleDoubleClick = useCallback(() => {
      if (state.tool === "polygon" && isPolygonActive && polygonPoints.current.length >= 3) {
        const canvas = canvasRef.current
        if (!canvas) return
        const ctx = canvas.getContext("2d")
        if (!ctx) return

        ctx.strokeStyle = state.primaryColor
        ctx.lineWidth = state.brushSize
        ctx.beginPath()
        ctx.moveTo(polygonPoints.current[0].x, polygonPoints.current[0].y)
        for (let i = 1; i < polygonPoints.current.length; i++) {
          ctx.lineTo(polygonPoints.current[i].x, polygonPoints.current[i].y)
        }
        ctx.closePath()
        ctx.stroke()

        polygonPoints.current = []
        setIsPolygonActive(false)
        onSaveHistory()
      }
    }, [state, isPolygonActive, onSaveHistory])

    const handleContextMenu = useCallback((e: React.MouseEvent) => {
      e.preventDefault()
    }, [])

    const getCursor = useCallback(() => {
      switch (state.tool) {
        case "pencil":
        case "brush":
        case "perfect":
          return "crosshair"
        case "eraser":
          return "cell"
        case "fill":
          return "cell"
        case "color-picker":
          return "crosshair"
        case "magnifier":
          return "zoom-in"
        case "text":
          return "text"
        default:
          return "crosshair"
      }
    }, [state.tool])

    return (
      <div className="relative" style={{ width: width * state.zoom, height: height * state.zoom }}>
        <input
          ref={textInputRef}
          type="text"
          value={textBuffer}
          onChange={(e) => setTextBuffer(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault()
              finalizeTextSession(true)
            } else if (e.key === "Escape") {
              e.preventDefault()
              finalizeTextSession(false)
            }
          }}
          className="fixed m-0 h-px w-px overflow-hidden border-0 p-0 opacity-0"
          style={{ left: -4096, top: 0 }}
          tabIndex={-1}
          aria-hidden
        />
        <canvas
          ref={canvasRef as React.RefObject<HTMLCanvasElement>}
          width={width}
          height={height}
          style={{
            width: width * state.zoom,
            height: height * state.zoom,
            imageRendering: state.zoom > 1 ? "pixelated" : "auto",
            cursor: getCursor(),
          }}
          className="bg-white"
          onMouseDown={handleMouseDown}
          onMouseMove={handleMouseMove}
          onMouseUp={handleMouseUp}
          onMouseLeave={handleMouseUp}
          onDoubleClick={handleDoubleClick}
          onContextMenu={handleContextMenu}
        />
        <canvas
          ref={textLayerRef}
          width={width}
          height={height}
          style={{
            width: width * state.zoom,
            height: height * state.zoom,
            imageRendering: state.zoom > 1 ? "pixelated" : "auto",
          }}
          className="pointer-events-none absolute left-0 top-0"
        />
        <canvas
          ref={overlayRef}
          width={width}
          height={height}
          style={{
            width: width * state.zoom,
            height: height * state.zoom,
            imageRendering: state.zoom > 1 ? "pixelated" : "auto",
          }}
          className="absolute top-0 left-0 pointer-events-none"
        />
      </div>
    )
  }
)

Canvas.displayName = "Canvas"

const PERFECT_HOLD_MS = 3000

type PerfectShape =
  | { type: "line"; p0: { x: number; y: number }; p1: { x: number; y: number } }
  | { type: "rect"; x: number; y: number; w: number; h: number }
  | { type: "ellipse"; x: number; y: number; w: number; h: number }
  | { type: "curve"; p0: { x: number; y: number }; p1: { x: number; y: number }; ctrl: { x: number; y: number } }

function distPt(a: { x: number; y: number }, b: { x: number; y: number }) {
  return Math.hypot(a.x - b.x, a.y - b.y)
}

function pointLineDistance(
  p: { x: number; y: number },
  a: { x: number; y: number },
  b: { x: number; y: number }
) {
  const l2 = distPt(a, b) ** 2
  if (l2 < 1) return distPt(p, a)
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * (b.x - a.x) + (p.y - a.y) * (b.y - a.y)) / l2))
  const proj = { x: a.x + t * (b.x - a.x), y: a.y + t * (b.y - a.y) }
  return distPt(p, proj)
}

/** Min distance from p to the axis-aligned rectangle border (inside = distance to nearest edge). */
function distPointToAabbPerimeter(
  p: { x: number; y: number },
  minX: number,
  minY: number,
  maxX: number,
  maxY: number
): number {
  const { x, y } = p
  const dx = x < minX ? minX - x : x > maxX ? x - maxX : 0
  const dy = y < minY ? minY - y : y > maxY ? y - maxY : 0
  if (dx !== 0 || dy !== 0) return Math.hypot(dx, dy)
  return Math.min(x - minX, maxX - x, y - minY, maxY - y)
}

function meanDistToAabbPerimeter(
  points: { x: number; y: number }[],
  minX: number,
  minY: number,
  maxX: number,
  maxY: number
): number {
  let s = 0
  for (const p of points) s += distPointToAabbPerimeter(p, minX, minY, maxX, maxY)
  return s / points.length
}

/** Fraction of stroke segments nearly horizontal or vertical (mod π). */
function axisAlignedSegmentFraction(points: { x: number; y: number }[]): number {
  const degTol = 14
  let aligned = 0
  let total = 0
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1]!
    const b = points[i]!
    const dx = b.x - a.x
    const dy = b.y - a.y
    const len2 = dx * dx + dy * dy
    if (len2 < 2) continue
    total++
    const ang = (Math.abs(Math.atan2(dy, dx)) * 180) / Math.PI
    const nearH = ang <= degTol || ang >= 180 - degTol
    const nearV = Math.abs(ang - 90) <= degTol
    if (nearH || nearV) aligned++
  }
  return total > 0 ? aligned / total : 0
}

/**
 * Normalized angular histogram unevenness from bbox center.
 * Circles/ellipses: fairly even across angles. Rectangles: gaps / spikes → higher score.
 */
function angularSpreadScore(points: { x: number; y: number }[], cx: number, cy: number): number {
  const bins = 20
  const h = new Array(bins).fill(0)
  for (const p of points) {
    let ang = Math.atan2(p.y - cy, p.x - cx)
    if (ang < 0) ang += 2 * Math.PI
    const idx = Math.min(bins - 1, Math.floor((ang / (2 * Math.PI)) * bins))
    h[idx]!++
  }
  const mean = points.length / bins
  const variance = h.reduce((s, c) => s + (c - mean) ** 2, 0) / bins
  return Math.sqrt(variance) / (mean + 1e-6)
}

function classifyPerfectShape(points: { x: number; y: number }[]): PerfectShape | null {
  if (points.length < 2) return null
  const p0 = points[0]!
  const pn = points[points.length - 1]!
  const chord = distPt(p0, pn)
  let pathLen = 0
  for (let i = 1; i < points.length; i++) pathLen += distPt(points[i - 1]!, points[i]!)

  let minX = Infinity,
    maxX = -Infinity,
    minY = Infinity,
    maxY = -Infinity
  for (const p of points) {
    minX = Math.min(minX, p.x)
    maxX = Math.max(maxX, p.x)
    minY = Math.min(minY, p.y)
    maxY = Math.max(maxY, p.y)
  }
  const w = maxX - minX
  const h = maxY - minY
  const scale = Math.max(w, h, 1)

  const straight = chord > 4 && pathLen / chord < 1.2
  const closeTh = Math.max(14, 0.07 * Math.max(w, h, 40))
  const closed = distPt(p0, pn) < closeTh

  if (straight) {
    return { type: "line", p0, p1: pn }
  }

  if (closed && w > 3 && h > 3) {
    const cx = (minX + maxX) / 2
    const cy = (minY + maxY) / 2
    const meanBorder = meanDistToAabbPerimeter(points, minX, minY, maxX, maxY)
    const hugEdges = meanBorder < 0.045 * scale
    const axisFrac = axisAlignedSegmentFraction(points)
    const angScore = angularSpreadScore(points, cx, cy)

    // Default closed shapes to a rectangle unless the sample looks like a smooth loop (even angle use, not hugging bbox edges, few axis segments).
    const ellipseLike = !hugEdges && axisFrac < 0.38 && angScore < 0.36
    if (ellipseLike) {
      return { type: "ellipse", x: minX, y: minY, w, h }
    }
    return { type: "rect", x: minX, y: minY, w: Math.max(w, 1), h: Math.max(h, 1) }
  }

  let maxD = 0
  let ctrl = points[Math.floor(points.length / 2)]!
  for (const p of points) {
    const d = pointLineDistance(p, p0, pn)
    if (d > maxD) {
      maxD = d
      ctrl = p
    }
  }
  if (maxD < 6 && chord > 4) {
    return { type: "line", p0, p1: pn }
  }
  return { type: "curve", p0, p1: pn, ctrl }
}

function drawPerfectShape(ctx: CanvasRenderingContext2D, shape: PerfectShape, color: string, lineWidth: number) {
  ctx.strokeStyle = color
  ctx.lineWidth = lineWidth
  ctx.lineCap = "round"
  ctx.lineJoin = "round"
  ctx.beginPath()
  switch (shape.type) {
    case "line":
      ctx.moveTo(shape.p0.x, shape.p0.y)
      ctx.lineTo(shape.p1.x, shape.p1.y)
      break
    case "rect":
      ctx.strokeRect(shape.x, shape.y, Math.max(shape.w, 1), Math.max(shape.h, 1))
      break
    case "ellipse": {
      const cx = shape.x + shape.w / 2
      const cy = shape.y + shape.h / 2
      const rx = Math.max(shape.w / 2, 0.5)
      const ry = Math.max(shape.h / 2, 0.5)
      ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2)
      break
    }
    case "curve":
      ctx.moveTo(shape.p0.x, shape.p0.y)
      ctx.quadraticCurveTo(shape.ctrl.x, shape.ctrl.y, shape.p1.x, shape.p1.y)
      break
  }
  ctx.stroke()
}

function hexToRgb(hex: string) {
  const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex)
  return result
    ? {
        r: parseInt(result[1], 16),
        g: parseInt(result[2], 16),
        b: parseInt(result[3], 16),
      }
    : null
}

function rgbToHex(r: number, g: number, b: number) {
  return "#" + [r, g, b].map((x) => x.toString(16).padStart(2, "0")).join("")
}
