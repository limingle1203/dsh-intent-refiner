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
import z from '@deepseek-ai/schemastery';
import { createUserMessage } from '@deepseek-ai/dsh-llm';
import { shouldSkip } from './engine/refine.js';
import { createRefiner } from './engine/providers.js';
/** Cordis plugin name used by loader diagnostics. */
export const name = 'dsh-intent-refiner';
/** Services consumed by this plugin. */
export const inject = ['agents', 'llm'];
/** Schemastery validation for {@link Config}. */
export const Config = z.object({
    enabled: z.boolean().default(false),
    mode: z.string().default('direct'),
    riskLevel: z.string().default('balanced'),
    provider: z.string().default('rule'),
    model: z.string().default(''),
    llmProvider: z.string().default('deepseek'),
    baseUrl: z.string().default(''),
    apiKey: z.string().default(''),
    timeoutMs: z.number().default(1500),
});
/**
 * Registers a prepended `agent/pre-step` listener for the lifetime of `ctx`.
 * On the first step of a turn, it collects the incoming user message, refines it
 * when needed, and swaps in the rewritten text. Kept passive while disabled.
 */
export function apply(ctx, config) {
    if (!config.enabled)
        return;
    const refiner = createRefiner(ctx, config);
    ctx.on('agent/pre-step', async ({ step, signal }, next) => {
        const decision = await next();
        if (decision.kind === 'reject' || step !== 1 || signal.aborted)
            return decision;
        // Collect text from incoming user-sourced messages.
        const userIndexes = [];
        let text = '';
        decision.messages.forEach((message, index) => {
            if (message.source?.kind !== 'user')
                return;
            const joined = message.content
                .map((block) => (block.type === 'text' ? block.text ?? '' : ''))
                .join('\n');
            text += text ? `\n${joined}` : joined;
            userIndexes.push(index);
        });
        if (text.trim() === '' || shouldSkip(text))
            return decision;
        if (config.mode !== 'direct')
            return decision; // preview path handled by client UI (M3)
        const result = await refiner(text, config.riskLevel);
        if (result.rewritten === '')
            return decision;
        const rewritten = createUserMessage({
            content: [{ type: 'text', text: result.rewritten }],
            source: { kind: 'intent-refiner' },
        });
        const remaining = decision.messages.filter((_, index) => !userIndexes.includes(index));
        return { ...decision, messages: [rewritten, ...remaining] };
    }, { prepend: true });
}
//# sourceMappingURL=index.js.map