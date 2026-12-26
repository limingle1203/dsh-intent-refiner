/**
 * LLM-backed refine providers. `llm` reuses the host's configured model via
 * `ctx.llm`; `openai` and `ollama` are plain HTTP clients for self-hosted or
 * OpenAI-compatible endpoints. All three ask for a JSON intent and render it
 * through {@link render}, falling back to the rule provider on any failure.
 * @module dsh-intent-refiner/engine/providers
 */

import type { Context } from '@deepseek-ai/cordis'
import {
  BlockAssembler,
  type FinishReason,
  type GenerateOptions,
  type RequestUserInput,
} from '@deepseek-ai/dsh-llm'
import { render, ruleIntent, type RefineIntent, type RefineResult } from './refine.js'

/** JSON shape the model is asked to return. */
interface IntentJson {
  goal?: string
  subtasks?: string[]
  constraints?: string[]
  clarifications?: string[]
  risk?: RefineIntent['risk']
}

const SYSTEM_PROMPT = [
  'You rewrite a vague, conversational request into a structured, executable instruction.',
  'Return JSON only, with this exact shape:',
  '{"goal":"one-sentence objective","subtasks":["ordered steps"],"constraints":["explicit and implied rules"],"clarifications":["open questions, empty if none"],"risk":"low|medium|high"}',
  'Never invent facts. When information is missing, put it in clarifications, do not guess.',
].join('\n')

function toIntent(json: IntentJson, fallback: RefineIntent): RefineIntent {
  if (typeof json.goal !== 'string' || json.goal.trim() === '') return fallback
  return {
    goal: json.goal.trim(),
    subtasks: Array.isArray(json.subtasks) ? json.subtasks.filter((s) => typeof s === 'string') : [],
    constraints: Array.isArray(json.constraints) ? json.constraints.filter((s) => typeof s === 'string') : [],
    clarifications: Array.isArray(json.clarifications) ? json.clarifications.filter((s) => typeof s === 'string') : [],
    risk: json.risk === 'high' || json.risk === 'low' ? json.risk : fallback.risk,
  }
}

function parseJson(text: string): IntentJson | undefined {
  const trimmed = text.trim().replace(/^```(?:json)?/u, '').replace(/```$/u, '').trim()
  try {
    return JSON.parse(trimmed) as IntentJson
  } catch {
    return undefined
  }
}

function finishReason(chunk: unknown): FinishReason | undefined {
  if (typeof chunk === 'object' && chunk !== null && (chunk as { type?: string }).type === 'finish') {
    return (chunk as { reason?: FinishReason }).reason
  }
  return undefined
}

/** Call the host's configured model through the DSH LLM runtime. */
async function llmIntent(ctx: Context, text: string, model: string, llmProvider: string, maxTokens: number, signal: AbortSignal): Promise<RefineIntent> {
  const fallback = ruleIntent(text)
  const llm = ctx.get('llm')
  if (llm === undefined) return fallback
  const prepared = await llm.prepareCall({ provider: llmProvider, model, maxTokens }, signal)
  signal.throwIfAborted()
  const messages: RequestUserInput[] = [{ role: 'user', content: [{ type: 'text', text }] }]
  const options = { ...prepared.config, system: SYSTEM_PROMPT, messages, signal } as GenerateOptions
  const assembler = new BlockAssembler()
  let terminal: FinishReason | undefined
  for await (const chunk of prepared.stream(options)) {
    signal.throwIfAborted()
    assembler.push(chunk)
    terminal = finishReason(chunk) ?? terminal
  }
  if (terminal?.kind !== 'stop') return fallback
  const raw = assembler.blocks().filter((block) => block.type === 'text').map((block) => block.text).join('')
  const json = parseJson(raw)
  if (json === undefined) return fallback
  return toIntent(json, fallback)
}

/** OpenAI-compatible `/chat/completions` endpoint. */
async function openAiIntent(text: string, baseUrl: string, apiKey: string, model: string, signal: AbortSignal): Promise<RefineIntent> {
  const fallback = ruleIntent(text)
  const response = await fetch(`${baseUrl.replace(/\/$/u, '')}/chat/completions`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      ...(apiKey ? { authorization: `Bearer ${apiKey}` } : {}),
    },
    body: JSON.stringify({
      model,
      messages: [
        { role: 'system', content: SYSTEM_PROMPT },
        { role: 'user', content: text },
      ],
      response_format: { type: 'json_object' },
      temperature: 0.2,
    }),
    signal,
  })
  if (!response.ok) return fallback
  const data = await response.json() as { choices?: { message?: { content?: string } }[] }
  const raw = data.choices?.[0]?.message?.content ?? ''
  const json = parseJson(raw)
  return json === undefined ? fallback : toIntent(json, fallback)
}

/** Local Ollama `/api/chat` endpoint. */
async function ollamaIntent(text: string, baseUrl: string, model: string, signal: AbortSignal): Promise<RefineIntent> {
  const fallback = ruleIntent(text)
  const response = await fetch(`${baseUrl.replace(/\/$/u, '')}/api/chat`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      model,
      messages: [
        { role: 'system', content: SYSTEM_PROMPT },
        { role: 'user', content: text },
      ],
      format: 'json',
      stream: false,
    }),
    signal,
  })
  if (!response.ok) return fallback
  const data = await response.json() as { message?: { content?: string } }
  const raw = data.message?.content ?? ''
  const json = parseJson(raw)
  return json === undefined ? fallback : toIntent(json, fallback)
}

export interface RefineConfig {
  provider: string
  model: string
  llmProvider: string
  baseUrl: string
  apiKey: string
  timeoutMs: number
}

/**
 * Build the provider-aware refine function. `ctx` is required only for the
 * `llm` provider; the others are plain HTTP and work without it.
 */
export function createRefiner(ctx: Context | undefined, config: RefineConfig) {
  return async (text: string, riskLevel: string): Promise<RefineResult> => {
    const original = text
    let intent: RefineIntent
    if (config.provider === 'llm' && ctx !== undefined) {
      intent = await llmIntent(ctx, text, config.model, config.llmProvider, 1024, AbortSignal.timeout(config.timeoutMs))
    } else if (config.provider === 'openai') {
      intent = await openAiIntent(text, config.baseUrl, config.apiKey, config.model, AbortSignal.timeout(config.timeoutMs))
    } else if (config.provider === 'ollama') {
      intent = await ollamaIntent(text, config.baseUrl, config.model, AbortSignal.timeout(config.timeoutMs))
    } else {
      intent = ruleIntent(text)
    }
    void riskLevel
    return { original, rewritten: render(intent), intent, channel: 'full' }
  }
}
