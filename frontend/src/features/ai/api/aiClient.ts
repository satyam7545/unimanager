import { api } from '@/services/api';

export function safeJsonParse<T = unknown>(input: unknown, fallback: T): T {
  if (!input) return fallback;
  if (typeof input !== 'string') return input as T;
  try {
    const cleaned = input
      .trim()
      .replace(/^```(?:json)?\s*/i, '')
      .replace(/\s*```$/i, '')
      .trim();
    return JSON.parse(cleaned);
  } catch {
    return fallback;
  }
}

export interface StreamHandlers {
  onChunk: (chunk: string) => void;
  onContext?: (context: string) => void;
}

/**
 * Parse SSE buffer lines, returning any incomplete trailing line.
 */
export function parseSseBuffer(buffer: string, handlers: StreamHandlers): string {
  const lines = buffer.split('\n');
  const leftover = lines.pop() || '';
  let currentEvent = '';

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) {
      currentEvent = '';
      continue;
    }

    if (trimmed.startsWith('event: ')) {
      currentEvent = trimmed.slice(7).trim();
      continue;
    }

    if (trimmed.startsWith('data: ')) {
      const dataStr = trimmed.slice(6);
      let parsed: { error?: string; message?: string; chunk?: string; context?: string };
      try {
        parsed = JSON.parse(dataStr);
      } catch {
        continue;
      }

      if (currentEvent === 'error' || parsed.error) {
        throw new Error(parsed.message || parsed.error || 'AI streaming error.');
      }
      if (parsed.chunk) {
        handlers.onChunk(parsed.chunk);
      } else if (parsed.context && handlers.onContext) {
        handlers.onContext(parsed.context);
      }
    }
  }

  return leftover;
}

/**
 * Stream a conversation message through the authenticated API client.
 */
export async function streamConversationMessage(
  conversationId: string,
  content: string,
  includeRag: boolean,
  handlers: StreamHandlers
): Promise<void> {
  const response = await api.stream(`/ai/conversations/${conversationId}/messages/stream`, {
    content,
    includeRag,
  });

  if (!response.body) {
    throw new Error('Response body is empty.');
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder('utf-8');
  let buffer = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value || new Uint8Array(), { stream: true });
    buffer = parseSseBuffer(buffer, handlers);
  }
}
