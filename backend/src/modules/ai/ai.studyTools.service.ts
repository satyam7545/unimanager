import pdfParse from 'pdf-parse';
import { prisma } from '../../utils/prisma';
import { resolveProviderConfig, selectLLMAdapter } from './llm.port';

export class AIStudyToolsService {
  private async executeDirectCompletion(
    userId: string,
    systemPrompt: string,
    userPrompt: string,
    isJsonExpected: boolean = false
  ): Promise<string> {
    const settings = await prisma.aISetting.findFirst({ where: { userId } });
    const config = resolveProviderConfig(settings);
    const adapter = selectLLMAdapter(config);

    let response = await adapter.complete(
      config,
      [{ role: 'USER', content: userPrompt }],
      systemPrompt
    );

    if (isJsonExpected) {
      response = response.trim();
      if (response.startsWith('```')) {
        response = response.replace(/^```[a-zA-Z]*\n/, '');
        response = response.replace(/\n```$/, '');
      }
      response = response.trim();
    }

    return response;
  }

  async summarizePDF(userId: string, file: Express.Multer.File): Promise<string> {
    let parsedText = '';
    if (pdfParse && typeof (pdfParse as any).PDFParse === 'function') {
      const uint8Array = new Uint8Array(file.buffer.buffer, file.buffer.byteOffset, file.buffer.byteLength);
      const parser = new ((pdfParse as any).PDFParse)(uint8Array);
      const pdfData = await parser.getText();
      parsedText = pdfData.text || '';
    } else {
      const parsePDF = typeof pdfParse === 'function' ? pdfParse : (pdfParse as any).default;
      const pdfData = await parsePDF(file.buffer);
      parsedText = pdfData.text || '';
    }
    if (!parsedText.trim()) {
      throw new Error(
        'PDF file appears to be empty or contains only non-readable scanned images. Try running Image OCR on screenshots instead.'
      );
    }

    const textSlice = parsedText.slice(0, 12000);
    const systemPrompt =
      "You are an expert academic tutor. Summarize the text extracted from the student's uploaded PDF file. Provide a structured summary containing: 1) A high-level overview, 2) Key study themes and definitions, 3) Detailed bullet points explaining core concepts, and 4) A glossary of important terms. Use markdown formatting with clear headers, bold text, and lists.";
    const userPrompt = `Here is the text extracted from the PDF document:\n\n${textSlice}\n\nSummarize this content thoroughly.`;

    return this.executeDirectCompletion(userId, systemPrompt, userPrompt, false);
  }

  async ocrImage(userId: string, file: Express.Multer.File): Promise<string> {
    const settings = await prisma.aISetting.findFirst({ where: { userId } });
    const config = resolveProviderConfig(settings);
    const adapter = selectLLMAdapter(config);
    return adapter.ocrImage(config, file);
  }

  async generateStudyPlan(
    userId: string,
    options: { availableHours: number; weakSubjects: string[]; examIds: string[] }
  ): Promise<string> {
    const [subjects, exams] = await Promise.all([
      prisma.subject.findMany({ where: { userId } }),
      prisma.event.findMany({
        where: { userId, title: { contains: 'exam' } },
      }),
    ]);

    const subjectsList = subjects.map((s) => s.name).join(', ') || 'General subjects';
    const weakSubjectsStr = options.weakSubjects.join(', ') || 'None specified';
    const examsStr =
      exams.map((e) => `${e.title} (on ${e.startAt.toISOString().split('T')[0]})`).join(', ') ||
      'No upcoming exams found';

    const systemPrompt = `You are a Smart Academic Scheduler. Design a personalized daily study timeline based on the student's active subjects, weak courses, and upcoming exams. 
IMPORTANT: Your output MUST be a valid JSON array, containing objects with exactly these fields: "time" (string, e.g. "09:00 - 10:30"), "activity" (string, describing the study task/focus), and "priority" (string, enum: "LOW", "MEDIUM", "HIGH"). 
Do NOT include any markdown code blocks, conversational text, or explanation before or after the JSON array. Output strictly valid JSON.`;

    const userPrompt = `Generate a daily study plan for a total of ${options.availableHours} available hours today.
- Student Subjects: ${subjectsList}
- Weak Subjects needing extra focus: ${weakSubjectsStr}
- Upcoming Exams to prepare for: ${examsStr}

Synthesize a list of 2-5 highly focused study blocks fitting within the available hours, prioritizing weak subjects and upcoming exam prep.`;

    return this.executeDirectCompletion(userId, systemPrompt, userPrompt, true);
  }

