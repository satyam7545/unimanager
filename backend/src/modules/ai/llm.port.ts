import { AISetting } from '@prisma/client';

export interface LLMProviderConfig {
  provider: string;
  apiKey: string;
  endpoint: string | null;
  model: string;
  temperature: number;
  maxTokens: number;
  isMock: boolean;
}

export interface LLMMessageInput {
  role: string;
  content: string;
}

export interface LLMProviderPort {
  complete(config: LLMProviderConfig, history: LLMMessageInput[], systemPrompt: string): Promise<string>;
  stream(
    config: LLMProviderConfig,
    history: LLMMessageInput[],
    systemPrompt: string,
    onChunk: (chunk: string) => void
  ): Promise<void>;
  ocrImage(
    config: LLMProviderConfig,
    file: { buffer: Buffer; mimetype: string; originalname: string }
  ): Promise<string>;
}

const DEFAULT_MODELS: Record<string, string> = {
  openai: 'gpt-4o-mini',
  gemini: 'gemini-1.5-flash',
  claude: 'claude-3-5-sonnet-20240620',
  deepseek: 'deepseek-chat',
  ollama: 'llama3',
  lmstudio: 'local-model',
};

const ENV_KEY_MAP: Record<string, string | undefined> = {
  openai: 'OPENAI_API_KEY',
  gemini: 'GEMINI_API_KEY',
  claude: 'ANTHROPIC_API_KEY',
  deepseek: 'DEEPSEEK_API_KEY',
};

export function getDefaultModelForProvider(provider: string): string {
  return DEFAULT_MODELS[provider] || 'gpt-4o-mini';
}

/**
 * Resolve effective provider configuration, environment API key fallback, and mock mode.
 */
export function resolveProviderConfig(
  settings: AISetting | null,
  modelOverride?: string
): LLMProviderConfig {
  const provider = settings?.provider || 'openai';
  let apiKey = settings?.apiKey || '';
  if (!apiKey) {
    const envVar = ENV_KEY_MAP[provider];
    if (envVar) {
      apiKey = process.env[envVar] || '';
    }
  }

  const isMock =
    apiKey.toLowerCase() === 'mock' ||
    provider.toLowerCase() === 'mock' ||
    (!apiKey && ['openai', 'gemini', 'claude', 'deepseek'].includes(provider));

  return {
    provider,
    apiKey,
    endpoint: settings?.endpoint || null,
    model: modelOverride || settings?.model || getDefaultModelForProvider(provider),
    temperature: settings?.temperature ?? 0.7,
    maxTokens: settings?.maxTokens ?? 2048,
    isMock,
  };
}

/**
 * Normalize provider API endpoints so the chat/messages path is intact.
 */
export function resolveEndpoint(provider: string, customEndpoint: string | null): string {
  const raw = (customEndpoint || '').trim().replace(/\/+$/, '');

  if (provider === 'lmstudio') {
    if (!raw) return 'http://127.0.0.1:1234/v1/chat/completions';
    if (raw.endsWith('/chat/completions')) return raw;
    if (raw.endsWith('/v1')) return `${raw}/chat/completions`;
    return `${raw}/v1/chat/completions`;
  }

  if (provider === 'ollama') {
    if (!raw) return 'http://127.0.0.1:11434/v1/chat/completions';
    if (raw.endsWith('/chat/completions')) return raw;
    if (raw.endsWith('/v1')) return `${raw}/chat/completions`;
    return `${raw}/v1/chat/completions`;
  }

  if (provider === 'openai') {
    if (!raw) return 'https://api.openai.com/v1/chat/completions';
    if (raw.endsWith('/chat/completions')) return raw;
    if (raw.endsWith('/v1')) return `${raw}/chat/completions`;
    return `${raw}/v1/chat/completions`;
  }

  if (provider === 'deepseek') {
    if (!raw) return 'https://api.deepseek.com/chat/completions';
    if (raw.endsWith('/chat/completions')) return raw;
    if (raw.endsWith('/v1')) return `${raw}/chat/completions`;
    return `${raw}/chat/completions`;
  }

  if (provider === 'gemini') {
    if (!raw) return 'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions';
    if (raw.endsWith('/chat/completions')) return raw;
    return `${raw}/chat/completions`;
  }

  if (provider === 'claude') {
    if (!raw) return 'https://api.anthropic.com/v1/messages';
    if (raw.endsWith('/messages')) return raw;
    if (raw.endsWith('/v1')) return `${raw}/messages`;
    return `${raw}/v1/messages`;
  }

  return raw;
}

export function formatMessagesForOpenAI(systemPrompt: string, history: LLMMessageInput[]) {
  const messages: Array<{ role: string; content: string }> = [];
  if (systemPrompt) {
    messages.push({ role: 'system', content: systemPrompt });
  }
  history.forEach((h) => {
    messages.push({
      role: h.role.toLowerCase() === 'assistant' ? 'assistant' : 'user',
      content: h.content,
    });
  });
  return messages;
}

