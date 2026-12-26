/**
 * Intent refiner for DeepSeek Harness — host half (v0.3.0, manual converter).
 *
 * The user pastes what they want to say into the dock panel (client.js); the
 * model turns it into a clear, self-contained message; the user copies it and
 * pastes it into the chat themselves. Nothing is rewritten automatically, and
 * no message is sent from here.
 *
 * Route: POST /plugin/dsh-intent-refiner/refine  { text } → { original, rewritten, intent, channel }
 * @module dsh-intent-refiner
 */
import z from '@deepseek-ai/schemastery';
import { createRefiner } from './engine/providers.js';
/** Cordis plugin name used by loader diagnostics. */
export const name = 'dsh-intent-refiner';
/** Services consumed by this plugin. */
export const inject = ['agents', 'llm'];
/** Schemastery validation for {@link Config}. */
export const Config = z.object({
    provider: z.string().default('llm'),
    model: z.string().default(''),
    llmProvider: z.string().default(''),
    baseUrl: z.string().default(''),
    apiKey: z.string().default(''),
    maxTokens: z.number().default(512),
    timeoutMs: z.number().default(12000),
    riskLevel: z.string().default('balanced'),
});
/** Send a JSON response on a `webServer` route. */
function sendJson(res, status, payload) {
    res.statusCode = status;
    res.setHeader('content-type', 'application/json; charset=utf-8');
    res.setHeader('cache-control', 'no-store');
    res.end(JSON.stringify(payload));
}
/** Buffer a small request body with a hard ceiling; returns undefined when exceeded. */
async function readBody(req) {
    const chunks = [];
    let size = 0;
    for await (const chunk of req) {
        size += chunk.byteLength;
        if (size > 64 * 1024) {
            req.resume?.();
            return undefined;
        }
        chunks.push(chunk);
    }
    const total = chunks.reduce((n, c) => n + c.byteLength, 0);
    const merged = new Uint8Array(total);
    let offset = 0;
    for (const c of chunks) {
        merged.set(c, offset);
        offset += c.byteLength;
    }
    return new TextDecoder().decode(merged);
}
/** Lazily read a service off the context (tolerates property and `get()` forms). */
function getService(ctx, name) {
    try {
        const value = ctx[name];
        if (value !== undefined)
            return value;
    }
    catch { }
    try {
        const getter = ctx.get;
        return typeof getter === 'function' ? getter(name) : undefined;
    }
    catch {
        return undefined;
    }
}
export function apply(ctx, config) {
    const refiner = createRefiner(ctx, config);
    // Same-origin route consumed by the browser half (client.js).
    const webServer = getService(ctx, 'webServer');
    if (webServer && typeof webServer.register === 'function') {
        ctx.effect(() => {
            const disposeRoutes = [];
            const register = (path, handler) => {
                const dispose = webServer.register({ kind: 'exact', path, handler: handler });
                if (typeof dispose === 'function')
                    disposeRoutes.push(dispose);
            };
            // Manual conversion on demand (the dock panel's "改写" button).
            register('/plugin/dsh-intent-refiner/refine', async (req, res) => {
                if (req.method !== 'POST') {
                    res.statusCode = 405;
                    res.setHeader('allow', 'POST');
                    res.end();
                    return;
                }
                const raw = await readBody(req);
                let text = '';
                if (raw !== undefined) {
                    try {
                        const body = (raw.trim() === '' ? {} : JSON.parse(raw));
                        if (typeof body.text === 'string')
                            text = body.text;
                    }
                    catch { }
                }
                if (text.trim() === '') {
                    sendJson(res, 400, { error: 'empty text' });
                    return;
                }
                const result = await refiner(text, config.riskLevel);
                sendJson(res, 200, result);
            });
            return () => {
                for (const dispose of disposeRoutes) {
                    try {
                        dispose();
                    }
                    catch { }
                }
            };
        });
    }
}
//# sourceMappingURL=index.js.map