  async assignmentAssistant(userId: string, assignmentId: string): Promise<string> {
    const assignment = await prisma.assignment.findFirst({
      where: { id: assignmentId, userId },
      include: { subject: true },
    });

    if (!assignment) {
      throw new Error('Assignment not found');
    }

    const subjectName = assignment.subject?.name || 'General';
    const systemPrompt = `You are an Academic Assignment Decomposition Assistant. Break down the user's assignment into a logical sequence of smaller, bite-sized tasks.
IMPORTANT: Your output MUST be a valid JSON array of objects, containing exactly these fields: "title" (string, describing the task), and "priority" (string, enum: "LOW", "MEDIUM", "HIGH").
Do NOT include markdown formatting, backticks, or any conversational text. Output strictly valid JSON.`;

    const userPrompt = `Decompose this assignment:
- Title: ${assignment.title}
- Description: ${assignment.description || 'No additional description'}
- Course Subject: ${subjectName}
- Target Deadline: ${assignment.deadline.toISOString()}

Generate a sequence of 3-7 actionable subtasks (e.g. initial outline, drafting sections, review/proofreading) that the student can check off.`;

    return this.executeDirectCompletion(userId, systemPrompt, userPrompt, true);
  }

  private async resolveNoteOrText(
    userId: string,
    options: { topic?: string; content?: string; noteId?: string }
  ): Promise<string> {
    let textToAnalyze = options.content || options.topic || '';

    if (options.noteId) {
      const note = await prisma.note.findFirst({
        where: { id: options.noteId, userId },
      });
      if (note) {
        textToAnalyze = `Note Title: ${note.title}\n\nNote Content:\n${note.content}`;
      }
    }

    return textToAnalyze;
  }

  async generateRevisionNotes(userId: string, options: { content?: string; noteId?: string }): Promise<string> {
    const textToAnalyze = await this.resolveNoteOrText(userId, options);
    if (!textToAnalyze.trim()) {
      throw new Error('No content was provided to generate revision notes.');
    }

    const systemPrompt =
      'You are an expert Revision Notes Generator. Condense the uploaded lecture, study guide, or student note text into concise, high-yield study revision notes. Organize the output cleanly using Markdown, including: 1) Executive Summary (2-3 sentences), 2) Bulleted key concepts and formulas, 3) Contrast/comparison tables where applicable, and 4) Quick-reference review FAQs. Keep it punchy and easily read.';
    const userPrompt = `Generate revision notes based on the following content:\n\n${textToAnalyze.slice(0, 15000)}`;

    return this.executeDirectCompletion(userId, systemPrompt, userPrompt, false);
  }

  async generateFlashcards(userId: string, options: { topic?: string; content?: string; noteId?: string }): Promise<string> {
    const textToAnalyze = await this.resolveNoteOrText(userId, options);
    if (!textToAnalyze.trim()) {
      throw new Error('No content or topic was provided to generate flashcards.');
    }

    const systemPrompt = `You are a Flashcard Study Generator. Construct a list of Q&A-style flashcards based on the provided text.
IMPORTANT: Your output MUST be a valid JSON array of objects, containing exactly these fields: "front" (string, the question, definition term, or prompt), and "back" (string, the answer or explanation).
Do NOT include markdown markers, backticks, or any conversational remarks. Output strictly valid JSON.`;

    const userPrompt = `Create a deck of 3-10 flashcards from the following content:\n\n${textToAnalyze.slice(0, 12000)}`;

    return this.executeDirectCompletion(userId, systemPrompt, userPrompt, true);
  }

  async generateQuiz(
    userId: string,
    options: { topic?: string; content?: string; noteId?: string; questionCount: number }
  ): Promise<string> {
    const textToAnalyze = await this.resolveNoteOrText(userId, options);
    if (!textToAnalyze.trim()) {
      throw new Error('No content or topic was provided to generate a quiz.');
    }

    const systemPrompt = `You are an Academic Quiz Creator. Construct a multiple-choice practice quiz based on the provided content.
IMPORTANT: Your output MUST be a valid JSON array of objects, containing exactly these fields:
- "question" (string, the MCQ question)
- "options" (array of 4 strings, the possible answers)
- "answer" (string, matching EXACTLY one of the choices in the options array)
- "explanation" (string, explaining why the correct choice is right)
Do NOT include markdown markers, backticks, or any conversational remarks. Output strictly valid JSON.`;

    const userPrompt = `Generate a quiz with exactly ${options.questionCount} multiple-choice questions based on the following content:\n\n${textToAnalyze.slice(0, 12000)}`;

    return this.executeDirectCompletion(userId, systemPrompt, userPrompt, true);
  }

  async projectAssistant(userId: string, projectId: string): Promise<string> {
    const project = await prisma.project.findFirst({
      where: { id: projectId, userId },
    });

    if (!project) {
      throw new Error('Project not found');
    }

    const systemPrompt = `You are a Project Architecture and Task Assistant. Break down the user's project details into logical implementation milestones.
IMPORTANT: Your output MUST be a valid JSON array of objects, containing exactly these fields: "title" (string, describing the task), and "priority" (string, enum: "LOW", "MEDIUM", "HIGH", "URGENT").
Do NOT include markdown code block syntax, backticks, or conversational text. Output strictly valid JSON.`;

    const userPrompt = `Decompose this project into Kanban tasks:
- Name: ${project.name}
- Description: ${project.description || 'No description provided'}

Generate a logical breakdown of 4-8 tasks (e.g. Initial scoping, design schema, write setup, code testing, deploy) that the user can map directly to their board.`;

    return this.executeDirectCompletion(userId, systemPrompt, userPrompt, true);
  }
}

export const aiStudyToolsService = new AIStudyToolsService();