/**
 * Parse SSE buffer lines for OpenAI-compatible or Anthropic Claude streams,
 * returning the trailing incomplete line.
 */
export function parseSseBuffer(
  provider: string,
  buffer: string,
  onChunk: (chunk: string) => void
): string {
  const lines = buffer.split('\n');
  const leftover = lines.pop() || '';

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || !trimmed.startsWith('data: ')) continue;

    const dataStr = trimmed.slice(6);
    if (dataStr === '[DONE]') continue;

    try {
      const parsed = JSON.parse(dataStr);
      if (provider === 'claude') {
        if (parsed.type === 'content_block_delta' && parsed.delta?.text) {
          onChunk(parsed.delta.text);
        }
      } else {
        const content = parsed.choices?.[0]?.delta?.content || '';
        if (content) {
          onChunk(content);
        }
      }
    } catch {
      // Ignore parse errors on partial stream lines
    }
  }

  return leftover;
}

export async function getOllamaModelFallback(endpoint: string | null, requestedModel: string): Promise<string> {
  let host = 'http://127.0.0.1:11434';
  if (endpoint) {
    try {
      const parsed = new URL(endpoint);
      host = `${parsed.protocol}//${parsed.host}`;
    } catch {
      // Fallback to default host
    }
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 3000);

  try {
    const response = await fetch(`${host}/api/tags`, { signal: controller.signal });
    clearTimeout(timeoutId);
    if (response.ok) {
      const data = (await response.json()) as { models?: Array<{ name: string }> };
      if (data.models && data.models.length > 0) {
        const names = data.models.map((m) => m.name);
        if (names.includes(requestedModel)) return requestedModel;
        if (!requestedModel.includes(':') && names.includes(`${requestedModel}:latest`)) {
          return `${requestedModel}:latest`;
        }
        const cleanRequested = requestedModel.split(':')[0];
        const prefixMatch = names.find((n) => n.startsWith(`${cleanRequested}:`) || n === cleanRequested);
        if (prefixMatch) return prefixMatch;
        const fuzzyMatch = names.find((n) => n.toLowerCase().includes(cleanRequested.toLowerCase()));
        if (fuzzyMatch) return fuzzyMatch;
        return names[0];
      }
    }
  } catch {
    // Fallback silently if Ollama is unreachable
  }
  return requestedModel;
}

export class HttpLLMProviderAdapter implements LLMProviderPort {
  private async buildRequest(
    config: LLMProviderConfig,
    history: LLMMessageInput[],
    systemPrompt: string,
    stream: boolean
  ): Promise<{ url: string; headers: Record<string, string>; body: Record<string, unknown> }> {
    const { provider, apiKey, endpoint, model, temperature, maxTokens } = config;
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    const url = resolveEndpoint(provider, endpoint);

    if (['openai', 'gemini', 'deepseek'].includes(provider)) {
      if (!apiKey) {
        throw new Error(`${provider} API Key is missing. Please configure it in AI Settings.`);
      }
      headers['Authorization'] = `Bearer ${apiKey}`;
      return {
        url,
        headers,
        body: {
          model: model || getDefaultModelForProvider(provider),
          temperature,
          max_tokens: maxTokens,
          messages: formatMessagesForOpenAI(systemPrompt, history),
          ...(stream ? { stream: true } : {}),
        },
      };
    }

    if (provider === 'ollama') {
      const resolvedModel = await getOllamaModelFallback(url, model || 'llama3');
      return {
        url,
        headers,
        body: {
          model: resolvedModel,
          temperature,
          max_tokens: maxTokens,
          messages: formatMessagesForOpenAI(systemPrompt, history),
          ...(stream ? { stream: true } : {}),
        },
      };
    }

    if (provider === 'lmstudio') {
      if (apiKey) {
        headers['Authorization'] = `Bearer ${apiKey}`;
      }
      return {
        url,
        headers,
        body: {
          model: model || 'local-model',
          temperature,
          max_tokens: maxTokens,
          messages: formatMessagesForOpenAI(systemPrompt, history),
          ...(stream ? { stream: true } : {}),
        },
      };
    }

    if (provider === 'claude') {
      if (!apiKey) {
        throw new Error('Anthropic API Key is missing. Please configure it in AI Settings.');
      }
      headers['x-api-key'] = apiKey;
      headers['anthropic-version'] = '2023-06-01';
      return {
        url,
        headers,
        body: {
          model: model || getDefaultModelForProvider('claude'),
          temperature,
          max_tokens: maxTokens,
          system: systemPrompt,
          messages: history.map((h) => ({
            role: h.role.toLowerCase() === 'assistant' ? 'assistant' : 'user',
            content: h.content,
          })),
          ...(stream ? { stream: true } : {}),
        },
      };
    }

    throw new Error(`Unsupported LLM provider: ${provider}`);
  }

