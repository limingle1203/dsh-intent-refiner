/**
 * Intent refiner for DeepSeek Harness.
 * Decomposes ambiguous user input and rewrites it into an executable instruction,
 * gated by an opt-in config switch (default off).
 *
 * M1: the "direct" path rewrites the incoming user message on the first step via
 * the `agent/pre-step` waterfall. Refine engine supports rule / llm / openai / ollama.
 * Preview-card UI and the composer switch land in M3.
 * @module dsh-intent-refiner
 */

import type { Context } from '@deepseek-ai/cordis'
import z from '@deepseek-ai/schemastery'
import { createUserMessage } from '@deepseek-ai/dsh-llm'
import type { PreStepDecision } from '@deepseek-ai/dsh-agent'
import { shouldSkip } from './engine/refine.js'
import { createRefiner } from './engine/providers.js'

/** Custom message source kind: marks rewritten messages so downstream hooks can skip re-refining. */
declare module '@deepseek-ai/dsh-llm' {
  interface MessageSourceMap {
    'intent-refiner': { kind: 'intent-refiner' }
  }
}

/** Cordis plugin name used by loader diagnostics. */
export const name = 'dsh-intent-refiner'

/** Services consumed by this plugin. */
export const inject = ['agents', 'llm'] as const

/** Plugin configuration, editable from the settings card. */
export interface Config {
  /** Master switch. Off = zero interference (default). */
  enabled: boolean
  /** 'direct' rewrites and sends in place; 'preview' shows a confirm card (M3). */
  mode: string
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
  /** Refine timeout in milliseconds; on timeout the input is sent unchanged. */
  timeoutMs: number
}

/** Schemastery validation for {@link Config}. */
export const Config: z<Config> = z.object({
  enabled: z.boolean().default(false),
  mode: z.string().default('direct'),
  riskLevel: z.string().default('balanced'),
  provider: z.string().default('rule'),
  model: z.string().default(''),
  llmProvider: z.string().default('deepseek'),
  baseUrl: z.string().default(''),
  apiKey: z.string().default(''),
  timeoutMs: z.number().default(1500),
})

/**
 * Registers a prepended `agent/pre-step` listener for the lifetime of `ctx`.
 * On the first step of a turn, it collects the incoming user message, refines it
 * when needed, and swaps in the rewritten text. Kept passive while disabled.
 */
export function apply(ctx: Context, config: Config): void {
  if (!config.enabled) return
  const refiner = createRefiner(ctx, config)

  ctx.on('agent/pre-step', async (
    { step, signal },
    next,
  ): Promise<PreStepDecision> => {
    const decision = await next()
    if (decision.kind === 'reject' || step !== 1 || signal.aborted) return decision

    // Collect text from incoming user-sourced messages.
    const userIndexes: number[] = []
    let text = ''
    decision.messages.forEach((message, index) => {
      if (message.source?.kind !== 'user') return
      const joined = message.content
        .map((block: { type: string; text?: string }) => (block.type === 'text' ? block.text ?? '' : ''))
        .join('\n')
      text += text ? `\n${joined}` : joined
      userIndexes.push(index)
    })

    if (text.trim() === '' || shouldSkip(text)) return decision
    if (config.mode !== 'direct') return decision // preview path handled by client UI (M3)

    const result = await refiner(text, config.riskLevel)
    if (result.rewritten === '') return decision

    const rewritten = createUserMessage({
      content: [{ type: 'text', text: result.rewritten }],
      source: { kind: 'intent-refiner' },
    })
    const remaining = decision.messages.filter((_, index) => !userIndexes.includes(index))
    return { ...decision, messages: [rewritten, ...remaining] }
  }, { prepend: true })
}
