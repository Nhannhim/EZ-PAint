import { NextRequest } from "next/server"

export const runtime = "nodejs"

const DEFAULT_GEN_MODEL = "gpt-image-2"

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

/** Text → image → base64 PNG (GPT Image by default; DALL·E 3 if model env starts with dall-e). */
export async function POST(req: NextRequest) {
  let body: { prompt: string; apiKey?: string }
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
  if (!prompt) {
    return Response.json({ error: "prompt required" }, { status: 400 })
  }

  const model =
    (typeof process.env.OPENAI_IMAGE_GENERATE_MODEL === "string" && process.env.OPENAI_IMAGE_GENERATE_MODEL.trim()) ||
    DEFAULT_GEN_MODEL

  const isDalle = model.startsWith("dall-e")

  const genBody = isDalle
    ? {
        model,
        prompt: prompt.slice(0, 4000),
        n: 1,
        size: "1024x1024",
        response_format: "b64_json",
        quality: "standard",
      }
    : (() => {
        const o: Record<string, unknown> = {
          model,
          prompt: prompt.slice(0, 4000),
        }
        const size = process.env.OPENAI_IMAGE_GENERATE_SIZE?.trim()
        if (size) o.size = size
        const q = process.env.OPENAI_IMAGE_GENERATE_QUALITY?.trim()
        if (q === "low" || q === "medium" || q === "high" || q === "auto") o.quality = q
        return o
      })()

  const r = await fetch("https://api.openai.com/v1/images/generations", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(genBody),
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
      { error: openAiErrorMessage(json, raw.slice(0, 400) || "Image generation failed") },
      { status: r.status }
    )
  }

  const b64 = extractB64FromImagesResponse(json)
  if (!b64) {
    return Response.json({ error: "No image in response" }, { status: 502 })
  }

  return Response.json({ b64_json: b64 })
}
