import { NextRequest } from "next/server"

export const runtime = "nodejs"

const MESHY_BASE = "https://api.meshy.ai/openapi/v1/image-to-3d"

/** Create Image→3D task (canvas as data URI). */
export async function POST(req: NextRequest) {
  let body: { imageBase64: string; texture_prompt?: string; apiKey?: string }
  try {
    body = await req.json()
  } catch {
    return Response.json({ error: "Invalid JSON" }, { status: 400 })
  }

  const apiKey =
    (typeof body.apiKey === "string" && body.apiKey.trim()) || process.env.MESHY_API_KEY || ""
  if (!apiKey) {
    return Response.json(
      { error: "Add a Meshy API key in Plugins or set MESHY_API_KEY in .env.local." },
      { status: 503 }
    )
  }

  const raw = typeof body.imageBase64 === "string" ? body.imageBase64.replace(/^data:image\/\w+;base64,/, "") : ""
  if (!raw) {
    return Response.json({ error: "imageBase64 required" }, { status: 400 })
  }

  const image_url = `data:image/png;base64,${raw}`
  const payload: Record<string, unknown> = { image_url }
  const tp = typeof body.texture_prompt === "string" ? body.texture_prompt.trim() : ""
  if (tp) payload.texture_prompt = tp.slice(0, 600)

  const r = await fetch(MESHY_BASE, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
  })

  const json = await r.json().catch(() => null)
  if (!r.ok) {
    const msg =
      json && typeof json === "object" && "message" in json
        ? String((json as { message?: string }).message)
        : JSON.stringify(json)
    return Response.json({ error: msg || "Meshy request failed" }, { status: r.status })
  }

  const taskId = (json as { result?: string })?.result
  if (!taskId) {
    return Response.json({ error: "No task id from Meshy" }, { status: 502 })
  }

  return Response.json({ taskId })
}

/** Poll Meshy task status (returns model_urls when succeeded). */
export async function GET(req: NextRequest) {
  const apiKey = req.headers.get("x-meshy-api-key")?.trim() || process.env.MESHY_API_KEY || ""
  if (!apiKey) {
    return Response.json(
      { error: "Meshy poll requires x-meshy-api-key header or MESHY_API_KEY in .env.local." },
      { status: 503 }
    )
  }

  const taskId = req.nextUrl.searchParams.get("taskId")
  if (!taskId) {
    return Response.json({ error: "taskId query required" }, { status: 400 })
  }

  const r = await fetch(`${MESHY_BASE}/${encodeURIComponent(taskId)}`, {
    headers: { Authorization: `Bearer ${apiKey}` },
  })

  const json = await r.json().catch(() => null)
  if (!r.ok) {
    return Response.json({ error: JSON.stringify(json) }, { status: r.status })
  }

  return Response.json(json)
}
