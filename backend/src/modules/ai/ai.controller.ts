import { Request, Response, NextFunction } from 'express';
import { aiConversationService } from './ai.conversation.service';
import { aiStudyToolsService } from './ai.studyTools.service';
import { getAuthUserId } from '../../utils/auth';
import { BadRequestError } from '../../utils/errors';

export class AIController {
  getSettings = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const settings = await aiConversationService.getSettings(getAuthUserId(req));
      res.status(200).json({ status: 'success', data: { settings } });
    } catch (error) {
      next(error);
    }
  };

  saveSettings = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const settings = await aiConversationService.saveSettings(getAuthUserId(req), req.body);
      res.status(200).json({ status: 'success', data: { settings } });
    } catch (error) {
      next(error);
    }
  };

  listConversations = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const conversations = await aiConversationService.listConversations(getAuthUserId(req));
      res.status(200).json({ status: 'success', results: conversations.length, data: { conversations } });
    } catch (error) {
      next(error);
    }
  };

  createConversation = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const conversation = await aiConversationService.createConversation(getAuthUserId(req));
      res.status(201).json({ status: 'success', data: { conversation } });
    } catch (error) {
      next(error);
    }
  };

  deleteConversation = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      await aiConversationService.deleteConversation(req.params.id, getAuthUserId(req));
      res.status(200).json({ status: 'success', message: 'Conversation deleted successfully.' });
    } catch (error) {
      next(error);
    }
  };

  getMessages = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const messages = await aiConversationService.getMessages(req.params.id, getAuthUserId(req));
      res.status(200).json({ status: 'success', results: messages.length, data: { messages } });
    } catch (error) {
      next(error);
    }
  };

  sendMessage = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { content, includeRag } = req.body;
      const message = await aiConversationService.sendMessage(
        getAuthUserId(req),
        req.params.id,
        content,
        includeRag ?? true
      );
      res.status(201).json({ status: 'success', data: { message } });
    } catch (error) {
      next(error);
    }
  };

  streamMessage = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const userId = getAuthUserId(req);
      const { content, includeRag } = req.body;
      const conversationId = req.params.id;

      res.setHeader('Content-Type', 'text/event-stream');
      res.setHeader('Cache-Control', 'no-cache');
      res.setHeader('Connection', 'keep-alive');
      res.flushHeaders();

      const sendSse = (event: string, data: unknown) => {
        res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
      };

      const message = await aiConversationService.streamMessage(
        userId,
        conversationId,
        content,
        includeRag ?? true,
        (chunk: string) => sendSse('chunk', { chunk }),
        (context: string) => sendSse('context', { context })
      );

      sendSse('done', { message });
      res.end();
    } catch (error: any) {
      if (res.headersSent) {
        res.write(`event: error\ndata: ${JSON.stringify({ message: error.message })}\n\n`);
        res.end();
      } else {
        next(error);
      }
    }
  };

  summarizePDF = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const userId = getAuthUserId(req);
      if (!req.file) {
        throw new BadRequestError('No PDF file uploaded.');
      }
      const summary = await aiStudyToolsService.summarizePDF(userId, req.file);
      res.status(200).json({ status: 'success', data: { summary } });
    } catch (error) {
      next(error);
    }
  };

  ocrImage = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const userId = getAuthUserId(req);
      if (!req.file) {
        throw new BadRequestError('No image file uploaded.');
      }
      const text = await aiStudyToolsService.ocrImage(userId, req.file);
      res.status(200).json({ status: 'success', data: { text } });
    } catch (error) {
      next(error);
    }
  };

  generateStudyPlan = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { availableHours, weakSubjects, examIds } = req.body;
      const plan = await aiStudyToolsService.generateStudyPlan(getAuthUserId(req), {
        availableHours: availableHours ? Number(availableHours) : 4,
        weakSubjects: Array.isArray(weakSubjects) ? weakSubjects : [],
        examIds: Array.isArray(examIds) ? examIds : [],
      });
      res.status(200).json({ status: 'success', data: { plan } });
    } catch (error) {
      next(error);
    }
  };

  assignmentAssistant = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const userId = getAuthUserId(req);
      const { assignmentId } = req.body;
      if (!assignmentId) {
        throw new BadRequestError('Assignment ID is required.');
      }
      const tasks = await aiStudyToolsService.assignmentAssistant(userId, assignmentId);
      res.status(200).json({ status: 'success', data: { tasks } });
    } catch (error) {
      next(error);
    }
  };

  generateRevisionNotes = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { content, noteId } = req.body;
      const notes = await aiStudyToolsService.generateRevisionNotes(getAuthUserId(req), { content, noteId });
      res.status(200).json({ status: 'success', data: { notes } });
    } catch (error) {
      next(error);
    }
  };

  generateFlashcards = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { topic, content, noteId } = req.body;
      const flashcards = await aiStudyToolsService.generateFlashcards(getAuthUserId(req), { topic, content, noteId });
      res.status(200).json({ status: 'success', data: { flashcards } });
    } catch (error) {
      next(error);
    }
  };

  generateQuiz = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { topic, content, noteId, questionCount } = req.body;
      const quiz = await aiStudyToolsService.generateQuiz(getAuthUserId(req), {
        topic,
        content,
        noteId,
        questionCount: questionCount ? Number(questionCount) : 5,
      });
      res.status(200).json({ status: 'success', data: { quiz } });
    } catch (error) {
      next(error);
    }
  };

  projectAssistant = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const userId = getAuthUserId(req);
      const { projectId } = req.body;
      if (!projectId) {
        throw new BadRequestError('Project ID is required.');
      }
      const tasks = await aiStudyToolsService.projectAssistant(userId, projectId);
      res.status(200).json({ status: 'success', data: { tasks } });
    } catch (error) {
      next(error);
    }
  };
}
