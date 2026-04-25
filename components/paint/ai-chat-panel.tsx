"use client"

import { useEffect, useState, type ReactNode } from "react"
import { ScrollArea } from "@/components/ui/scroll-area"
import { KeyRound, MessageSquareText, PanelRightClose, Sparkles } from "lucide-react"
import {
  clearGeminiPluginKey,
  clearMeshyPluginKey,
  clearOpenAiPluginKey,
  getGeminiPluginKey,
  getMeshyPluginKey,
  getOpenAiPluginKey,
  setGeminiPluginKey,
  setMeshyPluginKey,
  setOpenAiPluginKey,
} from "@/lib/paint-ai-keys"

/** Top-level tabs in the right panel: Prompt (run models) · Plugins (all API keys). */
export type AiRightPanelTab = "prompt" | "plugins"

/** @deprecated use AiRightPanelTab */
export type AiImageGenTab = AiRightPanelTab

/** @deprecated use AiRightPanelTab */
export type AiSideTab = AiRightPanelTab

export interface AiChatStripControlsProps {
  sideTab: AiRightPanelTab
  onSideTabChange: (tab: AiRightPanelTab) => void
  onClosePanel?: () => void
}

export function AiChatStripControls({ sideTab, onSideTabChange, onClosePanel }: AiChatStripControlsProps) {
  const tab = (id: AiRightPanelTab, short: string, full: string) => (
    <button
      type="button"
      title={full}
      onClick={() => onSideTabChange(id)}
      className={`flex max-w-[120px] items-center gap-1 truncate rounded-t-md border px-2.5 py-1.5 text-xs font-medium sm:max-w-none ${
        sideTab === id
          ? "border-[#c6c6c6] border-b-0 bg-[#ececec] text-neutral-800"
          : "border-transparent text-neutral-500 hover:bg-[#dcdcdc] hover:text-neutral-700"
      }`}
    >
      {short}
    </button>
  )

  return (
    <div className="flex w-full shrink-0 items-stretch border-b border-[#b0b0b0] bg-[#e4e4e4]">
      <div className="flex h-full min-h-[34px] min-w-0 flex-1 items-end gap-0.5 overflow-x-auto px-1 pt-0.5">
        <div className="mr-0.5 flex shrink-0 items-center gap-1 self-center border-r border-[#b0b0b0]/70 pr-2">
          <Sparkles className="size-3.5 shrink-0 text-neutral-500" aria-hidden />
        </div>
        {tab("prompt", "Prompt", "Transform the drawing on the canvas")}
        {tab("plugins", "Plugins", "API keys for all models")}
      </div>
      {onClosePanel ? (
        <div className="flex shrink-0 items-center border-l border-[#b0b0b0]/70 px-1">
          <button
            type="button"
            onClick={onClosePanel}
            className="paint-glass-tool-btn rounded p-1 text-neutral-500 hover:text-neutral-700"
            title="Hide panel"
          >
            <PanelRightClose className="size-3.5" />
          </button>
        </div>
      ) : null}
    </div>
  )
}

function KeyConfigBlock({
  title,
  description,
  value,
  onChange,
  onSave,
  onClear,
  savedFlash,
}: {
  title: string
  description: ReactNode
  value: string
  onChange: (v: string) => void
  onSave: () => void
  onClear: () => void
  savedFlash: boolean
}) {
  return (
    <div className="paint-glass-panel p-3">
      <div className="mb-2 flex items-center gap-2 font-semibold text-neutral-800">
        <KeyRound className="size-4 text-neutral-600" aria-hidden />
        {title}
      </div>
      <p className="mb-2 text-[11px] leading-snug text-neutral-600">{description}</p>
      <input
        type="password"
        autoComplete="off"
        spellCheck={false}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder="Paste API key…"
        className="mb-2 w-full rounded-md border border-[#c6c6c6] bg-[#fafafa] px-2 py-1.5 font-mono text-xs text-neutral-800 placeholder:text-neutral-400"
      />
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={onSave}
          className="paint-glass-tool-btn-active rounded-md border border-[#9a9a9a] px-3 py-1.5 text-xs font-medium text-neutral-800"
        >
          {savedFlash ? "Saved" : "Save key"}
        </button>
        <button
          type="button"
          onClick={onClear}
          className="paint-glass-tool-btn rounded-md border border-[#c0c0c0] px-3 py-1.5 text-xs font-medium text-neutral-700"
        >
          Clear saved
        </button>
      </div>
    </div>
  )
}

