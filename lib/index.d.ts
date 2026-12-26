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
import type { Context } from '@deepseek-ai/cordis';
import z from '@deepseek-ai/schemastery';
/** Custom message source kind: marks rewritten messages so downstream hooks can skip re-refining. */
declare module '@deepseek-ai/dsh-llm' {
    interface MessageSourceMap {
        'intent-refiner': {
            kind: 'intent-refiner';
        };
    }
}
/** Cordis plugin name used by loader diagnostics. */
export declare const name = "dsh-intent-refiner";
/** Services consumed by this plugin. */
export declare const inject: readonly ["agents", "llm"];
/** Plugin configuration, editable from the settings card. */
export interface Config {
    /** Master switch. Off = zero interference (default). */
    enabled: boolean;
    /** 'direct' rewrites and sends in place; 'preview' shows a confirm card (M3). */
    mode: string;
    /** Risk threshold that decides when a clarification is required. */
    riskLevel: string;
    /** Refine engine provider: rule / llm / openai / ollama. */
    provider: string;
    /** Model id used by llm / openai / ollama providers. */
    model: string;
    /** Provider route for the `llm` provider (e.g. "deepseek"). */
    llmProvider: string;
    /** Base URL for the `openai` (e.g. https://api.openai.com/v1) or `ollama` provider. */
    baseUrl: string;
    /** API key for the `openai` provider. */
    apiKey: string;
    /** Refine timeout in milliseconds; on timeout the input is sent unchanged. */
    timeoutMs: number;
}
/** Schemastery validation for {@link Config}. */
export declare const Config: z<Config>;
/**
 * Registers a prepended `agent/pre-step` listener for the lifetime of `ctx`.
 * On the first step of a turn, it collects the incoming user message, refines it
 * when needed, and swaps in the rewritten text. Kept passive while disabled.
 */
export declare function apply(ctx: Context, config: Config): void;
//# sourceMappingURL=index.d.ts.map