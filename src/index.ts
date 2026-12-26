/**
 * Intent refiner for DeepSeek Harness — host half (v0.3.0, manual converter).
 *
 * The user pastes what they want to say into the dock panel (client.js); the
 * model turns it into a clear, self-contained message; the user copies it and
 * pastes it into the chat themselves. Nothing is rewritten automatically, and
 * no message is sent from here.
 *
 * Route: POST /plugin/dsh-intent-refiner/refine  { text } → { original, rewritten, intent, channel }
 * @module dsh-intent-refiner
 */

import type { Context } from '@deepseek-ai/cordis'
import z from '@deepseek-ai/schemastery'
import { createRefiner } from './engine/providers.js'

/** Cordis plugin name used by loader diagnostics. */
export const name = 'dsh-intent-refiner'

/** Services consumed by this plugin. */
export const inject = ['agents', 'llm'] as const

/** Plugin configuration, editable from the settings card. */
export interface Config {
  /** Risk threshold that decides when a clarification is required. */
  riskLevel: string
  /** Refine engine provider: rule / llm / openai / ollama. */
  provider: string
  /** Model id used by llm / openai / ollama providers. */
  model: string
  /** Provider route for the `llm` provider (e.g. "deepseek"). */
  llmProvider: string
  /** Base URL for the `openai` (e.g. https://api.openai.com/v1) or `ollama` provider. */
  baseUrl: string
  /** API key for the `openai` provider. */
  apiKey: string
  /** Max tokens for the refine call. */
  maxTokens: number
  /** Refine timeout in milliseconds. */
  timeoutMs: number
}

/** Schemastery validation for {@link Config}. */
export const Config: z<Config> = z.object({
  provider: z.string().default('llm'),
  model: z.string().default(''),
  llmProvider: z.string().default(''),
  baseUrl: z.string().default(''),
  apiKey: z.string().default(''),
  maxTokens: z.number().default(512),
  timeoutMs: z.number().default(12000),
  riskLevel: z.string().default('balanced'),
})

/** Send a JSON response on a `webServer` route. */
function sendJson(res: { statusCode: number; setHeader(name: string, value: string): void; end(body?: string): void }, status: number, payload: unknown): void {
  res.statusCode = status
  res.setHeader('content-type', 'application/json; charset=utf-8')
  res.setHeader('cache-control', 'no-store')
  res.end(JSON.stringify(payload))
}

/** Buffer a small request body with a hard ceiling; returns undefined when exceeded. */
async function readBody(req: AsyncIterable<Uint8Array> & { resume?: () => void }): Promise<string | undefined> {
  const chunks: Uint8Array[] = []
  let size = 0
  for await (const chunk of req) {
    size += chunk.byteLength
    if (size > 64 * 1024) {
      req.resume?.()
      return undefined
    }
    chunks.push(chunk)
  }
  const total = chunks.reduce((n, c) => n + c.byteLength, 0)
  const merged = new Uint8Array(total)
  let offset = 0
  for (const c of chunks) {
    merged.set(c, offset)
    offset += c.byteLength
  }
  return new TextDecoder().decode(merged)
}

/** Lazily read a service off the context (tolerates property and `get()` forms). */
function getService(ctx: Context, name: string): unknown {
  try {
    const value = (ctx as unknown as Record<string, unknown>)[name]
    if (value !== undefined) return value
  } catch {}
  try {
    const getter = (ctx as { get?: (name: string) => unknown }).get
    return typeof getter === 'function' ? getter(name) : undefined
  } catch {
    return undefined
  }
}

/** Minimal shape of the DSH `webServer` service consumed by this plugin. */
interface WebServerLike {
  register(route: { kind: 'exact'; path: string; handler: (req: unknown, res: unknown) => void | Promise<void> }): void | (() => void)
}

export function apply(ctx: Context, config: Config): void {
  const refiner = createRefiner(ctx as never, config as never)
  // Same-origin route consumed by the browser half (client.js).
  const webServer = getService(ctx, 'webServer') as WebServerLike | undefined
  if (webServer && typeof webServer.register === 'function') {
    ctx.effect(() => {
      const disposeRoutes: (() => void)[] = []
      const register = (path: string, handler: (req: unknown, res: unknown) => void | Promise<void>): void => {
        const dispose = webServer.register({ kind: 'exact', path, handler })
        if (typeof dispose === 'function') disposeRoutes.push(dispose)
      }
      // Manual conversion on demand (the dock panel's "改写" button).
      register('/plugin/dsh-intent-refiner/refine', async (req, res) => {
        const r = req as { method?: string }
        const w = res as { statusCode: number; setHeader(name: string, value: string): void; end(body?: string): void }
        if (r.method !== 'POST') {
          w.statusCode = 405
          w.setHeader('allow', 'POST')
          w.end()
          return
        }
        const raw = await readBody(req as AsyncIterable<Uint8Array>)
        let text = ''
        if (raw !== undefined) {
          try {
            const body = (raw.trim() === '' ? {} : JSON.parse(raw)) as { text?: unknown }
            if (typeof body.text === 'string') text = body.text
          } catch {}
        }
        if (text.trim() === '') {
          sendJson(w, 400, { error: 'empty text' })
          return
        }
        const result = await refiner(text, config.riskLevel)
        sendJson(w, 200, result)
      })
      return () => {
        for (const dispose of disposeRoutes) {
          try {
            dispose()
          } catch {}
        }
      }
    })
  }
}