export function AiPluginsPanel() {
  const [openaiDraft, setOpenaiDraft] = useState("")
  const [geminiDraft, setGeminiDraft] = useState("")
  const [meshyDraft, setMeshyDraft] = useState("")
  const [flashOpenai, setFlashOpenai] = useState(false)
  const [flashGemini, setFlashGemini] = useState(false)
  const [flashMeshy, setFlashMeshy] = useState(false)

  useEffect(() => {
    setOpenaiDraft(getOpenAiPluginKey())
    setGeminiDraft(getGeminiPluginKey())
    setMeshyDraft(getMeshyPluginKey())
  }, [])

  useEffect(() => {
    if (!flashOpenai) return
    const t = window.setTimeout(() => setFlashOpenai(false), 1200)
    return () => window.clearTimeout(t)
  }, [flashOpenai])
  useEffect(() => {
    if (!flashGemini) return
    const t = window.setTimeout(() => setFlashGemini(false), 1200)
    return () => window.clearTimeout(t)
  }, [flashGemini])
  useEffect(() => {
    if (!flashMeshy) return
    const t = window.setTimeout(() => setFlashMeshy(false), 1200)
    return () => window.clearTimeout(t)
  }, [flashMeshy])

  return (
    <div className="ai-panel flex h-full min-h-0 w-full min-w-0 flex-1 flex-col bg-[#e4e4e4] text-neutral-700">
      <ScrollArea className="min-h-0 flex-1 bg-[#ececec]">
        <div className="space-y-3 p-3 text-xs">
          <p className="flex items-start gap-2 rounded-md border border-[#c6c6c6] bg-[#f4f4f4] px-2 py-1.5 text-[11px] text-neutral-600">
            <MessageSquareText className="mt-0.5 size-3.5 shrink-0 text-neutral-500" aria-hidden />
            <span>
              Keys stay in this browser only (localStorage). On the{" "}
              <span className="font-semibold text-neutral-800">Prompt</span> tab, use Gemini, OpenAI Image 2, or
              Meshy — your drawing on the left is merged with floating text before each send.
            </span>
          </p>

          <KeyConfigBlock
            title="ChatGPT Image 2 (OpenAI)"
            description={
              <>
                Canvas edits use OpenAI <strong className="font-medium text-neutral-800">GPT Image</strong>{" "}
                (<code className="rounded bg-[#e0e0e0] px-1">gpt-image-2</code> by default). Override with{" "}
                <code className="rounded bg-[#e0e0e0] px-1">OPENAI_IMAGE_EDIT_MODEL</code> on the server. Fallback:{" "}
                <code className="rounded bg-[#e0e0e0] px-1">OPENAI_API_KEY</code>.
              </>
            }
            value={openaiDraft}
            onChange={setOpenaiDraft}
            onSave={() => {
              setOpenAiPluginKey(openaiDraft)
              setOpenaiDraft(getOpenAiPluginKey())
              setFlashOpenai(true)
            }}
            onClear={() => {
              clearOpenAiPluginKey()
              setOpenaiDraft("")
              setFlashOpenai(false)
            }}
            savedFlash={flashOpenai}
          />

          <KeyConfigBlock
            title="Gemini / Nano Banana (Google AI)"
            description={
              <>
                Used for <strong className="font-medium text-neutral-800">Gemini image</strong> in the Prompt tab
                (drawing + your text). Optional server env:{" "}
                <code className="rounded bg-[#e0e0e0] px-1">GEMINI_NATIVE_IMAGE_MODEL</code> (default{" "}
                <code className="rounded bg-[#e0e0e0] px-1">gemini-2.5-flash-image</code>). Keys:{" "}
                <code className="rounded bg-[#e0e0e0] px-1">GEMINI_API_KEY</code> /{" "}
                <code className="rounded bg-[#e0e0e0] px-1">GOOGLE_AI_API_KEY</code>.
              </>
            }
            value={geminiDraft}
            onChange={setGeminiDraft}
            onSave={() => {
              setGeminiPluginKey(geminiDraft)
              setGeminiDraft(getGeminiPluginKey())
              setFlashGemini(true)
            }}
            onClear={() => {
              clearGeminiPluginKey()
              setGeminiDraft("")
              setFlashGemini(false)
            }}
            savedFlash={flashGemini}
          />

          <KeyConfigBlock
            title="Meshy AI"
            description={
              <>
                Meshy Open API key for image → 3D. Server fallback:{" "}
                <code className="rounded bg-[#e0e0e0] px-1">MESHY_API_KEY</code>.
              </>
            }
            value={meshyDraft}
            onChange={setMeshyDraft}
            onSave={() => {
              setMeshyPluginKey(meshyDraft)
              setMeshyDraft(getMeshyPluginKey())
              setFlashMeshy(true)
            }}
            onClear={() => {
              clearMeshyPluginKey()
              setMeshyDraft("")
              setFlashMeshy(false)
            }}
            savedFlash={flashMeshy}
          />
        </div>
      </ScrollArea>
    </div>
  )
}

/** @deprecated use AiPluginsPanel — kept for any external import */
export function AiChatPanel() {
  return <AiPluginsPanel />
}
