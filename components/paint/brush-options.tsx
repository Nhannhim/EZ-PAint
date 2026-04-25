"use client"

import type { Tool } from "../paint-app"

const TEXT_FONTS = [
  "Arial",
  "Times New Roman",
  "Courier New",
  "Georgia",
  "Verdana",
  "Comic Sans MS",
]

interface BrushOptionsProps {
  tool: Tool
  brushSize: number
  onBrushSizeChange: (size: number) => void
  primaryColor: string
  textFontFamily: string
  textFontSize: number
  onTextFontFamilyChange: (family: string) => void
  onTextFontSizeChange: (size: number) => void
}

const brushSizes = [1, 2, 3, 4, 5, 8, 12, 16]

const fieldClass =
  "min-w-0 w-full max-w-full px-1 py-0.5 text-[10px] border-2 border-t-[#808080] border-l-[#808080] border-r-white border-b-white bg-white text-neutral-800"

/** Fixed height for the tool details well so the left column does not resize by tool. */
const DETAILS_WELL_H = "h-[112px]"

export function BrushOptions({
  tool,
  brushSize,
  onBrushSizeChange,
  primaryColor,
  textFontFamily,
  textFontSize,
  onTextFontFamilyChange,
  onTextFontSizeChange,
}: BrushOptionsProps) {
  const showBrushSizes = [
    "brush",
    "perfect",
    "airbrush",
    "eraser",
    "line",
    "rectangle",
    "ellipse",
    "rounded-rect",
    "polygon",
    "curve",
  ].includes(tool)

  return (
    <div className="min-w-0 w-full shrink-0 p-1.5 pb-2">
      <div className={`paint-tool-panel-well flex min-w-0 w-full ${DETAILS_WELL_H} flex-col p-1.5`}>
        {tool === "text" ? (
          <div className="flex min-h-0 w-full min-w-0 flex-1 flex-col justify-between gap-1">
            <div className="min-w-0 shrink-0 space-y-0.5">
              <label className="block text-[10px] font-medium text-neutral-500">Font</label>
              <select
                value={textFontFamily}
                onChange={(e) => onTextFontFamilyChange(e.target.value)}
                className={`${fieldClass} truncate`}
              >
                {TEXT_FONTS.map((font) => (
                  <option key={font} value={font}>
                    {font}
                  </option>
                ))}
              </select>
            </div>
            <div className="min-w-0 shrink-0 space-y-0.5">
              <label className="block text-[10px] font-medium text-neutral-500">Size</label>
              <input
                type="number"
                value={textFontSize}
                onChange={(e) =>
                  onTextFontSizeChange(Math.min(72, Math.max(8, Number(e.target.value) || 8)))
                }
                min={8}
                max={72}
                className={fieldClass}
              />
            </div>
            <div className="flex min-w-0 shrink-0 items-center justify-between gap-1 border-2 border-t-[#808080] border-l-[#808080] border-r-white border-b-white bg-[#f0f0f0] px-1 py-1">
              <span className="text-[10px] font-medium text-neutral-500">Color</span>
              <span
                className="h-6 w-6 shrink-0 border border-[#909090] shadow-[inset_0_1px_0_rgba(255,255,255,0.35)]"
                style={{ backgroundColor: primaryColor }}
                title={primaryColor}
              />
            </div>
          </div>
        ) : showBrushSizes ? (
          <div className="flex min-w-0 w-full flex-1 flex-col items-center justify-center gap-1">
            {brushSizes.slice(0, 4).map((size) => (
              <button
                key={size}
                type="button"
                onClick={() => onBrushSizeChange(size)}
                className={`flex h-4 w-12 items-center justify-center rounded-md transition-colors ${
                  brushSize === size ? "paint-glass-tool-btn-active bg-neutral-300/90" : "paint-glass-tool-btn"
                }`}
              >
                <div
                  className="rounded-full bg-neutral-400"
                  style={{
                    width: Math.min(size * 2, 12),
                    height: Math.min(size * 2, 12),
                  }}
                />
              </button>
            ))}
          </div>
        ) : (
          <div className="flex-1" aria-hidden />
        )}
      </div>
    </div>
  )
}
