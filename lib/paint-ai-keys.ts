const OPENAI = "mspaint.plugin.openai_api_key"
const GEMINI = "mspaint.plugin.gemini_api_key"
const MESHY = "mspaint.plugin.meshy_api_key"

function read(key: string): string {
  if (typeof window === "undefined") return ""
  try {
    return localStorage.getItem(key) ?? ""
  } catch {
    return ""
  }
}

function write(key: string, value: string): void {
  if (typeof window === "undefined") return
  try {
    const v = value.trim()
    if (v) localStorage.setItem(key, v)
    else localStorage.removeItem(key)
  } catch {
    /* ignore quota */
  }
}

function remove(key: string): void {
  if (typeof window === "undefined") return
  try {
    localStorage.removeItem(key)
  } catch {
    /* ignore */
  }
}

export function getOpenAiPluginKey(): string {
  return read(OPENAI)
}

export function setOpenAiPluginKey(value: string): void {
  write(OPENAI, value)
}

export function clearOpenAiPluginKey(): void {
  remove(OPENAI)
}

export function getGeminiPluginKey(): string {
  return read(GEMINI)
}

export function setGeminiPluginKey(value: string): void {
  write(GEMINI, value)
}

export function clearGeminiPluginKey(): void {
  remove(GEMINI)
}

export function getMeshyPluginKey(): string {
  return read(MESHY)
}

export function setMeshyPluginKey(value: string): void {
  write(MESHY, value)
}

export function clearMeshyPluginKey(): void {
  remove(MESHY)
}
