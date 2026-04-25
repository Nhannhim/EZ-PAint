import { NextRequest } from "next/server"

export const runtime = "nodejs"

/**
 * Default: Gemini 2.5 Flash Image ("Nano Banana"). Override with GEMINI_NATIVE_IMAGE_MODEL.
 * Examples: gemini-2.5-flash-image, gemini-3.1-flash-image-preview
 */
const DEFAULT_IMAGE_MODEL = "gemini-2.5-flash-image"

function collectAllImageB64(obj: unknown, depth = 0, out: string[] = []): string[] {
  if (depth > 35 || obj == null) return out
  if (typeof obj !== "object") return out
  const o = obj as Record<string, unknown>

  const inline = o.inlineData ?? o.inline_data
  if (inline && typeof inline === "object") {
    const blob = inline as Record<string, unknown>
    const mime = String(blob.mimeType ?? blob.mime_type ?? "")
    const data = blob.data
    if (typeof data === "string" && data.length > 80 && (mime.includes("image") || mime === "")) {
      out.push(data)
    }
  }

  if (Array.isArray(o.parts)) {
    for (const p of o.parts) collectAllImageB64(p, depth + 1, out)
  }
  if (o.content) collectAllImageB64(o.content, depth + 1, out)
  if (Array.isArray(o.candidates)) {
    for (const c of o.candidates) collectAllImageB64(c, depth + 1, out)
  }
  for (const v of Object.values(o)) {
    if (typeof v === "object" && v !== null) collectAllImageB64(v, depth + 1, out)
  }
  return out
}

function pickBestImageB64(json: unknown): string | null {
  const all = collectAllImageB64(json)
  if (all.length === 0) return null
  return all.reduce((a, b) => (b.length > a.length ? b : a))
}

/** Gemini native image: user drawing (PNG) + text → new image (b64). */
export async function POST(req: NextRequest) {
  let body: { prompt: string; imageBase64: string; apiKey?: string; model?: string }
  try {
    body = await req.json()
  } catch {
    return Response.json({ error: "Invalid JSON" }, { status: 400 })
  }

  const apiKey =
    (typeof body.apiKey === "string" && body.apiKey.trim()) ||
    process.env.GEMINI_API_KEY ||
    process.env.GOOGLE_AI_API_KEY ||
    ""
  if (!apiKey) {
    return Response.json(
      {
        error:
          "Add a Google AI key in Plugins (Gemini / Nano Banana) or set GEMINI_API_KEY / GOOGLE_AI_API_KEY in .env.local.",
      },
      { status: 503 }
    )
  }

  const prompt = typeof body.prompt === "string" ? body.prompt.trim() : ""
  const rawB64 =
    typeof body.imageBase64 === "string" ? body.imageBase64.replace(/^data:image\/\w+;base64,/, "") : ""

  if (!prompt) {
    return Response.json({ error: "prompt required" }, { status: 400 })
  }
  if (!rawB64) {
    return Response.json({ error: "imageBase64 required" }, { status: 400 })
  }

  const modelId =
    (typeof body.model === "string" && body.model.trim()) ||
    process.env.GEMINI_NATIVE_IMAGE_MODEL?.trim() ||
    DEFAULT_IMAGE_MODEL

  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(modelId)}:generateContent?key=${encodeURIComponent(apiKey)}`

  const userText = `${prompt}\n\nUse the attached image as the reference drawing to modify or reinterpret according to the request above.`

  /** Google REST: snake `inline_data` in parts + camel `generationConfig` is the usual mix. */
  const payload = {
    contents: [
      {
        role: "user",
        parts: [
          { text: userText },
          {
            inline_data: {
              mime_type: "image/png",
              data: rawB64,
            },
          },
        ],
      },
    ],
    generationConfig: {
      responseModalities: ["IMAGE", "TEXT"],
      temperature: 0.4,
    },
  }

  const r = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  })

  const raw = await r.text()

  let json: unknown = null
  try {
    json = raw ? JSON.parse(raw) : null
  } catch {
    return Response.json({ error: raw.slice(0, 400) || "Invalid response from Google" }, { status: r.status || 502 })
  }

  if (!r.ok) {
    const msg =
      json && typeof json === "object" && "error" in json
        ? String((json as { error?: { message?: string } }).error?.message || raw.slice(0, 400))
        : raw.slice(0, 400)
    return Response.json({ error: msg || "Gemini image request failed" }, { status: r.status })
  }

  const b64 = pickBestImageB64(json)
  if (!b64) {
    return Response.json(
      {
        error:
          "No image in Gemini response. Try GEMINI_NATIVE_IMAGE_MODEL=gemini-3.1-flash-image-preview or check model access in AI Studio.",
      },
      { status: 502 }
    )
  }

  return Response.json({ b64_json: b64 })
}
