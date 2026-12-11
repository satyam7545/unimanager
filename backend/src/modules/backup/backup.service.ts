import fs from 'fs';
import path from 'path';
import JSZip from 'jszip';
import { prisma } from '../../utils/prisma';
import { BadRequestError } from '../../utils/errors';
import { findUploadedFile, getPrimaryUploadDir } from '../../utils/uploads';

export interface BackupFileEntry {
  filename: string;
  contentBase64: string;
  size: number;
}

const SUPPORTED_BACKUP_VERSIONS = new Set(['1.0.0', '1.1.0']);
const UPLOAD_PATH_REGEX = /\/?uploads\/([^\s"'`<>)]+)/g;

function sanitizeArchiveFilename(raw: string, fallback: string): string {
  const cleaned = raw.replace(/[<>:"/\\|?*\x00-\x1f]/g, '_').trim();
  return cleaned.slice(0, 120) || fallback;
}

function extractUploadFilenames(
  attachments: Array<{ filePath?: string | null }>,
  notes: Array<{ content?: string | null }>,
  resources: Array<{ url?: string | null }>
): string[] {
  const names = new Set<string>();

  const addCandidate = (rawPath: string) => {
    const withoutQuery = rawPath.split('?')[0];
    let decoded = withoutQuery;
    try {
      decoded = decodeURIComponent(withoutQuery);
    } catch {
      // keep raw if malformed URI encoding
    }
    const base = path.basename(decoded);
    if (base && base !== '.' && base !== '..') {
      names.add(base);
    }
  };

  for (const att of attachments) {
    if (att.filePath) {
      addCandidate(att.filePath);
    }
  }

  const scanText = (text?: string | null) => {
    if (!text) return;
    UPLOAD_PATH_REGEX.lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = UPLOAD_PATH_REGEX.exec(text)) !== null) {
      addCandidate(match[1]);
    }
  };

  for (const note of notes) scanText(note.content);
  for (const res of resources) scanText(res.url);

  return Array.from(names);
}

export class BackupService {
  // Export User Database + uploaded files (PDFs, images, attachments) to structured JSON
  async exportData(userId: string) {
    const [
      subjects,
      folders,
      tags,
      notes,
      assignments,
      tasks,
      projects,
      habits,
      events,
      resources,
      notifications,
      aiSettings,
      attachments,
      conversations,
    ] = await Promise.all([
      prisma.subject.findMany({ where: { userId } }),
      prisma.folder.findMany({ where: { userId } }),
      prisma.tag.findMany({ where: { userId } }),
      prisma.note.findMany({ where: { userId }, include: { tags: { select: { id: true } } } }),
      prisma.assignment.findMany({ where: { userId } }),
      prisma.task.findMany({ where: { userId } }),
      prisma.project.findMany({ where: { userId } }),
      prisma.habit.findMany({ where: { userId }, include: { logs: true } }),
      prisma.event.findMany({ where: { userId } }),
      prisma.resource.findMany({ where: { userId } }),
      prisma.notification.findMany({ where: { userId } }),
      prisma.aISetting.findMany({ where: { userId } }),
      prisma.attachment.findMany({ where: { userId } }),
      prisma.conversation.findMany({ where: { userId }, include: { messages: true } }),
    ]);

    const referencedFiles = extractUploadFilenames(attachments, notes, resources);
    const files: BackupFileEntry[] = [];
    const missingFiles: string[] = [];

    for (const filename of referencedFiles) {
      const resolvedPath = findUploadedFile(filename);
      if (!resolvedPath) {
        missingFiles.push(filename);
        continue;
      }
      try {
        const buffer = await fs.promises.readFile(resolvedPath);
        files.push({
          filename,
          contentBase64: buffer.toString('base64'),
          size: buffer.length,
        });
      } catch {
        missingFiles.push(filename);
      }
    }

    return {
      version: '1.1.0',
      exportedAt: new Date().toISOString(),
      userId,
      data: {
        subjects,
        folders,
        tags,
        notes,
        assignments,
        tasks,
        projects,
        habits,
        events,
        resources,
        notifications,
        aiSettings: aiSettings.map((s) => ({
          ...s,
          apiKey: null,
        })),
        attachments,
        conversations,
        files,
        missingFiles,
      },
    };
  }

  // Export User Database + uploaded files (PDFs, images, attachments) + notes (.md) as a ZIP archive
  async exportZipBuffer(userId: string): Promise<Buffer> {
    const dump = await this.exportData(userId);
    const zip = new JSZip();

    // Store raw files in files/ folder and keep backup.json lightweight (without duplicate base64)
    const { files = [], ...jsonData } = dump.data;
    const filesFolder = zip.folder('files');
    for (const file of files) {
      if (filesFolder && file.contentBase64) {
        filesFolder.file(path.basename(file.filename), Buffer.from(file.contentBase64, 'base64'));
      }
    }

    // Export readable Markdown copies of all notes in notes/ folder
    const notesFolder = zip.folder('notes');
    const usedNoteNames = new Set<string>();
    for (const note of jsonData.notes || []) {
      if (!notesFolder) break;
      const baseTitle = sanitizeArchiveFilename(note.title || 'Untitled Note', 'Untitled Note');
      let fileName = `${baseTitle}.md`;
      let suffix = 2;
      while (usedNoteNames.has(fileName.toLowerCase())) {
        fileName = `${baseTitle} (${suffix++}).md`;
      }
      usedNoteNames.add(fileName.toLowerCase());
      const markdown = `# ${note.title || 'Untitled Note'}\n\n${note.content || ''}\n`;
      notesFolder.file(fileName, markdown);
    }

    const zipDump = {
      ...dump,
      data: {
        ...jsonData,
        files: files.map((f) => ({ filename: f.filename, size: f.size })),
      },
    };
    zip.file('backup.json', JSON.stringify(zipDump, null, 2));

    return zip.generateAsync({
      type: 'nodebuffer',
      compression: 'DEFLATE',
      compressionOptions: { level: 6 },
    });
  }

  // Import ZIP backup archive containing backup.json and files/
  async importZipBuffer(userId: string, zipBuffer: Buffer) {
    let zip: JSZip;
    try {
      zip = await JSZip.loadAsync(zipBuffer);
    } catch {
      throw new BadRequestError('Invalid ZIP backup archive.');
    }

    const backupEntry = zip.file('backup.json');
    if (!backupEntry) {
      throw new BadRequestError('Backup archive is missing backup.json.');
    }

    let dump: any;
    try {
      const rawJson = await backupEntry.async('string');
      dump = JSON.parse(rawJson);
    } catch {
      throw new BadRequestError('backup.json inside the archive is not valid JSON.');
    }

    const binaryFiles: Array<{ filename: string; buffer: Buffer }> = [];
    for (const entry of Object.values(zip.files)) {
      if (!entry.dir && entry.name.startsWith('files/')) {
        const safeName = path.basename(entry.name);
        if (safeName && safeName !== '.' && safeName !== '..') {
          const buffer = await entry.async('nodebuffer');
          binaryFiles.push({ filename: safeName, buffer });
        }
      }
    }

    return this.importData(userId, dump, binaryFiles);
  }

  // Import JSON Dump and overwrite user's database records + uploaded files
  async importData(
    userId: string,
    dump: any,
    externalFiles: Array<{ filename: string; buffer: Buffer }> = []
  ) {
    if (!dump || !SUPPORTED_BACKUP_VERSIONS.has(dump.version) || !dump.data) {
      throw new BadRequestError('Invalid backup file structure or unsupported version.');
    }

    const {
      subjects = [],
      folders = [],
      tags = [],
      notes = [],
      assignments = [],
      tasks = [],
      projects = [],
      habits = [],
      events = [],
      resources = [],
      notifications = [],
      aiSettings = [],
      attachments = [],
      conversations = [],
      files = [],
    } = dump.data;

    const validTagIds = new Set<string>(tags.map((t: any) => t.id).filter(Boolean));

    // Run clean-up and import operations inside a database transaction to prevent corruption on failure
    await prisma.$transaction(async (tx) => {
      // 1. CLEAR existing records in correct child-to-parent order to satisfy constraints
      await tx.message.deleteMany({ where: { conversation: { userId } } });
      await tx.conversation.deleteMany({ where: { userId } });
      await tx.habitLog.deleteMany({ where: { habit: { userId } } });
      await tx.task.deleteMany({ where: { userId } });
      await tx.attachment.deleteMany({ where: { userId } });
      await tx.note.deleteMany({ where: { userId } });
      await tx.resource.deleteMany({ where: { userId } });
      await tx.event.deleteMany({ where: { userId } });
      await tx.assignment.deleteMany({ where: { userId } });
      await tx.project.deleteMany({ where: { userId } });
      await tx.habit.deleteMany({ where: { userId } });
      await tx.tag.deleteMany({ where: { userId } });
      await tx.folder.deleteMany({ where: { userId } });
      await tx.subject.deleteMany({ where: { userId } });
      await tx.notification.deleteMany({ where: { userId } });
      await tx.aISetting.deleteMany({ where: { userId } });

      // 2. RE-CREATE independent parent tables
      // Re-create AI Settings
      if (aiSettings.length > 0) {
        await tx.aISetting.createMany({
          data: aiSettings.map((settings: any) => ({
            id: settings.id,
            provider: settings.provider,
            apiKey: settings.apiKey,
            endpoint: settings.endpoint,
            model: settings.model,
            temperature: settings.temperature,
            maxTokens: settings.maxTokens,
            systemPrompt: settings.systemPrompt,
            userId,
          })),
        });
      }

      // Re-create Notifications
      if (notifications.length > 0) {
        await tx.notification.createMany({
          data: notifications.map((notif: any) => ({
            id: notif.id,
            title: notif.title,
            message: notif.message,
            isRead: notif.isRead,
            userId,
            createdAt: new Date(notif.createdAt),
          })),
        });
      }

      // Re-create Course Subjects
      if (subjects.length > 0) {
        await tx.subject.createMany({
          data: subjects.map((sub: any) => ({
            id: sub.id,
            name: sub.name,
            color: sub.color,
            semester: sub.semester ?? null,
            userId,
            createdAt: new Date(sub.createdAt),
          })),
        });
      }

      // Re-create Folders (Pass 1: Insert without parentId to satisfy constraints)
      if (folders.length > 0) {
        await tx.folder.createMany({
          data: folders.map((fold: any) => ({
            id: fold.id,
            name: fold.name,
            parentId: null,
            userId,
            createdAt: new Date(fold.createdAt),
          })),
        });
      }

      // Re-create Tags
      if (tags.length > 0) {
        await tx.tag.createMany({
          data: tags.map((t: any) => ({
            id: t.id,
            name: t.name,
            color: t.color,
            userId,
            createdAt: new Date(t.createdAt),
          })),
        });
      }

      // Re-create Projects
      if (projects.length > 0) {
        await tx.project.createMany({
          data: projects.map((proj: any) => ({
            id: proj.id,
            name: proj.name,
            description: proj.description,
            githubUrl: proj.githubUrl,
            progress: proj.progress,
            userId,
            createdAt: new Date(proj.createdAt),
          })),
        });
      }

      // Re-create Habits & Logs
      if (habits.length > 0) {
        await tx.habit.createMany({
          data: habits.map((h: any) => ({
            id: h.id,
            name: h.name,
            icon: h.icon,
            frequency: h.frequency,
            target: h.target,
            userId,
            createdAt: new Date(h.createdAt),
          })),
        });

        const allHabitLogs = habits.flatMap((h: any) =>
          (h.logs || []).map((log: any) => ({
            id: log.id,
            habitId: h.id,
            completedAt: new Date(log.completedAt),
            value: log.value,
            createdAt: new Date(log.createdAt),
          }))
        );

        if (allHabitLogs.length > 0) {
          await tx.habitLog.createMany({
            data: allHabitLogs,
          });
        }
      }

      // Re-create Assignments
      if (assignments.length > 0) {
        await tx.assignment.createMany({
          data: assignments.map((ass: any) => ({
            id: ass.id,
            title: ass.title,
            description: ass.description,
            priority: ass.priority,
            status: ass.status,
            deadline: new Date(ass.deadline),
            estimatedHours: ass.estimatedHours ?? 2,
            semester: ass.semester ?? null,
            subjectId: ass.subjectId,
            userId,
            createdAt: new Date(ass.createdAt),
          })),
        });
      }

      // Re-create Events
      if (events.length > 0) {
        await tx.event.createMany({
          data: events.map((ev: any) => ({
            id: ev.id,
            title: ev.title,
            description: ev.description,
            startAt: new Date(ev.startAt),
            endAt: new Date(ev.endAt),
            color: ev.color,
            isAllDay: ev.isAllDay,
            eventType: ev.eventType || 'EVENT',
            subjectId: ev.subjectId,
            userId,
            createdAt: new Date(ev.createdAt),
          })),
        });
      }

      // Re-create Resources
      if (resources.length > 0) {
        await tx.resource.createMany({
          data: resources.map((r: any) => ({
            id: r.id,
            title: r.title,
            type: r.type,
            url: r.url,
            subjectId: r.subjectId,
            userId,
            createdAt: new Date(r.createdAt),
          })),
        });
      }

      // Re-create Notes and Many-To-Many Tags linkage
      for (const n of notes) {
        await tx.note.create({
          data: {
            id: n.id,
            title: n.title,
            content: n.content,
            isRichText: n.isRichText,
            isPinned: n.isPinned,
            isFavorite: n.isFavorite,
            semester: n.semester ?? null,
            folderId: n.folderId,
            subjectId: n.subjectId,
            userId,
            createdAt: new Date(n.createdAt),
            tags: {
              connect: (n.tags || [])
                .map((t: any) => t.id)
                .filter((id: string) => validTagIds.has(id))
                .map((id: string) => ({ id })),
            },
          },
        });
      }

      // Re-create Attachments
      if (attachments.length > 0) {
        await tx.attachment.createMany({
          data: attachments.map((att: any) => ({
            id: att.id,
            fileName: att.fileName,
            fileType: att.fileType,
            filePath: att.filePath,
            fileSize: att.fileSize,
            noteId: att.noteId,
            projectId: att.projectId,
            assignmentId: att.assignmentId,
            userId,
            createdAt: new Date(att.createdAt),
          })),
        });
      }

      // Re-create Tasks (Pass 1: Insert setting parentId to null to prevent self-reference block)
      if (tasks.length > 0) {
        await tx.task.createMany({
          data: tasks.map((task: any) => ({
            id: task.id,
            title: task.title,
            status: task.status,
            priority: task.priority,
            order: task.order,
            columnId: task.columnId,
            projectId: task.projectId,
            assignmentId: task.assignmentId,
            parentId: null,
            date: task.date ? new Date(task.date) : null,
            timeSlot: task.timeSlot,
            estimatedMinutes: task.estimatedMinutes ?? 25,
            actualMinutes: task.actualMinutes ?? null,
            userId,
            createdAt: new Date(task.createdAt),
          })),
        });
      }

      // 3. SECOND PASS UPDATES: Link child relations for self-referential tables
      // Link Folders parentId pointers
      for (const fold of folders) {
        if (fold.parentId) {
          await tx.folder.update({
            where: { id: fold.id },
            data: { parentId: fold.parentId },
          });
        }
      }

      // Link Tasks parentId pointers
      for (const task of tasks) {
        if (task.parentId) {
          await tx.task.update({
            where: { id: task.id },
            data: { parentId: task.parentId },
          });
        }
      }

      // Re-create AI Conversations & Messages
      if (conversations.length > 0) {
        await tx.conversation.createMany({
          data: conversations.map((conv: any) => ({
            id: conv.id,
            title: conv.title,
            userId,
            createdAt: new Date(conv.createdAt),
          })),
        });

        const allMessages = conversations.flatMap((conv: any) =>
          (conv.messages || []).map((msg: any) => ({
            id: msg.id,
            role: msg.role,
            content: msg.content,
            conversationId: conv.id,
            createdAt: new Date(msg.createdAt),
          }))
        );

        if (allMessages.length > 0) {
          await tx.message.createMany({
            data: allMessages,
          });
        }
      }
    }, { timeout: 30000, maxWait: 10000 });

    // Restore uploaded binary files (PDFs, images, attachments) to active uploads directory
    let restoredFiles = 0;
    const filesToWrite: Array<{ filename: string; buffer: Buffer }> = [...externalFiles];

    if (Array.isArray(files)) {
      for (const file of files) {
        if (file && typeof file.filename === 'string' && typeof file.contentBase64 === 'string') {
          filesToWrite.push({
            filename: file.filename,
            buffer: Buffer.from(file.contentBase64, 'base64'),
          });
        }
      }
    }

    if (filesToWrite.length > 0) {
      const uploadDir = getPrimaryUploadDir();
      await fs.promises.mkdir(uploadDir, { recursive: true });

      for (const file of filesToWrite) {
        const safeName = path.basename(file.filename);
        if (!safeName || safeName === '.' || safeName === '..') {
          continue;
        }
        const targetPath = path.join(uploadDir, safeName);
        await fs.promises.writeFile(targetPath, file.buffer);
        restoredFiles++;
      }
    }

    return {
      restoredCounts: {
        subjects: subjects.length,
        notes: notes.length,
        attachments: attachments.length,
        files: restoredFiles,
        assignments: assignments.length,
        tasks: tasks.length,
        projects: projects.length,
        habits: habits.length,
        events: events.length,
        conversations: conversations.length,
      },
    };
  }
}