  async complete(config: LLMProviderConfig, history: LLMMessageInput[], systemPrompt: string): Promise<string> {
    const { url, headers, body } = await this.buildRequest(config, history, systemPrompt, false);
    try {
      const response = await fetch(url, {
        method: 'POST',
        headers,
        body: JSON.stringify(body),
      });

      if (!response.ok) {
        const errText = await response.text();
        throw new Error(`AI Provider HTTP Error (${response.status}): ${errText || response.statusText}`);
      }

      const resJson = (await response.json()) as {
        content?: Array<{ text?: string }>;
        choices?: Array<{ message?: { content?: string } }>;
      };
      if (config.provider === 'claude') {
        const content = resJson?.content?.[0]?.text;
        if (!content) throw new Error('Anthropic response did not contain message text.');
        return content;
      }
      const content = resJson?.choices?.[0]?.message?.content;
      if (!content) throw new Error('Response did not contain chat completions content.');
      return content;
    } catch (e) {
      throw new Error(`LLM execution failed: ${e instanceof Error ? e.message : String(e)}`);
    }
  }

  async stream(
    config: LLMProviderConfig,
    history: LLMMessageInput[],
    systemPrompt: string,
    onChunk: (chunk: string) => void
  ): Promise<void> {
    const { url, headers, body } = await this.buildRequest(config, history, systemPrompt, true);
    try {
      const response = await fetch(url, {
        method: 'POST',
        headers,
        body: JSON.stringify(body),
      });

      if (!response.ok) {
        const errText = await response.text();
        throw new Error(`AI Provider HTTP Error (${response.status}): ${errText || response.statusText}`);
      }
      if (!response.body) {
        throw new Error('Response body is empty, cannot stream.');
      }

      let buffer = '';
      const decoder = new TextDecoder('utf-8');

      if (typeof (response.body as any).getReader === 'function') {
        const reader = (response.body as any).getReader();
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value || new Uint8Array(), { stream: true });
          buffer = parseSseBuffer(config.provider, buffer, onChunk);
        }
      } else if (typeof (response.body as any)[Symbol.asyncIterator] === 'function') {
        for await (const chunk of response.body as any) {
          const chunkStr = typeof chunk === 'string' ? chunk : decoder.decode(chunk);
          buffer += chunkStr;
          buffer = parseSseBuffer(config.provider, buffer, onChunk);
        }
      } else {
        throw new Error('Response body is not a readable stream.');
      }
    } catch (e) {
      throw new Error(`LLM streaming execution failed: ${e instanceof Error ? e.message : String(e)}`);
    }
  }

  async ocrImage(
    config: LLMProviderConfig,
    file: { buffer: Buffer; mimetype: string; originalname: string }
  ): Promise<string> {
    const { provider, apiKey, endpoint, model } = config;
    if (!['openai', 'gemini', 'claude'].includes(provider)) {
      throw new Error(
        `OCR is only supported natively for OpenAI, Google Gemini, and Anthropic Claude. Your current provider is set to: '${provider}'. Please update your AI settings to a multimodal cloud model to process images.`
      );
    }

    const base64Image = file.buffer.toString('base64');
    const systemPrompt =
      'You are an expert OCR utility. Extract all text visible in the uploaded image. Output ONLY the extracted text, retaining paragraphs and list formats. Do not include introductory notes, conversational remarks, or code block backticks. If the image is handwritten, decipher the writing as accurately as possible.';

    const url = resolveEndpoint(provider, endpoint);
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    let body: Record<string, unknown>;

    if (provider === 'claude') {
      headers['x-api-key'] = apiKey;
      headers['anthropic-version'] = '2023-06-01';
      body = {
        model,
        system: systemPrompt,
        messages: [
          {
            role: 'user',
            content: [
              { type: 'text', text: 'Extract the text from this image:' },
              {
                type: 'image',
                source: {
                  type: 'base64',
                  media_type: file.mimetype === 'image/jpg' ? 'image/jpeg' : file.mimetype,
                  data: base64Image,
                },
              },
            ],
          },
        ],
        temperature: 0.3,
        max_tokens: 1500,
      };
    } else {
      headers['Authorization'] = `Bearer ${apiKey}`;
      body = {
        model,
        messages: [
          { role: 'system', content: systemPrompt },
          {
            role: 'user',
            content: [
              { type: 'text', text: 'Extract the text from this image:' },
              {
                type: 'image_url',
                image_url: { url: `data:${file.mimetype};base64,${base64Image}` },
              },
            ],
          },
        ],
        temperature: 0.3,
        max_tokens: 1500,
      };
    }

    try {
      const response = await fetch(url, {
        method: 'POST',
        headers,
        body: JSON.stringify(body),
      });

      if (!response.ok) {
        const errText = await response.text();
        throw new Error(`AI Provider OCR HTTP Error (${response.status}): ${errText}`);
      }

      const resJson = (await response.json()) as {
        content?: Array<{ text?: string }>;
        choices?: Array<{ message?: { content?: string } }>;
      };
      if (provider === 'claude') {
        return resJson?.content?.[0]?.text || '';
      }
      return resJson?.choices?.[0]?.message?.content || '';
    } catch (e) {
      throw new Error(`OCR extraction via LLM failed: ${e instanceof Error ? e.message : String(e)}`);
    }
  }
}

