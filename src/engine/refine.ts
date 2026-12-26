/**
 * Refine pipeline core: turn a casual message into a self-contained instruction
 * the user can paste to an AI assistant. Providers share this contract and
 * render path.
 * @module dsh-intent-refiner/engine
 */

export interface RefineIntent {
  /** Ready-to-paste message. Optional: older providers only fill goal. */
  rewritten?: string
  goal: string
  subtasks: string[]
  constraints: string[]
  clarifications: string[]
  risk: 'low' | 'medium' | 'high'
}

export interface RefineResult {
  original: string
  rewritten: string
  intent: RefineIntent
  channel: 'identity' | 'full'
}

export interface RefineOptions {
  provider: string
  riskLevel: string
}

/** Whole messages that carry nothing to clarify. */
const SMALL_TALK = new Set([
  '你好', '早', '早安', '晚安', '在吗', '在呢', '嗯', '嗯嗯', '好的', '好', '谢谢', '哈哈',
  '哈哈哈哈', '念念', 'ok', 'OK', '收到', '行', '可以',
])

/** Commands, code, or already-structured prompts pass through untouched. */
const STRUCTURED = /^(?:\/|`|【|#)/u

/**
 * Fast channel gate: skip messages that have nothing to clarify, or that are
 * commands / code / already-structured. Kept for compatibility; the manual
 * converter does not need it.
 */
export function shouldSkip(text: string): boolean {
  const trimmed = text.trim()
  if (trimmed.length <= 6) return true
  if (STRUCTURED.test(trimmed)) return true
  return SMALL_TALK.has(trimmed)
}

function deriveGoal(text: string): string {
  return text.replace(/[，。！？、；\s]+$/u, '')
}

/**
 * Render the final text to paste. New-model output carries `intent.rewritten`
 * (one ready-to-paste message); when a provider didn't produce it, fall back to
 * the neutral annotation around the original words.
 */
export function render(intent: RefineIntent, original: string): string {
  if (typeof intent.rewritten === 'string' && intent.rewritten.trim() !== '') return intent.rewritten.trim()
  const lines = [`原话：${original}`, `目标：${intent.goal}`]
  if (intent.constraints.length > 0) lines.push(`约束：${intent.constraints.join('；')}`)
  if (intent.clarifications.length > 0) lines.push(`缺：${intent.clarifications.join('；')}`)
  return lines.join('\n')
}

/** Length gate: a rewrite may add at most ~100% plus 200 chars. */
export function tooLong(original: string, rewritten: string): boolean {
  return rewritten.length > original.length * 2.0 + 200
}

/** Offline provider: never rewrites; the original text is returned as-is. */
export function ruleIntent(text: string): RefineIntent {
  return { goal: deriveGoal(text), subtasks: [], constraints: [], clarifications: [], risk: 'low' }
}
