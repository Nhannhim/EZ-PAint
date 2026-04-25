"use client"

import { useState, useRef, useEffect, useCallback } from "react"
import { Panel, PanelGroup, PanelResizeHandle, type ImperativePanelHandle } from "react-resizable-panels"
import { Toolbar } from "./paint/toolbar"
import { ColorPalette } from "./paint/color-palette"
import { Canvas } from "./paint/canvas"
import { MenuBar } from "./paint/menu-bar"
import { StatusBar } from "./paint/status-bar"
import { BrushOptions } from "./paint/brush-options"
import { ColorWheelDialog } from "./paint/color-wheel-dialog"
import { AiChatStripControls, AiPluginsPanel, type AiSideTab } from "./paint/ai-chat-panel"
import { AiImagePromptBar } from "./paint/ai-image-prompt-bar"
import { drawTextBlockOnContext } from "./paint/text-block-utils"
import { X } from "lucide-react"

export type Tool =
  | "select-rect"
  | "select-free"
  | "eraser"
  | "fill"
  | "color-picker"
  | "magnifier"
  | "pencil"
  | "brush"
  | "perfect"
  | "airbrush"
  | "text"
  | "line"
  | "curve"
  | "rectangle"
  | "polygon"
  | "ellipse"
  | "rounded-rect"

export interface PaintState {
  tool: Tool
  primaryColor: string
  secondaryColor: string
  brushSize: number
  zoom: number
  textFontFamily: string
  textFontSize: number
}

/** Committed text on the canvas until baked to pixels (move / scale / rotate freely). */
export interface TextBlock {
  id: string
  x: number
  y: number
  text: string
  fontFamily: string
  fontSize: number
  color: string
  rotation: number
  scale: number
}

