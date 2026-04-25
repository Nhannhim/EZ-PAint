"use client"

interface StatusBarProps {
  cursorPos: { x: number; y: number }
  canvasSize: { width: number; height: number }
}

export function StatusBar({ cursorPos, canvasSize }: StatusBarProps) {
  return (
    <div className="paint-glass-bar flex border-t border-[#b0b0b0] text-xs text-neutral-500">
      <div className="flex-1 px-2 py-1 border-r border-[#b0b0b0]">
        For Help, click Help Topics on the Help Menu.
      </div>
      <div className="px-2 py-1 border-r border-[#b0b0b0] min-w-[80px] tabular-nums">
        {cursorPos.x}, {cursorPos.y}
      </div>
      <div className="px-2 py-1 min-w-[100px] tabular-nums">
        {canvasSize.width} x {canvasSize.height}
      </div>
    </div>
  )
}
