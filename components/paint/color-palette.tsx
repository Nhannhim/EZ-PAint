"use client"

import { useColorWellDoubleOpen } from "./color-wheel-dialog"

interface ColorPaletteProps {
  primaryColor: string
  secondaryColor: string
  onPrimaryColorChange: (color: string) => void
  onSecondaryColorChange: (color: string) => void
  onRequestEditColors?: () => void
}

const colors = [
  "#000000", "#808080", "#800000", "#808000", "#008000", "#008080", "#000080", "#800080",
  "#808040", "#004040", "#0080ff", "#004080", "#8000ff", "#804000", "#ff8040", "#00ff80",
  "#ffffff", "#c0c0c0", "#ff0000", "#ffff00", "#00ff00", "#00ffff", "#0000ff", "#ff00ff",
  "#ffff80", "#00ff40", "#80ffff", "#8080ff", "#ff0080", "#ff8000", "#ffff00", "#80ff00",
]

export function ColorPalette({
  primaryColor,
  secondaryColor,
  onPrimaryColorChange,
  onSecondaryColorChange,
  onRequestEditColors,
}: ColorPaletteProps) {
  const { onDoubleClick, onPointerUp } = useColorWellDoubleOpen(() => onRequestEditColors?.())

  const handleColorClick = (color: string, e: React.MouseEvent) => {
    if (e.button === 2) {
      e.preventDefault()
      onSecondaryColorChange(color)
    } else {
      onPrimaryColorChange(color)
    }
  }

  return (
    <div className="paint-glass-bar flex items-center gap-2 border-t border-[#b0b0b0] px-2 py-1.5">
      {/* Current Colors */}
      <div
        className="relative ml-1 h-8 w-8 shrink-0 cursor-pointer paint-glass-color-well-frame p-0.5"
        onDoubleClick={onDoubleClick}
        onPointerUp={onPointerUp}
        title="Primary / secondary — double-click or double-tap to edit colors"
      >
        <div
          className="absolute bottom-0.5 right-0.5 w-5 h-5 rounded-sm border border-black/20 shadow-sm"
          style={{ backgroundColor: secondaryColor }}
          title="Secondary Color (Right-click)"
        />
        <div
          className="absolute top-0.5 left-0.5 w-5 h-5 rounded-sm border border-black/20 z-10 shadow-sm"
          style={{ backgroundColor: primaryColor }}
          title="Primary Color (Left-click)"
        />
      </div>

      {/* Color Grid */}
      <div className="paint-glass-panel p-1">
        <div className="grid grid-cols-16 gap-0" style={{ gridTemplateColumns: "repeat(16, 12px)" }}>
          {colors.map((color, index) => (
            <button
              key={index}
              className="w-3 h-3 border border-[#808080] hover:border-white"
              style={{ backgroundColor: color }}
              onClick={(e) => handleColorClick(color, e)}
              onContextMenu={(e) => handleColorClick(color, e)}
              title={`${color} - Left click for primary, Right click for secondary`}
            />
          ))}
        </div>
      </div>

      {/* Custom Color Picker */}
      <div className="paint-glass-panel ml-auto flex items-center gap-1.5 px-2 py-1">
        <label className="text-xs text-neutral-400 whitespace-nowrap">Custom:</label>
        <input
          type="color"
          value={primaryColor}
          onChange={(e) => onPrimaryColorChange(e.target.value)}
          className="w-6 h-6 cursor-pointer rounded border border-[#a0a0a0] bg-[#e8e8e8]"
          title="Pick custom primary color"
        />
        <input
          type="color"
          value={secondaryColor}
          onChange={(e) => onSecondaryColorChange(e.target.value)}
          className="w-6 h-6 cursor-pointer rounded border border-[#a0a0a0] bg-[#e8e8e8]"
          title="Pick custom secondary color"
        />
      </div>
    </div>
  )
}
