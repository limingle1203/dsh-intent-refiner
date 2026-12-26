/**
 * LLM-backed refine providers. `llm` reuses the host's configured model via
 * `ctx.llm`; `openai` and `ollama` are plain HTTP clients for self-hosted or
 * OpenAI-compatible endpoints. All three ask for a JSON intent and render it
 * through {@link render}, falling back to the rule provider on any failure.
 * @module dsh-intent-refiner/engine/providers
 */
import { BlockAssembler, } from '@deepseek-ai/dsh-llm';
import { render, ruleIntent } from './refine.js';
const SYSTEM_PROMPT = [
    'You rewrite a vague, conversational request into a structured, executable instruction.',
    'Return JSON only, with this exact shape:',
    '{"goal":"one-sentence objective","subtasks":["ordered steps"],"constraints":["explicit and implied rules"],"clarifications":["open questions, empty if none"],"risk":"low|medium|high"}',
    'Never invent facts. When information is missing, put it in clarifications, do not guess.',
].join('\n');
function toIntent(json, fallback) {
    if (typeof json.goal !== 'string' || json.goal.trim() === '')
        return fallback;
    return {
        goal: json.goal.trim(),
        subtasks: Array.isArray(json.subtasks) ? json.subtasks.filter((s) => typeof s === 'string') : [],
        constraints: Array.isArray(json.constraints) ? json.constraints.filter((s) => typeof s === 'string') : [],
        clarifications: Array.isArray(json.clarifications) ? json.clarifications.filter((s) => typeof s === 'string') : [],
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
/** Call the host's configured model through the DSH LLM runtime. */
async function llmIntent(ctx, text, model, llmProvider, maxTokens, signal) {
    const fallback = ruleIntent(text);
    const llm = ctx.get('llm');
    if (llm === undefined)
        return fallback;
    const prepared = await llm.prepareCall({ provider: llmProvider, model, maxTokens }, signal);
    signal.throwIfAborted();
    const messages = [{ role: 'user', content: [{ type: 'text', text }] }];
    const options = { ...prepared.config, system: SYSTEM_PROMPT, messages, signal };
    const assembler = new BlockAssembler();
    let terminal;
    for await (const chunk of prepared.stream(options)) {
        signal.throwIfAborted();
        assembler.push(chunk);
        terminal = finishReason(chunk) ?? terminal;
    }
    if (terminal?.kind !== 'stop')
        return fallback;
    const raw = assembler.blocks().filter((block) => block.type === 'text').map((block) => block.text).join('');
    const json = parseJson(raw);
    if (json === undefined)
        return fallback;
    return toIntent(json, fallback);
}
/** OpenAI-compatible `/chat/completions` endpoint. */
async function openAiIntent(text, baseUrl, apiKey, model, signal) {
    const fallback = ruleIntent(text);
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
    });
    if (!response.ok)
        return fallback;
    const data = await response.json();
    const raw = data.choices?.[0]?.message?.content ?? '';
    const json = parseJson(raw);
    return json === undefined ? fallback : toIntent(json, fallback);
}
/** Local Ollama `/api/chat` endpoint. */
async function ollamaIntent(text, baseUrl, model, signal) {
    const fallback = ruleIntent(text);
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
    });
    if (!response.ok)
        return fallback;
    const data = await response.json();
    const raw = data.message?.content ?? '';
    const json = parseJson(raw);
    return json === undefined ? fallback : toIntent(json, fallback);
}
/**
 * Build the provider-aware refine function. `ctx` is required only for the
 * `llm` provider; the others are plain HTTP and work without it.
 */
export function createRefiner(ctx, config) {
    return async (text, riskLevel) => {
        const original = text;
        let intent;
        if (config.provider === 'llm' && ctx !== undefined) {
            intent = await llmIntent(ctx, text, config.model, config.llmProvider, 1024, AbortSignal.timeout(config.timeoutMs));
        }
        else if (config.provider === 'openai') {
            intent = await openAiIntent(text, config.baseUrl, config.apiKey, config.model, AbortSignal.timeout(config.timeoutMs));
        }
        else if (config.provider === 'ollama') {
            intent = await ollamaIntent(text, config.baseUrl, config.model, AbortSignal.timeout(config.timeoutMs));
        }
        else {
            intent = ruleIntent(text);
        }
        void riskLevel;
        return { original, rewritten: render(intent), intent, channel: 'full' };
    };
}
//# sourceMappingURL=providers.js.map