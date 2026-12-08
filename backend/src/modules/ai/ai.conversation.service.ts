import { AISetting, Conversation, Message } from '@prisma/client';
import { prisma } from '../../utils/prisma';
import { getDefaultModelForProvider, resolveProviderConfig, selectLLMAdapter } from './llm.port';
import { workspaceContextBuilder } from './workspaceContext';

export class AIConversationService {
  async getRawSettings(userId: string): Promise<AISetting | null> {
    return prisma.aISetting.findFirst({ where: { userId } });
  }

  async getSettings(userId: string) {
    const settings = await this.getRawSettings(userId);
    if (!settings) {
      return {
        provider: 'openai',
        apiKey: '',
        endpoint: '',
        model: 'gpt-4o-mini',
        temperature: 0.7,
        maxTokens: 2048,
        systemPrompt:
          'You are UniManager Assistant, a helpful AI tutor integrated into the student workspace. Assist students with notes, assignments, planning, and academic work.',
      };
    }

    return {
      ...settings,
      apiKey: settings.apiKey
        ? `${settings.apiKey.substring(0, 6)}...${settings.apiKey.substring(settings.apiKey.length - 4)}`
        : '',
    };
  }

  async saveSettings(
    userId: string,
    data: {
      provider: string;
      apiKey?: string | null;
      endpoint?: string | null;
      model?: string | null;
      temperature?: number;
      maxTokens?: number;
      systemPrompt?: string | null;
    }
  ): Promise<AISetting> {
    const existing = await this.getRawSettings(userId);

    let apiKey = data.apiKey;
    if (apiKey && apiKey.includes('...') && existing) {
      apiKey = existing.apiKey;
    }

    const payload = {
      provider: data.provider,
      apiKey: apiKey || null,
      endpoint: data.endpoint || null,
      model: data.model || null,
      temperature: data.temperature,
      maxTokens: data.maxTokens,
      systemPrompt: data.systemPrompt || null,
    };

    if (existing) {
      return prisma.aISetting.update({
        where: { id: existing.id },
        data: payload,
      });
    }

    return prisma.aISetting.create({
      data: {
        userId,
        provider: payload.provider,
        apiKey: payload.apiKey,
        endpoint: payload.endpoint,
        model: payload.model,
        temperature: payload.temperature ?? 0.7,
        maxTokens: payload.maxTokens ?? 2048,
        systemPrompt: payload.systemPrompt,
      },
    });
  }

  async listConversations(userId: string) {
    const convs = await prisma.conversation.findMany({
      where: { userId },
      include: {
        messages: {
          orderBy: { createdAt: 'desc' },
          take: 1,
        },
      },
      orderBy: { updatedAt: 'desc' },
    });

    return convs.map((c) => ({
      id: c.id,
      provider: c.provider,
      model: c.model,
      updatedAt: c.updatedAt,
      lastMessage: c.messages[0] ? c.messages[0].content : 'No messages yet.',
    }));
  }

  async createConversation(userId: string): Promise<Conversation> {
    const settings = await this.getRawSettings(userId);
    const provider = settings?.provider || 'openai';
    const model = settings?.model || getDefaultModelForProvider(provider);

    return prisma.conversation.create({
      data: { userId, provider, model },
    });
  }

  private async requireConversation(id: string, userId: string): Promise<Conversation> {
    const conversation = await prisma.conversation.findFirst({ where: { id, userId } });
    if (!conversation) {
      throw new Error('Conversation not found or unauthorized');
    }
    return conversation;
  }

  async deleteConversation(id: string, userId: string): Promise<Conversation> {
    await this.requireConversation(id, userId);
    return prisma.conversation.delete({ where: { id } });
  }

  async getMessages(conversationId: string, userId: string): Promise<Message[]> {
    await this.requireConversation(conversationId, userId);
    return prisma.message.findMany({
      where: { conversationId, conversation: { userId } },
      orderBy: { createdAt: 'asc' },
    });
  }

  private async createMessage(conversationId: string, role: string, content: string): Promise<Message> {
    const [message] = await prisma.$transaction([
      prisma.message.create({ data: { conversationId, role, content } }),
      prisma.conversation.update({ where: { id: conversationId }, data: { updatedAt: new Date() } }),
    ]);
    return message;
  }

  private async preparePromptContext(
    userId: string,
    conversationId: string,
    content: string,
    includeRag: boolean,
    modelOverride: string
  ) {
    await this.createMessage(conversationId, 'USER', content);

    const settings = await this.getRawSettings(userId);
    const config = resolveProviderConfig(settings, modelOverride);
    const systemPrompt =
      settings?.systemPrompt ||
      'You are UniManager Assistant, a helpful AI tutor integrated into the student workspace.';

    const rawHistory = await prisma.message.findMany({
      where: { conversationId, conversation: { userId } },
      orderBy: { createdAt: 'asc' },
    });
    const recentHistory = rawHistory.slice(-10);

    const { combinedSystemPrompt, ragContext } = await workspaceContextBuilder.buildSystemPrompt(
      userId,
      systemPrompt,
      content,
      includeRag
    );

    return { config, recentHistory, combinedSystemPrompt, ragContext };
  }

  async sendMessage(userId: string, conversationId: string, content: string, includeRag: boolean): Promise<Message> {
    const conversation = await this.requireConversation(conversationId, userId);
    const { config, recentHistory, combinedSystemPrompt } = await this.preparePromptContext(
      userId,
      conversationId,
      content,
      includeRag,
      conversation.model
    );

    const adapter = selectLLMAdapter(config);
    const assistantReply = await adapter.complete(config, recentHistory, combinedSystemPrompt);

    return this.createMessage(conversationId, 'ASSISTANT', assistantReply);
  }

  async streamMessage(
    userId: string,
    conversationId: string,
    content: string,
    includeRag: boolean,
    onChunk: (chunk: string) => void,
    onContext?: (context: string) => void
  ): Promise<Message> {
    const conversation = await this.requireConversation(conversationId, userId);
    const { config, recentHistory, combinedSystemPrompt, ragContext } = await this.preparePromptContext(
      userId,
      conversationId,
      content,
      includeRag,
      conversation.model
    );

    if (ragContext && onContext) {
      onContext(ragContext);
    }

    let assistantReply = '';
    const chunkCollector = (chunk: string) => {
      assistantReply += chunk;
      onChunk(chunk);
    };

    const adapter = selectLLMAdapter(config);
    await adapter.stream(config, recentHistory, combinedSystemPrompt, chunkCollector);

    return this.createMessage(conversationId, 'ASSISTANT', assistantReply);
  }
}

export const aiConversationService = new AIConversationService();
