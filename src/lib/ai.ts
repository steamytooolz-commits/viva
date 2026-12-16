// OpenAI-compatible chat client. Works with any endpoint that speaks the
// /chat/completions protocol (OpenAI, OpenRouter, Groq, Together, local servers...).

export interface AiMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface AiConfig {
  baseUrl: string;
  apiKey: string;
  model: string;
}

export interface ChatOptions extends AiConfig {
  messages: AiMessage[];
  temperature?: number;
  maxTokens?: number;
  timeoutMs?: number;
  retries?: number;
}

export interface ChatResult {
  text: string;
  tokensIn: number;
  tokensOut: number;
  model: string;
  timeMs: number;
}

export type StreamEvent =
  | { type: 'delta'; text: string }
  | { type: 'done'; text: string; tokensIn: number; tokensOut: number; model: string; timeMs: number };

export class AiError extends Error {
  status?: number;
  code: 'no_key' | 'no_model' | 'http' | 'network' | 'timeout' | 'bad_response' | 'empty';
  retryable: boolean;

  constructor(
    message: string,
    opts: { status?: number; code?: AiError['code']; retryable?: boolean } = {},
  ) {
    super(message);
    this.name = 'AiError';
    this.status = opts.status;
    this.code = opts.code ?? 'http';
    this.retryable = opts.retryable ?? false;
  }
}

const DEFAULT_BASE = 'https://api.openai.com/v1';

export function normalizeBaseUrl(baseUrl: string): string {
  const b = (baseUrl || '').trim().replace(/\/+$/, '');
  return b || DEFAULT_BASE;
}

/** Build the chat-completions URL from a user-supplied base URL. */
export function chatCompletionsUrl(baseUrl: string): string {
  const b = normalizeBaseUrl(baseUrl);
  if (/\/chat\/completions$/i.test(b)) return b;
  if (/\/v\d+[a-z]*$/i.test(b) || /\/openai$/i.test(b)) return `${b}/chat/completions`;
  return `${b}/v1/chat/completions`;
}

/** Build the models-list URL from the same base URL. */
export function modelsUrl(baseUrl: string): string {
  return chatCompletionsUrl(baseUrl).replace(/\/chat\/completions$/i, '/models');
}

export function estimateTokens(text: string): number {
  return Math.max(1, Math.ceil(text.length / 4));
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function describeHttpError(status: number, body: string): string {
  const short = body.replace(/\s+/g, ' ').slice(0, 240);
  if (status === 401 || status === 403) return `The API rejected the key (HTTP ${status}). Check the API key in Settings.`;
  if (status === 404) return `The endpoint or model was not found (HTTP 404). Check the API base URL and the model name. ${short}`;
  if (status === 429) return `The API is rate-limiting requests (HTTP 429). Retrying may help. ${short}`;
  if (status >= 500) return `The AI provider had a server error (HTTP ${status}). Try again shortly. ${short}`;
  return `The API returned HTTP ${status}. ${short}`;
}

function httpError(status: number, body: string): AiError {
  const retryable = status === 429 || status === 408 || status >= 500;
  return new AiError(describeHttpError(status, body), { status, code: 'http', retryable });
}

function normalizeAiError(err: unknown): AiError {
  if (err instanceof AiError) return err;
  const e = err as { name?: string; message?: string };
  if (e?.name === 'AbortError' || e?.name === 'TimeoutError') {
    return new AiError('The AI provider took too long to answer (timeout).', { code: 'timeout', retryable: true });
  }
  return new AiError(`Could not reach the AI provider: ${e?.message || 'network error'}`, { code: 'network', retryable: true });
}

function extractContent(data: unknown): string {
  const d = data as { choices?: { message?: { content?: unknown }; text?: unknown }[] };
  const c = d?.choices?.[0]?.message?.content ?? d?.choices?.[0]?.text;
  if (typeof c === 'string') return c;
  if (Array.isArray(c)) {
    return c
      .map((part) => (typeof part === 'string' ? part : typeof (part as { text?: unknown })?.text === 'string' ? String((part as { text: string }).text) : ''))
      .join('');
  }
  return '';
}

function extractUsage(data: unknown, messages: AiMessage[] | null, completion: string): { tokensIn: number; tokensOut: number } {
  const u = (data as { usage?: Record<string, unknown> })?.usage;
  const tin = Number(u?.prompt_tokens ?? u?.input_tokens ?? 0);
  const tout = Number(u?.completion_tokens ?? u?.output_tokens ?? 0);
  const tokensIn = Number.isFinite(tin) && tin > 0 ? Math.round(tin) : estimateTokens(messages ? messages.map((m) => m.content).join('\n') : '');
  const tokensOut = Number.isFinite(tout) && tout > 0 ? Math.round(tout) : estimateTokens(completion);
  return { tokensIn, tokensOut };
}

async function safeText(res: Response): Promise<string> {
  try {
    return (await res.text()).slice(0, 2000);
  } catch {
    return '';
  }
}

function buildBody(opts: ChatOptions, stream: boolean): Record<string, unknown> {
  const body: Record<string, unknown> = {
    model: opts.model,
    messages: opts.messages,
  };
  if (opts.temperature !== undefined) body.temperature = opts.temperature;
  if (opts.maxTokens !== undefined) body.max_tokens = opts.maxTokens;
  if (stream) {
    body.stream = true;
    body.stream_options = { include_usage: true };
  }
  return body;
}

/** Non-streaming chat completion with retry and timeout. */
export async function chat(opts: ChatOptions): Promise<ChatResult> {
  const retries = opts.retries ?? 2;
  let lastErr: AiError | null = null;
  for (let attempt = 0; attempt <= retries; attempt++) {
    const started = Date.now();
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), opts.timeoutMs ?? 120000);
    try {
      const res = await fetch(chatCompletionsUrl(opts.baseUrl), {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          authorization: `Bearer ${opts.apiKey}`,
        },
        body: JSON.stringify(buildBody(opts, false)),
        signal: ctrl.signal,
      });
      if (!res.ok) {
        throw httpError(res.status, await safeText(res));
      }
      const data = (await res.json()) as { model?: string };
      const text = extractContent(data).trim();
      if (!text) throw new AiError('The model returned an empty answer.', { code: 'empty', retryable: true });
      const usage = extractUsage(data, opts.messages, text);
      return { text, tokensIn: usage.tokensIn, tokensOut: usage.tokensOut, model: data.model || opts.model, timeMs: Date.now() - started };
    } catch (err) {
      lastErr = normalizeAiError(err);
      if (!lastErr.retryable || attempt === retries) break;
      await sleep(700 * 2 ** attempt);
    } finally {
      clearTimeout(timer);
    }
  }
  throw lastErr ?? new AiError('The AI call failed.', { code: 'bad_response' });
}