export function PaintApp() {
  const [state, setState] = useState<PaintState>({
    tool: "pencil",
    primaryColor: "#000000",
    secondaryColor: "#ffffff",
    brushSize: 2,
    zoom: 1,
    textFontFamily: "Arial",
    textFontSize: 16,
  })
  const [cursorPos, setCursorPos] = useState({ x: 0, y: 0 })
  const [canvasSize, setCanvasSize] = useState({ width: 800, height: 600 })
  const [showColorDialog, setShowColorDialog] = useState(false)
  const [textBlocks, setTextBlocks] = useState<TextBlock[]>([])
  const [selectedTextId, setSelectedTextId] = useState<string | null>(null)
  const textBlocksRef = useRef<TextBlock[]>([])
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const aiPanelRef = useRef<ImperativePanelHandle>(null)
  const [aiPanelOpen, setAiPanelOpen] = useState(true)
  const [aiSideTab, setAiSideTab] = useState<AiSideTab>("prompt")
  const historyRef = useRef<ImageData[]>([])
  const historyIndexRef = useRef(-1)

  useEffect(() => {
    textBlocksRef.current = textBlocks
  }, [textBlocks])

  useEffect(() => {
    textBlocksRef.current = []
    setTextBlocks([])
    setSelectedTextId(null)
  }, [canvasSize.width, canvasSize.height])

  const bakeTextBlocks = useCallback(() => {
    const list = textBlocksRef.current
    if (list.length === 0) return
    const canvas = canvasRef.current
    const ctx = canvas?.getContext("2d")
    if (!ctx) return
    for (const tb of list) {
      drawTextBlockOnContext(ctx, tb)
    }
    textBlocksRef.current = []
    setTextBlocks([])
    setSelectedTextId(null)
  }, [])

  const onAddTextBlock = useCallback((block: TextBlock) => {
    textBlocksRef.current = [...textBlocksRef.current, block]
    setTextBlocks([...textBlocksRef.current])
    setSelectedTextId(block.id)
  }, [])

  const onUpdateTextBlock = useCallback((id: string, patch: Partial<TextBlock>) => {
    textBlocksRef.current = textBlocksRef.current.map((t) => (t.id === id ? { ...t, ...patch } : t))
    setTextBlocks([...textBlocksRef.current])
  }, [])

  const toggleAiPanel = useCallback(() => {
    const p = aiPanelRef.current
    if (!p) return
    if (p.isCollapsed()) p.expand(24)
    else p.collapse()
  }, [])

  const saveToHistory = useCallback(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext("2d")
    if (!ctx) return

    const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height)
    historyRef.current = historyRef.current.slice(0, historyIndexRef.current + 1)
    historyRef.current.push(imageData)
    historyIndexRef.current = historyRef.current.length - 1

    if (historyRef.current.length > 50) {
      historyRef.current.shift()
      historyIndexRef.current--
    }
  }, [])

  const prevAppToolRef = useRef(state.tool)
  useEffect(() => {
    const prev = prevAppToolRef.current
    prevAppToolRef.current = state.tool
    if (prev === "text" && state.tool !== "text") {
      bakeTextBlocks()
      saveToHistory()
    }
  }, [state.tool, bakeTextBlocks, saveToHistory])

  const undo = useCallback(() => {
    if (historyIndexRef.current > 0) {
      historyIndexRef.current--
      const canvas = canvasRef.current
      if (!canvas) return
      const ctx = canvas.getContext("2d")
      if (!ctx) return
      ctx.putImageData(historyRef.current[historyIndexRef.current], 0, 0)
      textBlocksRef.current = []
      setTextBlocks([])
      setSelectedTextId(null)
    }
  }, [])

  const redo = useCallback(() => {
    if (historyIndexRef.current < historyRef.current.length - 1) {
      historyIndexRef.current++
      const canvas = canvasRef.current
      if (!canvas) return
      const ctx = canvas.getContext("2d")
      if (!ctx) return
      ctx.putImageData(historyRef.current[historyIndexRef.current], 0, 0)
      textBlocksRef.current = []
      setTextBlocks([])
      setSelectedTextId(null)
    }
  }, [])

  const clearCanvas = useCallback(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext("2d")
    if (!ctx) return
    textBlocksRef.current = []
    setTextBlocks([])
    setSelectedTextId(null)
    ctx.fillStyle = "#ffffff"
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    saveToHistory()
  }, [saveToHistory])

  const handleNewFile = useCallback(() => {
    clearCanvas()
  }, [clearCanvas])

  const handleConfirmClearDrawing = useCallback(() => {
    if (
      typeof window !== "undefined" &&
      window.confirm(
        "Delete all drawing on the canvas? Floating text will also be removed. You can use Undo (Ctrl+Z) right after to restore."
      )
    ) {
      clearCanvas()
    }
  }, [clearCanvas])

  const handleSave = useCallback(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    bakeTextBlocks()
    const link = document.createElement("a")
    link.download = "painting.png"
    link.href = canvas.toDataURL()
    link.click()
  }, [bakeTextBlocks])

  const handleOpen = useCallback(() => {
    const input = document.createElement("input")
    input.type = "file"
    input.accept = "image/*"
    input.onchange = (e) => {
      const file = (e.target as HTMLInputElement).files?.[0]
      if (!file) return
      const reader = new FileReader()
      reader.onload = (event) => {
        const img = new Image()
        img.crossOrigin = "anonymous"
        img.onload = () => {
          const canvas = canvasRef.current
          if (!canvas) return
          const ctx = canvas.getContext("2d")
          if (!ctx) return
          textBlocksRef.current = []
          setTextBlocks([])
          setSelectedTextId(null)
          setCanvasSize({ width: img.width, height: img.height })
          setTimeout(() => {
            ctx.drawImage(img, 0, 0)
            saveToHistory()
          }, 0)
        }
        img.src = event.target?.result as string
      }
      reader.readAsDataURL(file)
    }
    input.click()
  }, [saveToHistory])

  const setTool = (tool: Tool) => {
    setState((prev) => ({ ...prev, tool }))
  }

  const setPrimaryColor = (color: string) => {
    setState((prev) => ({ ...prev, primaryColor: color }))
  }

  const setSecondaryColor = (color: string) => {
    setState((prev) => ({ ...prev, secondaryColor: color }))
  }

  const setBrushSize = (size: number) => {
    setState((prev) => ({ ...prev, brushSize: size }))
  }

  const setZoom = (zoom: number) => {
    setState((prev) => ({ ...prev, zoom }))
  }

  const handleColorWheelApply = useCallback((primary: string, secondary: string) => {
    setState((prev) => ({ ...prev, primaryColor: primary, secondaryColor: secondary }))
    setShowColorDialog(false)
  }, [])

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA")) {
        return
      }
      if ((e.metaKey || e.ctrlKey) && e.key === "\\") {
        e.preventDefault()
        toggleAiPanel()
        return
      }
      if (e.ctrlKey || e.metaKey) {
        if (e.key === "z") {
          e.preventDefault()
          if (e.shiftKey) {
            redo()
          } else {
            undo()
          }
        } else if (e.key === "y") {
          e.preventDefault()
          redo()
        } else if (e.key === "s") {
          e.preventDefault()
          handleSave()
        } else if (e.key === "n") {
          e.preventDefault()
          handleNewFile()
        } else if (e.key === "o") {
          e.preventDefault()
          handleOpen()
        }
      }
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [undo, redo, handleSave, handleNewFile, handleOpen, toggleAiPanel])

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      {/* Title bar — full width over drawing area + side panel (Prompt / Plugins) */}
      <div className="paint-glass-title flex shrink-0 items-center justify-between px-2 py-1">
        <div className="flex items-center gap-2">
          <div className="h-4 w-4 bg-contain" style={{ backgroundImage: "url('/paint-icon.png')" }} />
          <span className="text-sm font-bold text-neutral-800">untitled - Paint</span>
        </div>
        <div className="flex gap-1">
          <button
            type="button"
            className="paint-glass-chrome-btn flex h-5 w-5 items-center justify-center text-xs leading-none text-neutral-700"
          >
            _
          </button>
          <button
            type="button"
            className="paint-glass-chrome-btn flex h-5 w-5 items-center justify-center text-xs leading-none text-neutral-700"
          >
            □
          </button>
          <button
            type="button"
            className="paint-glass-chrome-btn flex h-5 w-5 items-center justify-center text-xs leading-none text-neutral-700"
          >
            ×
          </button>
        </div>
      </div>

      <PanelGroup direction="horizontal" className="flex min-h-0 flex-1 bg-[#c0c0c0]">
        <Panel defaultSize={72} minSize={40} className="flex min-h-0 min-w-0">
          <div className="flex min-h-0 min-w-0 flex-1 flex-col">
            <div className="paint-glass-bar flex shrink-0 items-stretch border-b border-[#b0b0b0]">
              <div className="flex min-h-0 min-w-0 flex-1 overflow-x-auto">
                <MenuBar
                  embedded
                  onNew={handleNewFile}
                  onOpen={handleOpen}
                  onSave={handleSave}
                  onUndo={undo}
                  onRedo={redo}
                  onClear={clearCanvas}
                  zoom={state.zoom}
                  onZoomChange={setZoom}
                  onEditColors={() => setShowColorDialog(true)}
                  aiPanelOpen={aiPanelOpen}
                  onToggleAiPanel={toggleAiPanel}
                />
              </div>
            </div>
            <div
              className="h-2 w-full shrink-0 border-b border-[#a0a0a0] bg-[#c0c0c0]"
              aria-hidden
            />
            <div className="paint-glass-window paint-glass-window--fill flex min-h-0 min-w-0 flex-1 flex-col">
        {/* Main Content — grows to fill space */}
        <div className="flex min-h-0 min-w-0 flex-1">
          {/* Toolbar — opaque light grey column */}
          <div className="paint-tool-panel-column flex shrink-0 flex-col">
            <Toolbar currentTool={state.tool} onToolChange={setTool} />
            <BrushOptions
              tool={state.tool}
              brushSize={state.brushSize}
              onBrushSizeChange={setBrushSize}
              primaryColor={state.primaryColor}
              textFontFamily={state.textFontFamily}
              textFontSize={state.textFontSize}
              onTextFontFamilyChange={(textFontFamily) => setState((p) => ({ ...p, textFontFamily }))}
              onTextFontSizeChange={(textFontSize) => setState((p) => ({ ...p, textFontSize }))}
            />
          </div>

          {/* Canvas Area — grey surround; only the canvas element is white */}
          <div className="paint-canvas-workspace relative flex min-h-0 min-w-0 flex-1 flex-col p-2">
            <button
              type="button"
              onClick={handleConfirmClearDrawing}
              title="Clear canvas"
              aria-label="Clear canvas"
              className="paint-glass-chrome-btn absolute right-3 top-3 z-20 flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-neutral-700 shadow-[0_1px_3px_rgba(0,0,0,0.12)] hover:bg-red-50 hover:text-red-700 hover:border-red-300"
            >
              <X className="size-4" strokeWidth={2.5} aria-hidden />
            </button>
            <div className="min-h-0 min-w-0 flex-1 overflow-auto bg-[#c0c0c0]">
              <Canvas
                ref={canvasRef}
                state={state}
                width={canvasSize.width}
                height={canvasSize.height}
                onCursorMove={setCursorPos}
                onSaveHistory={saveToHistory}
                onColorPick={setPrimaryColor}
                onZoomChange={setZoom}
                textBlocks={textBlocks}
                selectedTextId={selectedTextId}
                onAddTextBlock={onAddTextBlock}
                onUpdateTextBlock={onUpdateTextBlock}
                onSelectTextBlock={setSelectedTextId}
                bakeTextBlocks={bakeTextBlocks}
                textBlocksLatestRef={textBlocksRef}
              />
            </div>
          </div>
        </div>

        {/* Color Palette */}
        <ColorPalette
          primaryColor={state.primaryColor}
          secondaryColor={state.secondaryColor}
          onPrimaryColorChange={setPrimaryColor}
          onSecondaryColorChange={setSecondaryColor}
          onRequestEditColors={() => setShowColorDialog(true)}
        />

        {/* Status Bar */}
        <StatusBar cursorPos={cursorPos} canvasSize={canvasSize} />
            </div>
          </div>
        </Panel>

        <PanelResizeHandle className="w-2.5 shrink-0 cursor-col-resize border-x border-[#9a9a9a] bg-[#c8c8c8] outline-none transition-colors hover:bg-[#b8c8f0] hover:border-[#7a9ae8]" />

        <Panel
          ref={aiPanelRef}
          id="ai-panel"
          defaultSize={28}
          minSize={0}
          collapsedSize={0}
          collapsible
          onCollapse={() => setAiPanelOpen(false)}
          onExpand={() => setAiPanelOpen(true)}
          className="flex min-h-0 min-w-0"
        >
          <div className="flex h-full min-h-0 w-full min-w-[280px] flex-col bg-[#e4e4e4]">
            <AiChatStripControls
              sideTab={aiSideTab}
              onSideTabChange={setAiSideTab}
              onClosePanel={() => aiPanelRef.current?.collapse()}
            />
            <div className="min-h-0 min-w-0 flex-1">
              {aiSideTab === "prompt" ? (
                <AiImagePromptBar canvasRef={canvasRef} prepareCanvasForCapture={bakeTextBlocks} />
              ) : (
                <AiPluginsPanel />
              )}
            </div>
          </div>
        </Panel>
      </PanelGroup>

      {showColorDialog && (
        <ColorWheelDialog
          primaryColor={state.primaryColor}
          secondaryColor={state.secondaryColor}
          onApply={handleColorWheelApply}
          onClose={() => setShowColorDialog(false)}
        />
      )}
    </div>
  )
}
