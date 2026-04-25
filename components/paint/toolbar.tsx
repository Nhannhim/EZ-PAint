"use client"

import { useRef, useState, useEffect } from "react"
import type { MouseEvent } from "react"
import type { Tool } from "../paint-app"
import {
  MousePointer2,
  Lasso,
  Eraser,
  PaintBucket,
  Pipette,
  ZoomIn,
  Pencil,
  Brush,
  Sparkle,
  SprayCan,
  Type,
  Minus,
  Spline,
  Square,
  Pentagon,
  Circle,
  RectangleHorizontal,
} from "lucide-react"

interface ToolbarProps {
  currentTool: Tool
  onToolChange: (tool: Tool) => void
}

const tools: { id: Tool; icon: React.ReactNode; title: string }[] = [
  { id: "select-rect", icon: <MousePointer2 size={14} />, title: "Select (Rectangle)" },
  { id: "select-free", icon: <Lasso size={14} />, title: "Select (Free-form)" },
  { id: "eraser", icon: <Eraser size={14} />, title: "Eraser" },
  { id: "fill", icon: <PaintBucket size={14} />, title: "Fill with Color" },
  { id: "color-picker", icon: <Pipette size={14} />, title: "Pick Color" },
  { id: "magnifier", icon: <ZoomIn size={14} />, title: "Magnifier" },
  { id: "pencil", icon: <Pencil size={14} />, title: "Pencil" },
  { id: "brush", icon: <Brush size={14} />, title: "Brush" },
  {
    id: "perfect",
    icon: <Sparkle size={14} />,
    title: "Perfect — smooth stroke; stop moving for 3s while holding to snap to a clean shape",
  },
  { id: "airbrush", icon: <SprayCan size={14} />, title: "Airbrush" },
  { id: "text", icon: <Type size={14} />, title: "Text" },
  { id: "line", icon: <Minus size={14} />, title: "Line" },
  { id: "curve", icon: <Spline size={14} />, title: "Curve" },
  { id: "rectangle", icon: <Square size={14} />, title: "Rectangle" },
  { id: "polygon", icon: <Pentagon size={14} />, title: "Polygon" },
  { id: "ellipse", icon: <Circle size={14} />, title: "Ellipse" },
  { id: "rounded-rect", icon: <RectangleHorizontal size={14} />, title: "Rounded Rectangle" },
]

const TOOLTIP_SHOW_DELAY_MS = 900

export function Toolbar({ currentTool, onToolChange }: ToolbarProps) {
  const [tooltip, setTooltip] = useState<{ text: string; left: number; top: number } | null>(null)
  const showTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const clearShowTimer = () => {
    if (showTimerRef.current) {
      clearTimeout(showTimerRef.current)
      showTimerRef.current = null
    }
  }

  const handleToolEnter = (e: MouseEvent<HTMLButtonElement>, text: string) => {
    clearShowTimer()
    showTimerRef.current = setTimeout(() => {
      const el = e.currentTarget
      const r = el.getBoundingClientRect()
      const pad = 12
      const estW = 232
      const maxLeft = typeof window !== "undefined" ? window.innerWidth - estW - pad : r.right + 8
      setTooltip({
        text,
        left: Math.min(r.right + 8, maxLeft),
        top: r.top + r.height / 2,
      })
    }, TOOLTIP_SHOW_DELAY_MS)
  }

  const handleToolLeave = () => {
    clearShowTimer()
    setTooltip(null)
  }

  useEffect(() => () => clearShowTimer(), [])

  return (
    <div className="min-w-0 w-full p-1.5 pt-2">
      <div className="paint-tool-panel-well min-w-0 w-full p-1.5">
        <div className="grid grid-cols-2 gap-1">
          {tools.map((tool) => (
            <button
              key={tool.id}
              aria-label={tool.title}
              type="button"
              onClick={() => onToolChange(tool.id)}
              onMouseEnter={(e) => handleToolEnter(e, tool.title)}
              onMouseLeave={handleToolLeave}
              className={`w-6 h-6 flex items-center justify-center text-neutral-400 transition-colors ${
                currentTool === tool.id
                  ? "paint-glass-tool-btn-active text-neutral-500"
                  : "paint-glass-tool-btn"
              }`}
            >
              {tool.icon}
            </button>
          ))}
        </div>
      </div>
      {tooltip && (
        <div
          role="tooltip"
          className="fixed z-[9999] pointer-events-none max-w-[min(240px,calc(100vw-24px))] rounded-md border border-white/20 bg-neutral-900/95 px-2.5 py-1.5 text-xs text-white shadow-lg backdrop-blur-sm"
          style={{
            left: tooltip.left,
            top: tooltip.top,
            transform: "translateY(-50%)",
          }}
        >
          {tooltip.text}
        </div>
      )}
    </div>
  )
}
