/**
 * LLM-backed refine providers. `llm` reuses the host's configured model via
 * `ctx.llm`; `openai` and `ollama` are plain HTTP clients for self-hosted or
 * OpenAI-compatible endpoints. All three ask for a JSON intent and render it
 * through {@link render}, falling back to the rule provider on any failure.
 * @module dsh-intent-refiner/engine/providers
 */
import type { Context } from '@deepseek-ai/cordis';
import { type RefineResult } from './refine.js';
export interface RefineConfig {
    provider: string;
    model: string;
    llmProvider: string;
    baseUrl: string;
    apiKey: string;
    timeoutMs: number;
}
/**
 * Build the provider-aware refine function. `ctx` is required only for the
 * `llm` provider; the others are plain HTTP and work without it.
 */
export declare function createRefiner(ctx: Context | undefined, config: RefineConfig): (text: string, riskLevel: string) => Promise<RefineResult>;
//# sourceMappingURL=providers.d.ts.map