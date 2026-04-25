import { NextRequest } from "next/server"

export const runtime = "nodejs"

function findBytesBase64(obj: unknown): string | null {
  if (obj == null) return null
  if (typeof obj === "string" && obj.length > 100 && /^[A-Za-z0-9+/=]+$/.test(obj.slice(0, 80))) {
    return obj
  }
  if (typeof obj !== "object") return null
  const o = obj as Record<string, unknown>
  if (typeof o.bytesBase64Encoded === "string") return o.bytesBase64Encoded
  if (typeof o.bytes_base64_encoded === "string") return o.bytes_base64_encoded
  for (const v of Object.values(o)) {
    const found = findBytesBase64(v)
    if (found) return found
  }
  return null
}

/** Google Imagen via Gemini API (same key as AI Studio). */
export async function POST(req: NextRequest) {
  let body: { prompt: string; model?: string; apiKey?: string }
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
          "Add a Google AI key in Plugins (Nano Banana) or set GEMINI_API_KEY / GOOGLE_AI_API_KEY in .env.local.",
      },
      { status: 503 }
    )
  }

  const prompt = typeof body.prompt === "string" ? body.prompt.trim() : ""
  if (!prompt) {
    return Response.json({ error: "prompt required" }, { status: 400 })
  }

  const modelId =
    body.model ||
    process.env.IMAGEN_MODEL ||
    "imagen-4.0-generate-001"

  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(modelId)}:predict?key=${encodeURIComponent(apiKey)}`

  const r = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      instances: [{ prompt: prompt.slice(0, 2000) }],
      parameters: { sampleCount: 1 },
    }),
  })

  const json = await r.json().catch(() => null)
  if (!r.ok) {
    const msg =
      json && typeof json === "object" && "error" in json
        ? String((json as { error?: { message?: string; status?: string } }).error?.message || JSON.stringify(json))
        : JSON.stringify(json)
    return Response.json({ error: msg }, { status: r.status })
  }

  const b64 = findBytesBase64(json)
  if (!b64) {
    return Response.json(
      { error: "Could not read image from Imagen response. Check IMAGEN_MODEL and API access." },
      { status: 502 }
    )
  }

  return Response.json({ b64_json: b64 })
}
