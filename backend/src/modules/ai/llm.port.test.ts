import {
  MockLLMProviderAdapter,
  parseSseBuffer,
  resolveEndpoint,
  resolveProviderConfig,
} from './llm.port';
import { extractKeywords } from './workspaceContext';

describe('LLM port & adapters', () => {
  it('resolves provider endpoints cleanly', () => {
    expect(resolveEndpoint('openai', null)).toBe('https://api.openai.com/v1/chat/completions');
    expect(resolveEndpoint('openai', 'https://proxy.example/v1/')).toBe('https://proxy.example/v1/chat/completions');
    expect(resolveEndpoint('ollama', 'http://localhost:11434')).toBe('http://localhost:11434/v1/chat/completions');
    expect(resolveEndpoint('claude', null)).toBe('https://api.anthropic.com/v1/messages');
  });

  it('activates mock mode when apiKey is missing for cloud providers or set to mock', () => {
    const cloudNoKey = resolveProviderConfig({
      id: 's1',
      userId: 'u1',
      provider: 'openai',
      apiKey: null,
      endpoint: null,
      model: null,
      temperature: 0.5,
      maxTokens: 1000,
      systemPrompt: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    expect(cloudNoKey.isMock).toBe(true);
    expect(cloudNoKey.model).toBe('gpt-4o-mini');

    const localOllama = resolveProviderConfig({
      id: 's2',
      userId: 'u1',
      provider: 'ollama',
      apiKey: null,
      endpoint: null,
      model: null,
      temperature: 0.7,
      maxTokens: 2048,
      systemPrompt: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    expect(localOllama.isMock).toBe(false);
    expect(localOllama.model).toBe('llama3');
  });

  it('parses OpenAI and Claude SSE buffers while preserving incomplete trailing lines', () => {
    const openAiChunks: string[] = [];
    const leftover = parseSseBuffer(
      'openai',
      'data: {"choices":[{"delta":{"content":"Hello "}}]}\n\ndata: {"choices":[{"delta":{"content":"world"}}]}\ndata: {"choices":[{"delta":',
      (c) => openAiChunks.push(c)
    );
    expect(openAiChunks).toEqual(['Hello ', 'world']);
    expect(leftover).toBe('data: {"choices":[{"delta":');

    const claudeChunks: string[] = [];
    parseSseBuffer(
      'claude',
      'data: {"type":"content_block_delta","delta":{"text":"Hi"}}\ndata: [DONE]\n',
      (c) => claudeChunks.push(c)
    );
    expect(claudeChunks).toEqual(['Hi']);
  });

  it('MockLLMProviderAdapter returns valid JSON for quiz and flashcard prompts', async () => {
    const adapter = new MockLLMProviderAdapter();
    const config = resolveProviderConfig(null);

    const quizJson = await adapter.complete(config, [{ role: 'USER', content: 'OS' }], 'Create a quiz');
    expect(Array.isArray(JSON.parse(quizJson))).toBe(true);

    const cardJson = await adapter.complete(config, [{ role: 'USER', content: 'OS' }], 'Create flashcard deck');
    expect(Array.isArray(JSON.parse(cardJson))).toBe(true);
  });
});

describe('workspaceContext.extractKeywords', () => {
  it('filters stopwords and punctuation', () => {
    expect(extractKeywords('Please summarize my Algorithms notes for the exam!')).toEqual([
      'algorithms',
      'notes',
      'exam',
    ]);
  });
});
