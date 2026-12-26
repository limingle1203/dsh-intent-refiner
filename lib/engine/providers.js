/**
 * LLM-backed refine providers. `llm` reuses the host's configured model via
 * `ctx.llm`; `openai` and `ollama` are plain HTTP clients for self-hosted or
 * OpenAI-compatible endpoints. All three ask for a JSON intent and render it
 * through {@link render}. On any failure the original text is returned
 * unchanged, so a slow or broken model never blocks the message.
 * @module dsh-intent-refiner/engine/providers
 */
import { BlockAssembler } from '@deepseek-ai/dsh-llm';
import { render, ruleIntent, tooLong } from './refine.js';
const SYSTEM_PROMPT = [
    'The user will paste a casual message. Rewrite it into one self-contained, clear instruction that an AI assistant can act on directly.',
    "Keep the user's meaning, intent and tone. Write in the same language as the message. Do not add steps, checklists, requirements or facts the user did not state.",
    'The rewritten text itself is what the user will paste, so it must read as a complete message on its own: no labels, no "原话"/"目标", no preamble, no meta commentary.',
    'Return JSON only, with this exact shape:',
    '{"rewritten":"the full message to paste, as one short paragraph","goal":"one sentence, the user\'s real request","constraints":["only rules stated or clearly implied in the original"],"clarifications":["only if truly missing info, otherwise []"],"risk":"low|medium|high"}',
    'Do not invent facts. When information is missing, put it in clarifications, do not guess.',
].join('\n');
function toIntent(json, fallback) {
    const rewritten = typeof json?.rewritten === 'string' && json.rewritten.trim() !== '' ? json.rewritten.trim() : undefined;
    const goal = typeof json?.goal === 'string' && json.goal.trim() !== '' ? json.goal.trim() : rewritten;
    if (rewritten === undefined && goal === undefined)
        return undefined;
    return {
        rewritten,
        goal: goal ?? '',
        subtasks: [],
        constraints: Array.isArray(json.constraints) ? json.constraints.filter((s) => typeof s === 'string' && s.trim() !== '') : [],
        clarifications: Array.isArray(json.clarifications) ? json.clarifications.filter((s) => typeof s === 'string' && s.trim() !== '') : [],
        risk: json.risk === 'high' || json.risk === 'low' ? json.risk : fallback.risk,
    };
}
function parseJson(text) {
    const trimmed = text.trim().replace(/^```(?:json)?/u, '').replace(/```$/u, '').trim();
    try {
        return JSON.parse(trimmed);
    }
    catch {
        return undefined;
    }
}
function finishReason(chunk) {
    if (typeof chunk === 'object' && chunk !== null && chunk.type === 'finish') {
        return chunk.reason;
    }
    return undefined;
}
/** Bound a call by the configured timeout (and keep an outer abort signal). */
function deadline(signal, timeoutMs) {
    const timeout = AbortSignal.timeout(timeoutMs);
    if (signal === undefined)
        return timeout;
    try {
        return AbortSignal.any([signal, timeout]);
    }
    catch {
        return timeout;
    }
}
/** Call the host's configured model through the DSH LLM runtime. */
async function llmIntent(ctx, text, config, signal) {
    const fallback = ruleIntent(text);
    const llm = ctx.get('llm');
    if (llm === undefined || typeof llm.prepareCall !== 'function')
        return undefined;
    let selection;
    try {
        selection = ctx.get('agentDefaultModel')?.currentSelection?.();
    }
    catch {
        selection = undefined;
    }
    const provider = config.llmProvider || selection?.provider;
    const model = config.model || selection?.model || '';
    if (!provider)
        return undefined;
    const bound = deadline(signal, config.timeoutMs);
    const prepared = await llm.prepareCall({ provider, model, maxTokens: config.maxTokens ?? 512 }, bound);
    bound.throwIfAborted();
    const messages = [{ role: 'user', content: [{ type: 'text', text }] }];
    const options = { ...prepared.config, system: SYSTEM_PROMPT, messages, signal: bound };
    const assembler = new BlockAssembler();
    let terminal;
    for await (const chunk of prepared.stream(options)) {
        bound.throwIfAborted();
        assembler.push(chunk);
        terminal = finishReason(chunk) ?? terminal;
    }
    if (terminal?.kind !== 'stop')
        return undefined;
    const raw = assembler.blocks().filter((block) => block.type === 'text').map((block) => block.text).join('');
    const json = parseJson(raw);
    if (json === undefined)
        return undefined;
    return toIntent(json, fallback);
}
/** OpenAI-compatible `/chat/completions` endpoint. */
async function openAiIntent(text, baseUrl, apiKey, model, timeoutMs, signal) {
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
        signal: deadline(signal, timeoutMs),
    });
    if (!response.ok)
        return undefined;
    const data = await response.json();
    const raw = data.choices?.[0]?.message?.content ?? '';
    const json = parseJson(raw);
    return json === undefined ? undefined : toIntent(json, ruleIntent(text));
}
/** Local Ollama `/api/chat` endpoint. */
async function ollamaIntent(text, baseUrl, model, timeoutMs, signal) {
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
        signal: deadline(signal, timeoutMs),
    });
    if (!response.ok)
        return undefined;
    const data = await response.json();
    const raw = data.message?.content ?? '';
    const json = parseJson(raw);
    return json === undefined ? undefined : toIntent(json, ruleIntent(text));
}
/**
 * Build the provider-aware refine function. `ctx` is required only for the
 * `llm` provider. Any failure (timeout, abort, bad JSON, no model) returns the
 * original text unchanged.
 */
export function createRefiner(ctx, config) {
    const timeoutMs = typeof config.timeoutMs === 'number' && config.timeoutMs > 0 ? config.timeoutMs : 12000;
    return async (text, riskLevel, signal) => {
        const original = text;
        let intent;
        try {
            if (config.provider === 'llm' && ctx !== undefined) {
                intent = await llmIntent(ctx, text, { ...config, timeoutMs }, signal);
            }
            else if (config.provider === 'openai') {
                intent = await openAiIntent(text, config.baseUrl, config.apiKey, config.model, timeoutMs, signal);
            }
            else if (config.provider === 'ollama') {
                intent = await ollamaIntent(text, config.baseUrl, config.model, timeoutMs, signal);
            }
        }
        catch {
            intent = undefined;
        }
        void riskLevel;
        if (intent === undefined)
            return { original, rewritten: original, intent: ruleIntent(original), channel: 'identity' };
        const rewritten = render(intent, original);
        if (rewritten === original || tooLong(original, rewritten))
            return { original, rewritten: original, intent, channel: 'identity' };
        return { original, rewritten, intent, channel: 'full' };
    };
}
//# sourceMappingURL=providers.js.map
