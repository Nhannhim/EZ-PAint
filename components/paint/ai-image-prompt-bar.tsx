"use client"

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react"
import type { RefObject } from "react"
import { Loader2, X } from "lucide-react"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { getCanvasPngBase64, getCanvasSquarePngBase64 } from "@/lib/canvas-ai-client"
import { getGeminiPluginKey, getMeshyPluginKey, getOpenAiPluginKey } from "@/lib/paint-ai-keys"
import type { AiImageRunMode } from "@/lib/paint-ai-run-mode"

const MODE_OPTIONS: { value: AiImageRunMode; label: string }[] = [
  { value: "gemini-image", label: "Gemini — Nano Banana (drawing + prompt)" },
  { value: "gpt-edit", label: "Image 2 — OpenAI edit" },
  { value: "meshy", label: "Meshy — 3D from drawing" },
]

function modelShortLabel(mode: AiImageRunMode): string {
  if (mode === "meshy") return "Meshy"
  if (mode === "gemini-image") return "Gemini"
  return "Image 2"
}

function placeholderFor(mode: AiImageRunMode): string {
  if (mode === "meshy") {
    return "Optional texture / style hint…"
  }
  if (mode === "gemini-image") {
    return "Describe how to change or reinterpret your drawing…"
  }
  return "Ask for a change to your drawing (uses the canvas on the left)…"
}

function formatOpenAiUserError(apiMessage: string): string {
  const low = apiMessage.toLowerCase()
  if (
    (low.includes("verify") && low.includes("organization")) ||
    low.includes("must be verified") ||
    low.includes("organization has not been verified")
  ) {
    return `${apiMessage}\n\nTip: choose **Gemini (Nano Banana)** in the model list and use your Google AI key on the Plugins tab — no OpenAI organization step.`
  }
  return apiMessage
}

function downloadDataUrl(dataUrl: string, filename: string) {
  const a = document.createElement("a")
  a.href = dataUrl
  a.download = filename
  a.rel = "noopener"
  a.click()
}

async function readApiJson(res: Response): Promise<Record<string, unknown>> {
  const text = await res.text()
  if (!text) return {}
  try {
    return JSON.parse(text) as Record<string, unknown>
  } catch {
    throw new Error(text.length > 300 ? `${text.slice(0, 300)}…` : text)
  }
}

export type ChatMessage =
  | { id: string; role: "user"; text: string; mode: AiImageRunMode }
  | {
      id: string
      role: "assistant"
      mode: AiImageRunMode
      imageSrc?: string
      meshyThumb?: string
      meshyGlb?: string
      error?: string
    }

export interface AiImagePromptBarProps {
  canvasRef: RefObject<HTMLCanvasElement | null>
  /** Merge floating text into the bitmap before we read pixels for the API (required for text + drawing). */
  prepareCanvasForCapture?: () => void
}