/**
 * Streaming chat completion. Yields text deltas, then one "done" event with
 * usage. Retries only while no text has been received yet.
 */
export async function* streamChat(opts: ChatOptions): AsyncGenerator<StreamEvent, void, unknown> {
  const retries = opts.retries ?? 2;
  let lastErr: AiError | null = null;
  for (let attempt = 0; attempt <= retries; attempt++) {
    const started = Date.now();
    let emitted = false;
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), opts.timeoutMs ?? 180000);
    try {
      const res = await fetch(chatCompletionsUrl(opts.baseUrl), {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          accept: 'text/event-stream',
          authorization: `Bearer ${opts.apiKey}`,
        },
        body: JSON.stringify(buildBody(opts, true)),
        signal: ctrl.signal,
      });
      if (!res.ok) {
        throw httpError(res.status, await safeText(res));
      }
      const ctype = res.headers.get('content-type') ?? '';
      if (!res.body || ctype.includes('application/json')) {
        // Provider ignored stream=true and sent a normal JSON completion.
        const data = (await res.json()) as { model?: string };
        const text = extractContent(data).trim();
        if (!text) throw new AiError('The model returned an empty answer.', { code: 'empty', retryable: true });
        const usage = extractUsage(data, opts.messages, text);
        yield { type: 'delta', text };
        yield { type: 'done', text, ...usage, model: data.model || opts.model, timeMs: Date.now() - started };
        return;
      }
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let full = '';
      let usageData: unknown = null;
      let model = opts.model;
      let raw = '';
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        const chunk = decoder.decode(value, { stream: true });
        raw += chunk;
        buffer += chunk;
        let idx: number;
        while ((idx = buffer.indexOf('\n')) >= 0) {
          const line = buffer.slice(0, idx).trim();
          buffer = buffer.slice(idx + 1);
          if (!line.startsWith('data:')) continue;
          const payload = line.slice(5).trim();
          if (!payload || payload === '[DONE]') continue;
          try {
            const json = JSON.parse(payload) as { model?: string; usage?: unknown; choices?: { delta?: { content?: unknown }; message?: { content?: unknown } }[] };
            if (json.model) model = json.model;
            if (json.usage) usageData = json;
            const delta = json.choices?.[0]?.delta?.content ?? json.choices?.[0]?.message?.content;
            let deltaText = '';
            if (typeof delta === 'string') deltaText = delta;
            else if (Array.isArray(delta)) deltaText = delta.map((p) => (typeof p === 'string' ? p : String((p as { text?: unknown })?.text ?? ''))).join('');
            if (deltaText) {
              full += deltaText;
              emitted = true;
              yield { type: 'delta', text: deltaText };
            }
          } catch {
            // Keep-alive comments and partial lines are ignored.
          }
        }
      }
      if (!full) {
        // Some gateways send plain JSON even with an event-stream header.
        try {
          const data = JSON.parse(raw) as { model?: string };
          const text = extractContent(data).trim();
          if (text) {
            full = text;
            model = data.model || model;
            usageData = data;
            emitted = true;
            yield { type: 'delta', text };
          }
        } catch {
          // fall through to the empty-answer error
        }
      }
      if (!full) throw new AiError('The model returned an empty answer.', { code: 'empty', retryable: true });
      const usage = extractUsage(usageData, opts.messages, full);
      yield { type: 'done', text: full, ...usage, model, timeMs: Date.now() - started };
      return;
    } catch (err) {
      lastErr = normalizeAiError(err);
      if (emitted || !lastErr.retryable || attempt === retries) throw lastErr;
      await sleep(700 * 2 ** attempt);
    } finally {
      clearTimeout(timer);
    }
  }
  throw lastErr ?? new AiError('The AI call failed.', { code: 'bad_response' });
}

