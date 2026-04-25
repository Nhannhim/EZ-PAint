"use client"

import { useState } from "react"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
interface MenuBarProps {
  onNew: () => void
  onOpen: () => void
  onSave: () => void
  onUndo: () => void
  onRedo: () => void
  onClear: () => void
  zoom: number
  onZoomChange: (zoom: number) => void
  onEditColors?: () => void
  aiPanelOpen?: boolean
  onToggleAiPanel?: () => void
  /** When true, no bottom border (parent row provides chrome) */
  embedded?: boolean
}

const menuButtonClass =
  "px-2 py-0.5 text-sm text-neutral-500 rounded-md hover:bg-neutral-300/60 hover:text-neutral-700 focus:bg-neutral-300/60 focus:text-neutral-700 outline-none data-[state=open]:bg-neutral-300/70 data-[state=open]:text-neutral-700"

const dropdownContentClass = "paint-glass-dropdown min-w-[160px] p-1 shadow-none"

const dropdownItemClass =
  "text-sm text-neutral-600 rounded-md cursor-pointer focus:bg-neutral-300/80 data-[highlighted]:bg-neutral-300/80 data-[highlighted]:text-neutral-800"

const dropdownSeparatorClass = "my-1 bg-neutral-400/60"

export function MenuBar({
  onNew,
  onOpen,
  onSave,
  onUndo,
  onRedo,
  onClear,
  zoom,
  onZoomChange,
  onEditColors,
  aiPanelOpen,
  onToggleAiPanel,
  embedded,
}: MenuBarProps) {
  const [activeMenu, setActiveMenu] = useState<string | null>(null)

  return (
    <div
      className={`paint-glass-bar flex ${embedded ? "h-full min-h-[34px] min-w-0 flex-1 items-center border-0" : "border-b border-[#b0b0b0]"}`}
    >
      <DropdownMenu open={activeMenu === "file"} onOpenChange={(open) => setActiveMenu(open ? "file" : null)}>
        <DropdownMenuTrigger className={menuButtonClass}>
          <span className="underline">F</span>ile
        </DropdownMenuTrigger>
        <DropdownMenuContent className={dropdownContentClass}>
          <DropdownMenuItem onClick={onNew} className={dropdownItemClass}>
            <span className="underline">N</span>ew
            <span className="ml-auto text-xs text-neutral-400">Ctrl+N</span>
          </DropdownMenuItem>
          <DropdownMenuItem onClick={onOpen} className={dropdownItemClass}>
            <span className="underline">O</span>pen...
            <span className="ml-auto text-xs text-neutral-400">Ctrl+O</span>
          </DropdownMenuItem>
          <DropdownMenuItem onClick={onSave} className={dropdownItemClass}>
            <span className="underline">S</span>ave
            <span className="ml-auto text-xs text-neutral-400">Ctrl+S</span>
          </DropdownMenuItem>
          <DropdownMenuSeparator className={dropdownSeparatorClass} />
          <DropdownMenuItem className={dropdownItemClass}>
            E<span className="underline">x</span>it
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <DropdownMenu open={activeMenu === "edit"} onOpenChange={(open) => setActiveMenu(open ? "edit" : null)}>
        <DropdownMenuTrigger className={menuButtonClass}>
          <span className="underline">E</span>dit
        </DropdownMenuTrigger>
        <DropdownMenuContent className={dropdownContentClass}>
          <DropdownMenuItem onClick={onUndo} className={dropdownItemClass}>
            <span className="underline">U</span>ndo
            <span className="ml-auto text-xs text-neutral-400">Ctrl+Z</span>
          </DropdownMenuItem>
          <DropdownMenuItem onClick={onRedo} className={dropdownItemClass}>
            <span className="underline">R</span>epeat
            <span className="ml-auto text-xs text-neutral-400">Ctrl+Y</span>
          </DropdownMenuItem>
          <DropdownMenuSeparator className={dropdownSeparatorClass} />
          <DropdownMenuItem onClick={onClear} className={dropdownItemClass}>
            Clear Image
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <DropdownMenu open={activeMenu === "view"} onOpenChange={(open) => setActiveMenu(open ? "view" : null)}>
        <DropdownMenuTrigger className={menuButtonClass}>
          <span className="underline">V</span>iew
        </DropdownMenuTrigger>
        <DropdownMenuContent className={dropdownContentClass}>
          <DropdownMenuItem onClick={() => onZoomChange(0.5)} className={dropdownItemClass}>
            Zoom 50%{zoom === 0.5 && " ✓"}
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => onZoomChange(1)} className={dropdownItemClass}>
            Zoom 100%{zoom === 1 && " ✓"}
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => onZoomChange(2)} className={dropdownItemClass}>
            Zoom 200%{zoom === 2 && " ✓"}
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => onZoomChange(4)} className={dropdownItemClass}>
            Zoom 400%{zoom === 4 && " ✓"}
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => onZoomChange(8)} className={dropdownItemClass}>
            Zoom 800%{zoom === 8 && " ✓"}
          </DropdownMenuItem>
          <DropdownMenuSeparator className={dropdownSeparatorClass} />
          <DropdownMenuItem
            className={dropdownItemClass}
            onClick={() => {
              setActiveMenu(null)
              onToggleAiPanel?.()
            }}
          >
            AI panel{aiPanelOpen ? " ✓" : ""}
            <span className="ml-auto text-xs text-neutral-400">⌘\</span>
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <DropdownMenu open={activeMenu === "image"} onOpenChange={(open) => setActiveMenu(open ? "image" : null)}>
        <DropdownMenuTrigger className={menuButtonClass}>
          <span className="underline">I</span>mage
        </DropdownMenuTrigger>
        <DropdownMenuContent className={dropdownContentClass}>
          <DropdownMenuItem className={dropdownItemClass}>
            <span className="underline">F</span>lip/Rotate...
          </DropdownMenuItem>
          <DropdownMenuItem className={dropdownItemClass}>
            <span className="underline">S</span>tretch/Skew...
          </DropdownMenuItem>
          <DropdownMenuItem className={dropdownItemClass}>
            <span className="underline">I</span>nvert Colors
          </DropdownMenuItem>
          <DropdownMenuItem onClick={onClear} className={dropdownItemClass}>
            <span className="underline">C</span>lear Image
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <DropdownMenu open={activeMenu === "colors"} onOpenChange={(open) => setActiveMenu(open ? "colors" : null)}>
        <DropdownMenuTrigger className={menuButtonClass}>
          <span className="underline">C</span>olors
        </DropdownMenuTrigger>
        <DropdownMenuContent className={dropdownContentClass}>
          <DropdownMenuItem
            className={dropdownItemClass}
            onClick={() => {
              setActiveMenu(null)
              onEditColors?.()
            }}
          >
            <span className="underline">E</span>dit Colors...
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <DropdownMenu open={activeMenu === "help"} onOpenChange={(open) => setActiveMenu(open ? "help" : null)}>
        <DropdownMenuTrigger className={menuButtonClass}>
          <span className="underline">H</span>elp
        </DropdownMenuTrigger>
        <DropdownMenuContent className={dropdownContentClass}>
          <DropdownMenuItem className={dropdownItemClass}>
            <span className="underline">H</span>elp Topics
          </DropdownMenuItem>
          <DropdownMenuSeparator className={dropdownSeparatorClass} />
          <DropdownMenuItem className={dropdownItemClass}>
            <span className="underline">A</span>bout Paint
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  )
}
