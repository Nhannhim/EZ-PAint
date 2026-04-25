import { NextRequest } from "next/server"

export const runtime = "nodejs"

/** Default model for canvas edits (DALL·E is deprecated for many keys — use GPT Image). */
const DEFAULT_EDIT_MODEL = "gpt-image-2"

function extractB64FromImagesResponse(json: unknown): string | null {
  if (!json || typeof json !== "object") return null
  const data = (json as { data?: unknown }).data
  if (!Array.isArray(data) || data.length === 0) return null
  const first = data[0]
  if (!first || typeof first !== "object") return null
  const b64 = (first as { b64_json?: string }).b64_json
  return typeof b64 === "string" && b64.length > 0 ? b64 : null
}

function openAiErrorMessage(json: unknown, fallback: string): string {
  if (!json || typeof json !== "object") return fallback
  const err = (json as { error?: { message?: string } }).error
  if (err && typeof err.message === "string" && err.message.trim()) return err.message.trim()
  return fallback
}

/** Image edits: transform the canvas PNG using a text prompt (OpenAI Images API). */
export async function POST(req: NextRequest) {
  let body: { prompt: string; imageBase64: string; apiKey?: string }
  try {
    body = await req.json()
  } catch {
    return Response.json({ error: "Invalid JSON" }, { status: 400 })
  }

  const apiKey =
    (typeof body.apiKey === "string" && body.apiKey.trim()) || process.env.OPENAI_API_KEY || ""
  if (!apiKey) {
    return Response.json(
      { error: "Add an OpenAI API key in Plugins or set OPENAI_API_KEY in .env.local." },
      { status: 503 }
    )
  }

  const prompt = typeof body.prompt === "string" ? body.prompt.trim() : ""
  const b64 = typeof body.imageBase64 === "string" ? body.imageBase64.replace(/^data:image\/\w+;base64,/, "") : ""

  if (!prompt || !b64) {
    return Response.json({ error: "prompt and imageBase64 required" }, { status: 400 })
  }

  let buffer: Buffer
  try {
    buffer = Buffer.from(b64, "base64")
  } catch {
    return Response.json({ error: "Invalid base64 image" }, { status: 400 })
  }

  if (buffer.length > 50 * 1024 * 1024) {
    return Response.json({ error: "Image too large (max 50MB)" }, { status: 400 })
  }

  const model =
    (typeof process.env.OPENAI_IMAGE_EDIT_MODEL === "string" && process.env.OPENAI_IMAGE_EDIT_MODEL.trim()) ||
    DEFAULT_EDIT_MODEL

  const form = new FormData()
  form.append("model", model)
  form.append("prompt", prompt.slice(0, 4000))
  form.append("image", new Blob([buffer], { type: "image/png" }), "canvas.png")

  // DALL·E 2 / 3 use extra fields; GPT Image models use size (and optional quality).
  if (model.startsWith("dall-e")) {
    form.append("n", "1")
    form.append("size", "1024x1024")
    form.append("response_format", "b64_json")
  } else {
    form.append("size", "1024x1024")
    const q = process.env.OPENAI_IMAGE_EDIT_QUALITY?.trim()
    if (q === "low" || q === "medium" || q === "high" || q === "auto") {
      form.append("quality", q)
    }
  }

  const r = await fetch("https://api.openai.com/v1/images/edits", {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}` },
    body: form,
  })

  const raw = await r.text()
  let json: unknown = null
  try {
    json = raw ? JSON.parse(raw) : null
  } catch {
    return Response.json({ error: raw.slice(0, 500) || "Invalid response from OpenAI" }, { status: r.status || 502 })
  }

  if (!r.ok) {
    return Response.json(
      { error: openAiErrorMessage(json, raw.slice(0, 400) || "Image edit failed") },
      { status: r.status }
    )
  }

  const outB64 = extractB64FromImagesResponse(json)
  if (!outB64) {
    return Response.json(
      { error: "No image in model response. Check OPENAI_IMAGE_EDIT_MODEL and account image access." },
      { status: 502 }
    )
  }

  return Response.json({ b64_json: outB64 })
}