/** List models from the provider (GET /models). Returns null when unsupported. */
export async function listRemoteModels(baseUrl: string, apiKey: string): Promise<string[] | null> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 20000);
  try {
    const res = await fetch(modelsUrl(baseUrl), {
      headers: { authorization: `Bearer ${apiKey}` },
      signal: ctrl.signal,
    });
    if (res.status === 404 || res.status === 405) return null;
    if (!res.ok) throw httpError(res.status, await safeText(res));
    const data = (await res.json()) as { data?: { id?: string }[] };
    const ids = (data.data ?? []).map((m) => m?.id).filter((x): x is string => typeof x === 'string');
    return ids.sort((a, b) => a.localeCompare(b));
  } catch (err) {
    throw normalizeAiError(err);
  } finally {
    clearTimeout(timer);
  }
}

/** Test the connection: key, base URL and (optionally) a model. */
export async function testConnection(
  baseUrl: string,
  apiKey: string,
  model?: string,
): Promise<{ ok: boolean; message: string; models: string[] }> {
  if (!apiKey) return { ok: false, message: 'No API key is set.', models: [] };
  try {
    const models = await listRemoteModels(baseUrl, apiKey);
    if (models && models.length > 0) {
      return { ok: true, message: `Connected. The provider lists ${models.length} models.`, models };
    }
  } catch (err) {
    const e = normalizeAiError(err);
    if (e.status === 401 || e.status === 403) return { ok: false, message: e.message, models: [] };
    // Some providers do not support /models; fall through to a chat test.
  }
  if (!model) return { ok: false, message: 'The provider did not list models. Add a model name and test again.', models: [] };
  try {
    const res = await chat({
      baseUrl,
      apiKey,
      model,
      messages: [{ role: 'user', content: 'Reply with the single word: OK' }],
      maxTokens: 8,
      temperature: 0,
      retries: 0,
      timeoutMs: 30000,
    });
    return { ok: true, message: `Connected. ${model} replied: "${res.text.slice(0, 40)}"`, models: [] };
  } catch (err) {
    return { ok: false, message: normalizeAiError(err).message, models: [] };
  }
}

/** Pull a JSON object or array out of a model reply (tolerates code fences and prose). */
export function parseJsonLoose<T = unknown>(text: string): T | null {
  if (!text) return null;
  let t = text.trim();
  const fence = /```(?:json|JSON)?\s*([\s\S]*?)```/.exec(t);
  if (fence) t = fence[1].trim();
  const tryParse = (s: string): T | null => {
    try {
      return JSON.parse(s) as T;
    } catch {
      try {
        return JSON.parse(s.replace(/,\s*([}\]])/g, '$1')) as T;
      } catch {
        return null;
      }
    }
  };
  const direct = tryParse(t);
  if (direct !== null) return direct;
  const firstBrace = t.search(/[{[]/);
  if (firstBrace === -1) return null;
  const open = t[firstBrace];
  const close = open === '{' ? '}' : ']';
  const last = t.lastIndexOf(close);
  if (last <= firstBrace) return null;
  return tryParse(t.slice(firstBrace, last + 1));
}

export { sleep };
