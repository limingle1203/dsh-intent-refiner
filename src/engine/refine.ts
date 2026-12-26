/**
 * Refine pipeline core: decompose ambiguous input into an executable instruction.
 * Providers (rule / llm / openai / ollama) share this contract and render path.
 * @module dsh-intent-refiner/engine
 */

export interface RefineIntent {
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
  channel: 'fast' | 'full'
}

export interface RefineOptions {
  provider: string
  riskLevel: string
}

/** Vague/anaphoric words that suggest a rewrite would help. */
const AMBIGUOUS_WORDS = [
  '这个', '那个', '上面', '下面', '不太对', '不对', '随便', '弄一下', '看看', '搞一下',
]

/** Words that imply an irreversible or high-impact action. */
const HIGH_RISK_WORDS = [
  '删除', '删掉', '覆盖', '发布', '发送', '付款', '支付', '修改数据', '上线', '合并', '清空',
]

/**
 * Fast channel gate: short or already-clear input passes through untouched.
 */
export function shouldSkip(text: string): boolean {
  const trimmed = text.trim()
  if (trimmed.length <= 4) return true
  const needsRefine = AMBIGUOUS_WORDS.some((word) => trimmed.includes(word))
    || HIGH_RISK_WORDS.some((word) => trimmed.includes(word))
  return !needsRefine
}

function deriveGoal(text: string): string {
  return text.replace(/[，。！？、；\s]+$/u, '')
}

function classifyRisk(text: string): RefineIntent['risk'] {
  return HIGH_RISK_WORDS.some((word) => text.includes(word)) ? 'high' : 'medium'
}

/** Render a structured intent into the canonical rewritten instruction. */
export function render(intent: RefineIntent): string {
  const steps = intent.subtasks.length > 0
    ? intent.subtasks.map((step, index) => `${index + 1}. ${step}`).join('；')
    : '1. 明确任务对象与范围；2. 拆解为可执行子步骤；3. 产出结果并自检。'
  return [
    `【任务目标】${intent.goal}`,
    `【执行步骤】${steps}`,
    `【约束】${intent.constraints.length > 0 ? intent.constraints.join('；') : '遵循原意，不臆造事实，不确定处标注待确认'}`,
    `【待确认】${intent.clarifications.length > 0 ? intent.clarifications.join('；') : '无'}`,
  ].join('\n')
}

/** Offline, dependency-free provider used as the default and as the LLM fallback. */
export function ruleIntent(text: string): RefineIntent {
  const constraints: string[] = []
  if (text.includes('随便')) constraints.push('保持简洁，不要过度铺陈')
  if (text.includes('正式')) constraints.push('语气正式')
  const clarifications: string[] = []
  const risk = classifyRisk(text)
  if (risk === 'high') clarifications.push('该任务涉及高风险操作，请先确认范围与影响')
  return { goal: deriveGoal(text), subtasks: [], constraints, clarifications, risk }
}