export class MockLLMProviderAdapter implements LLMProviderPort {
  async complete(_config: LLMProviderConfig, history: LLMMessageInput[], systemPrompt: string): Promise<string> {
    const lastUserMessage = history[history.length - 1]?.content || '';
    if (systemPrompt.includes('quiz')) {
      return JSON.stringify([
        {
          question: 'What is the primary function of the Operating System kernel?',
          options: [
            'Manage system resources and hardware',
            'Render user interface graphics',
            'Compile source code files',
            'Send network requests',
          ],
          answer: 'Manage system resources and hardware',
          explanation: 'The kernel manages CPU, memory, and devices, sitting at the core of the OS.',
        },
        {
          question: 'Which scheduling algorithm is non-preemptive and selects the process with the shortest CPU burst first?',
          options: ['Round Robin', 'Shortest Job First (SJF)', 'First Come First Served', 'Priority Scheduling'],
          answer: 'Shortest Job First (SJF)',
          explanation: 'Non-preemptive SJF runs processes to completion based on their burst length.',
        },
      ]);
    }
    if (systemPrompt.includes('flashcard')) {
      return JSON.stringify([
        { front: 'Process', back: 'An active instance of a running program containing program code and current activity.' },
        { front: 'Thread', back: 'The smallest sequence of programmed instructions that can be managed independently by a scheduler.' },
        { front: 'Virtual Memory', back: 'A memory management technique that uses secondary storage to act as primary RAM memory.' },
      ]);
    }
    if (systemPrompt.includes('assignment') || systemPrompt.includes('project')) {
      return JSON.stringify([
        { title: 'Review guidelines and rubric specifications', priority: 'HIGH' },
        { title: 'Design the logic flow and pseudo-code modules', priority: 'MEDIUM' },
        { title: 'Write initial implementation functions', priority: 'MEDIUM' },
        { title: 'Execute verification tests and debug failures', priority: 'HIGH' },
        { title: 'Write up final report documentation and submit', priority: 'LOW' },
      ]);
    }
    if (systemPrompt.includes('plan')) {
      return JSON.stringify([
        { time: '09:00 - 10:30', activity: 'Study Operating Systems (Focus: Scheduling algorithms)', priority: 'HIGH' },
        { time: '11:00 - 12:30', activity: 'Code Project repository modules', priority: 'MEDIUM' },
        { time: '14:00 - 15:30', activity: 'Review assignments pending deadlines', priority: 'MEDIUM' },
      ]);
    }

    return `[Sandbox/Mock Mode] Thank you for your question! Here is a mock response because you configured 'mock' as your API key, or no API credentials were found in your settings.

Your message was: "${lastUserMessage}"

If you want real AI completions, please configure a valid API key (for OpenAI, Gemini, Claude, or DeepSeek) or start a local LLM server (Ollama or LM Studio) in the AI Settings dashboard.`;
  }

  async stream(
    config: LLMProviderConfig,
    history: LLMMessageInput[],
    systemPrompt: string,
    onChunk: (chunk: string) => void
  ): Promise<void> {
    const mockReply = await this.complete(config, history, systemPrompt);
    const chunks = mockReply.match(/.{1,8}/g) || [mockReply];
    for (const chunk of chunks) {
      onChunk(chunk);
      await new Promise((resolve) => setTimeout(resolve, 25));
    }
  }

  async ocrImage(
    _config: LLMProviderConfig,
    file: { buffer: Buffer; mimetype: string; originalname: string }
  ): Promise<string> {
    return `[Sandbox/Mock OCR Mode] Extracted text from uploaded image (${file.originalname}):
      
" UniManager - By Satyam
All-in-One Student Operating System
1. Study Streak: 12 days
2. Pending Assignments: 3
3. Midterm exams are scheduled next week. Review DBMS and OS notes! "`;
  }
}

export const httpLLMAdapter = new HttpLLMProviderAdapter();
export const mockLLMAdapter = new MockLLMProviderAdapter();

export function selectLLMAdapter(config: LLMProviderConfig): LLMProviderPort {
  return config.isMock ? mockLLMAdapter : httpLLMAdapter;
}