export function AiImagePromptBar({ canvasRef, prepareCanvasForCapture }: AiImagePromptBarProps) {
  const [mode, setMode] = useState<AiImageRunMode>("gemini-image")
  const [prompt, setPrompt] = useState("")
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [lightboxSrc, setLightboxSrc] = useState<string | null>(null)
  const scrollRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!lightboxSrc) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setLightboxSrc(null)
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [lightboxSrc])

  useLayoutEffect(() => {
    const el = scrollRef.current
    if (!el) return
    el.scrollTop = el.scrollHeight
  }, [messages, loading])

  useEffect(() => {
    setError(null)
  }, [mode])

  const run = useCallback(async () => {
    if (loading) return
    setError(null)

    const p = prompt.trim()
    if (mode !== "meshy" && !p) {
      setError("Type a request for how the drawing should change.")
      return
    }

    const openaiKey = getOpenAiPluginKey()
    const geminiKey = getGeminiPluginKey()
    const meshyKey = getMeshyPluginKey()

    if (mode === "gemini-image") {
      if (!geminiKey) {
        setError("Add your Google AI key on the Plugins tab (Nano Banana / Gemini), then Save.")
        return
      }
    }
    if (mode === "gpt-edit") {
      if (!openaiKey) {
        setError("Add your OpenAI API key on the Plugins tab, then Save.")
        return
      }
    }
    if (mode === "meshy") {
      if (!meshyKey) {
        setError("Add your Meshy API key on the Plugins tab, then Save.")
        return
      }
    }

    const userId = typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : `u-${Date.now()}`
    const userMsg: ChatMessage = {
      id: userId,
      role: "user",
      text: mode === "meshy" && !p ? "(Canvas → 3D, no extra text)" : p,
      mode,
    }
    setMessages((m) => [...m, userMsg])
    setPrompt("")
    setLoading(true)

    try {
      prepareCanvasForCapture?.()

      if (mode === "gemini-image") {
        const imageBase64 = getCanvasSquarePngBase64(canvasRef, 1024)
        if (!imageBase64) {
          throw new Error("Nothing to send — draw something on the canvas first.")
        }

        const res = await fetch("/api/ai-gemini-image-from-canvas", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ prompt: p, imageBase64, apiKey: geminiKey }),
        })
        const j = await readApiJson(res)
        if (!res.ok) {
          throw new Error(typeof j.error === "string" ? j.error : res.statusText || "Gemini request failed")
        }
        const b64 = typeof j.b64_json === "string" ? j.b64_json : ""
        if (!b64) throw new Error("No image returned from Gemini.")

        const imageSrc = `data:image/png;base64,${b64}`
        setMessages((m) => [
          ...m,
          {
            id: typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : `a-${Date.now()}`,
            role: "assistant",
            mode: "gemini-image",
            imageSrc,
          },
        ])
        return
      }

      if (mode === "gpt-edit") {
        const imageBase64 = getCanvasSquarePngBase64(canvasRef, 1024)
        if (!imageBase64) {
          throw new Error("Nothing to send — draw something on the canvas first.")
        }

        const res = await fetch("/api/ai-image-edit", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ prompt: p, imageBase64, apiKey: openaiKey }),
        })
        const j = await readApiJson(res)
        if (!res.ok) {
          const rawErr = typeof j.error === "string" ? j.error : res.statusText || "Request failed"
          throw new Error(formatOpenAiUserError(rawErr))
        }
        const b64 = typeof j.b64_json === "string" ? j.b64_json : ""
        if (!b64) throw new Error("No image returned from the model.")

        const imageSrc = `data:image/png;base64,${b64}`
        setMessages((m) => [
          ...m,
          {
            id: typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : `a-${Date.now()}`,
            role: "assistant",
            mode: "gpt-edit",
            imageSrc,
          },
        ])
        return
      }

      if (mode === "meshy") {
        const imageBase64 = getCanvasPngBase64(canvasRef, 2048)
        if (!imageBase64) {
          throw new Error("Nothing to send — draw something on the canvas first.")
        }

        const res = await fetch("/api/meshy-image-to-3d", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            imageBase64,
            apiKey: meshyKey,
            texture_prompt: p || undefined,
          }),
        })
        const start = await readApiJson(res)
        if (!res.ok) {
          throw new Error(typeof start.error === "string" ? start.error : res.statusText || "Meshy failed")
        }
        const taskId = typeof start.taskId === "string" ? start.taskId : ""
        if (!taskId) throw new Error("No task id from Meshy.")

        for (let i = 0; i < 45; i++) {
          await new Promise((r) => setTimeout(r, 2000))
          const poll = await fetch(`/api/meshy-image-to-3d?taskId=${encodeURIComponent(taskId)}`, {
            headers: { "x-meshy-api-key": meshyKey },
          })
          const data = await readApiJson(poll)
          if (!poll.ok) {
            throw new Error(typeof data.error === "string" ? data.error : poll.statusText)
          }
          const st = typeof data.status === "string" ? data.status : ""
          const glb =
            data.model_urls && typeof data.model_urls === "object" && data.model_urls !== null
              ? (data.model_urls as { glb?: string }).glb
              : undefined
          const thumb = typeof data.thumbnail_url === "string" ? data.thumbnail_url : undefined
          if (st === "SUCCEEDED" && glb) {
            setMessages((m) => [
              ...m,
              {
                id: typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : `a-${Date.now()}`,
                role: "assistant",
                mode: "meshy",
                meshyThumb: thumb,
                meshyGlb: glb,
              },
            ])
            return
          }
          if (st === "FAILED" || st === "CANCELED") {
            throw new Error(`Meshy task ${st}`)
          }
        }
        throw new Error("Meshy timed out — try again or check meshy.ai.")
      }
    } catch (e) {
      const msg = (e as Error).message || "Request failed"
      setMessages((m) => [
        ...m,
        {
          id: typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : `e-${Date.now()}`,
          role: "assistant",
          mode,
          error: msg,
        },
      ])
    } finally {
      setLoading(false)
    }
  }, [canvasRef, loading, mode, prepareCanvasForCapture, prompt])

  const runDisabled = loading || (mode !== "meshy" && !prompt.trim())

  return (
    <div className="relative flex h-full min-h-0 w-full min-w-0 flex-1 flex-col bg-[#ececec]">
      {lightboxSrc ? (
        <div
          className="fixed inset-0 z-[200] flex items-center justify-center bg-black/80 p-6"
          onClick={() => setLightboxSrc(null)}
          role="presentation"
        >
          <button
            type="button"
            className="paint-glass-chrome-btn absolute right-4 top-4 z-[201] flex h-9 w-9 items-center justify-center rounded-md text-neutral-800 shadow-lg"
            onClick={(e) => {
              e.stopPropagation()
              setLightboxSrc(null)
            }}
            aria-label="Close preview"
          >
            <X className="size-5" strokeWidth={2} aria-hidden />
          </button>
          <img
            src={lightboxSrc}
            alt="Enlarged result"
            className="max-h-[min(92vh,1800px)] max-w-[min(94vw,1800px)] cursor-default object-contain shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      ) : null}
      <div
        ref={scrollRef}
        className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden border-b border-[#d4d4d4] bg-[#f0f0f0] p-2"
      >
        {messages.length === 0 ? (
          <p className="px-1 text-[11px] leading-relaxed text-neutral-500">
            Each run sends a snapshot of your <span className="font-medium text-neutral-700">drawing on the left</span>{" "}
            (floating text is merged into that snapshot for the request only — your canvas stays as-is). Pick{" "}
            <strong className="text-neutral-800">Gemini</strong> for Google (Nano Banana),{" "}
            <strong className="text-neutral-800">Image 2</strong> for OpenAI, or <strong className="text-neutral-800">Meshy</strong>{" "}
            for 3D. Image results appear below with a <strong className="text-neutral-800">Download</strong> button.
          </p>
        ) : (
          <ul className="flex list-none flex-col gap-3 p-0">
            {messages.map((msg) => (
              <li key={msg.id} className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}>
                {msg.role === "user" ? (
                  <div className="max-w-[92%] rounded-lg border border-[#c6c6c6] bg-[#e8e8e8] px-2.5 py-1.5 text-left text-xs text-neutral-800 shadow-sm">
                    <div className="mb-0.5 text-[10px] uppercase tracking-wide text-neutral-500">
                      You · {modelShortLabel(msg.mode)}
                    </div>
                    <div className="whitespace-pre-wrap break-words">{msg.text}</div>
                  </div>
                ) : (
                  <div className="max-w-[94%] rounded-lg border border-[#c6c6c6] bg-white px-2 py-2 text-xs text-neutral-800 shadow-sm">
                    <div className="mb-1 text-[10px] uppercase tracking-wide text-neutral-500">Result</div>
                    {"error" in msg && msg.error ? (
                      <div className="rounded border border-red-200 bg-red-50 px-2 py-1 text-[11px] text-red-900">
                        {msg.error}
                      </div>
                    ) : null}
                    {"imageSrc" in msg && msg.imageSrc ? (
                      <div className="mt-1 space-y-1.5">
                        <button
                          type="button"
                          className="block w-full cursor-zoom-in rounded border border-neutral-200 p-0 text-left transition-opacity hover:opacity-90 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                          onClick={() => setLightboxSrc(msg.imageSrc!)}
                          title="Click to enlarge"
                        >
                          <img
                            src={msg.imageSrc}
                            alt="Generated from your drawing — click to enlarge"
                            className="max-h-48 w-full object-contain"
                          />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            downloadDataUrl(
                              msg.imageSrc!,
                              msg.mode === "gpt-edit" ? "openai-image-edit.png" : "gemini-generated.png"
                            )
                          }
                          className="paint-glass-tool-btn-active inline-flex items-center gap-1.5 rounded-md border border-[#9a9a9a] px-2 py-1 text-[11px] font-medium text-neutral-800"
                        >
                          Download PNG
                        </button>
                      </div>
                    ) : null}
                    {"meshyThumb" in msg && msg.meshyThumb ? (
                      <button
                        type="button"
                        className="mt-1 block w-full max-w-full cursor-zoom-in rounded border border-neutral-200 p-0 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                        onClick={() => setLightboxSrc(msg.meshyThumb!)}
                        title="Click to enlarge preview"
                      >
                        <img
                          src={msg.meshyThumb}
                          alt="Meshy preview — click to enlarge"
                          className="max-h-40 w-full object-contain"
                        />
                      </button>
                    ) : null}
                    {"meshyGlb" in msg && msg.meshyGlb ? (
                      <a
                        href={msg.meshyGlb}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="mt-1 inline-block text-[11px] font-medium text-blue-800 underline"
                      >
                        Download GLB
                      </a>
                    ) : null}
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
        {loading ? (
          <div className="mt-2 flex items-center gap-2 px-1 text-[11px] text-neutral-500">
            <Loader2 className="size-3.5 animate-spin shrink-0" aria-hidden />
            Using your canvas…
          </div>
        ) : null}
      </div>

      <div className="shrink-0 border-t border-[#b0b0b0] bg-[#dcdcdc] p-2 shadow-[0_-1px_0_rgba(0,0,0,0.06)]">
        <div className="mb-1.5 flex items-center justify-between gap-2">
          <span className="text-[10px] font-semibold uppercase tracking-wide text-neutral-500">Message</span>
          {messages.length > 0 ? (
            <button
              type="button"
              className="text-[10px] font-medium text-neutral-600 underline hover:text-neutral-800"
              onClick={() => {
                setMessages([])
                setError(null)
              }}
            >
              Clear chat
            </button>
          ) : null}
        </div>
        <div className="flex flex-col gap-2">
          <Select value={mode} onValueChange={(v) => setMode(v as AiImageRunMode)}>
            <SelectTrigger
              size="sm"
              className="h-8 w-full max-w-none border-[#b0b0b0] bg-[#fafafa] text-xs text-neutral-800 shadow-none"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent className="border-[#b0b0b0] bg-[#fafafa]">
              {MODE_OPTIONS.map((o) => (
                <SelectItem key={o.value} value={o.value} className="text-xs">
                  {o.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <textarea
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder={placeholderFor(mode)}
            rows={2}
            className="w-full resize-none rounded-md border border-[#b0b0b0] bg-[#fafafa] px-2 py-1.5 text-xs text-neutral-800 placeholder:text-neutral-400"
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault()
                if (!runDisabled) void run()
              }
            }}
          />

          {error ? (
            <div className="rounded border border-red-300 bg-red-50 px-2 py-1 text-[11px] text-red-900">{error}</div>
          ) : null}

          <button
            type="button"
            disabled={runDisabled}
            onClick={() => void run()}
            className="paint-glass-tool-btn-active flex items-center justify-center gap-2 rounded-md border border-[#9a9a9a] px-2 py-1.5 text-xs font-medium text-neutral-800 disabled:opacity-40"
          >
            {loading ? <Loader2 className="size-3.5 animate-spin" aria-hidden /> : null}
            {loading ? "Sending…" : "Send"}
          </button>
        </div>
      </div>
    </div>
  )
}
