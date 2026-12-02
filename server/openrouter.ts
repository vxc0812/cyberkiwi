/**
 * Server-only OpenRouter adapters.
 *
 * The chat model uses OpenRouter's OpenAI-compatible endpoint. The Decider model uses the
 * separate Decisions API and therefore has its own typed request/response contract.
 */

export const OPENROUTER_CHAT_MODEL = 'nvidia/nemotron-3-ultra-550b-a55b:free';
export const OPENROUTER_DECISION_MODEL = 'perplexity/pplx-decider-v1.3:free';
export const OPENROUTER_TTS_MODEL = 'fish-audio/s2.1-pro-free:free';

const CHAT_ENDPOINT = 'https://openrouter.ai/api/v1/chat/completions';
const DECISIONS_ENDPOINT = 'https://openrouter.ai/api/alpha/decisions';
const SPEECH_ENDPOINT = 'https://openrouter.ai/api/v1/audio/speech';
const REQUEST_TIMEOUT_MS = 45_000;

export interface OpenRouterChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface OpenRouterChatArgs {
  messages: OpenRouterChatMessage[];
  maxTokens?: number;
  temperature?: number;
}

export interface OpenRouterDecisionQuestion {
  type: 'noul' | 'choice' | 'score';
  instructions: string;
  criteria?: Record<string, string> | string[];
}

export interface OpenRouterDecisionArgs {
  state: string | Record<string, unknown>;
  questions: Record<string, OpenRouterDecisionQuestion>;
}

export function isOpenRouterConfigured(): boolean {
  return Boolean(process.env.OPENROUTER_API_KEY?.trim());
}

function openRouterHeaders(): Record<string, string> {
  const key = process.env.OPENROUTER_API_KEY?.trim();
  if (!key) throw new Error('OPENROUTER_API_KEY not configured on server');

  const headers: Record<string, string> = {
    Authorization: `Bearer ${key}`,
    'Content-Type': 'application/json',
    'User-Agent': 'CyberKiwi/1.0',
  };
  const referer = process.env.OPENROUTER_SITE_URL?.trim();
  const title = process.env.OPENROUTER_APP_NAME?.trim();
  if (referer) headers['HTTP-Referer'] = referer;
  if (title) headers['X-Title'] = title;
  return headers;
}

async function readJsonResponse(response: Response): Promise<any> {
  const raw = await response.text();
  let body: any = null;
  try {
    body = raw ? JSON.parse(raw) : null;
  } catch {
    body = null;
  }

  if (!response.ok) {
    const error = new Error(`OpenRouter request failed (${response.status})`);
    (error as Error & { status?: number }).status = response.status;
    throw error;
  }
  return body;
}

function contentToText(content: unknown): string {
  if (typeof content === 'string') return content;
  if (!Array.isArray(content)) return '';
  return content
    .map((part) => (part && typeof part === 'object' && typeof (part as any).text === 'string' ? (part as any).text : ''))
    .join('');
}

export async function openRouterChat(args: OpenRouterChatArgs): Promise<{ text?: string }> {
  const response = await fetch(CHAT_ENDPOINT, {
    method: 'POST',
    headers: openRouterHeaders(),
    body: JSON.stringify({
      model: process.env.OPENROUTER_CHAT_MODEL?.trim() || OPENROUTER_CHAT_MODEL,
      messages: args.messages,
      max_tokens: args.maxTokens ?? 1_200,
      temperature: args.temperature ?? 0.2,
    }),
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });
  const body = await readJsonResponse(response);
  const message = body?.choices?.[0]?.message?.content;
  return { text: contentToText(message) };
}

export async function openRouterGenerate(args: {
  contents: string;
  config?: Record<string, unknown>;
}): Promise<{ text?: string }> {
  const maxOutputTokens = Number(args.config?.maxOutputTokens);
  return openRouterChat({
    messages: [{ role: 'user', content: args.contents }],
    maxTokens: Number.isFinite(maxOutputTokens) && maxOutputTokens > 0 ? Math.min(maxOutputTokens, 4_096) : undefined,
  });
}

export async function openRouterDecide(args: OpenRouterDecisionArgs): Promise<any> {
  const response = await fetch(DECISIONS_ENDPOINT, {
    method: 'POST',
    headers: openRouterHeaders(),
    body: JSON.stringify({
      model: process.env.OPENROUTER_DECISION_MODEL?.trim() || OPENROUTER_DECISION_MODEL,
      state: args.state,
      questions: args.questions,
    }),
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });
  return readJsonResponse(response);
}

export async function openRouterSpeech(args: {
  input: string;
  responseFormat?: 'mp3' | 'wav' | 'opus' | 'aac' | 'flac';
}): Promise<{ audio: Buffer; contentType: string }> {
  const response = await fetch(SPEECH_ENDPOINT, {
    method: 'POST',
    headers: openRouterHeaders(),
    body: JSON.stringify({
      model: process.env.OPENROUTER_TTS_MODEL?.trim() || OPENROUTER_TTS_MODEL,
      input: args.input,
      response_format: args.responseFormat ?? 'mp3',
      provider: { only: ['fish-audio'] },
    }),
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });

  if (!response.ok) {
    const error = new Error(`OpenRouter speech request failed (${response.status})`);
    (error as Error & { status?: number }).status = response.status;
    await response.arrayBuffer().catch(() => undefined);
    throw error;
  }

  return {
    audio: Buffer.from(await response.arrayBuffer()),
    contentType: response.headers.get('content-type')?.split(';', 1)[0] || 'audio/mpeg',
  };
}
