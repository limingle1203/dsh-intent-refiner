/**
 * Refine pipeline core: decompose ambiguous input into an executable instruction.
 * Providers (rule / llm / openai / ollama) share this contract and render path.
 * @module dsh-intent-refiner/engine
 */
export interface RefineIntent {
    goal: string;
    subtasks: string[];
    constraints: string[];
    clarifications: string[];
    risk: 'low' | 'medium' | 'high';
}
export interface RefineResult {
    original: string;
    rewritten: string;
    intent: RefineIntent;
    channel: 'fast' | 'full';
}
export interface RefineOptions {
    provider: string;
    riskLevel: string;
}
/**
 * Fast channel gate: short or already-clear input passes through untouched.
 */
export declare function shouldSkip(text: string): boolean;
/** Render a structured intent into the canonical rewritten instruction. */
export declare function render(intent: RefineIntent): string;
/** Offline, dependency-free provider used as the default and as the LLM fallback. */
export declare function ruleIntent(text: string): RefineIntent;
//# sourceMappingURL=refine.d.ts.map