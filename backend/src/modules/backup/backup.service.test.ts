import fs from 'fs';
import os from 'os';
import path from 'path';
import { BackupService } from './backup.service';
import { prisma } from '../../utils/prisma';

jest.mock('../../utils/prisma', () => {
  const mockTx = {
    message: { deleteMany: jest.fn(), createMany: jest.fn() },
    conversation: { deleteMany: jest.fn(), createMany: jest.fn() },
    habitLog: { deleteMany: jest.fn(), createMany: jest.fn() },
    task: { deleteMany: jest.fn(), createMany: jest.fn(), update: jest.fn() },
    attachment: { deleteMany: jest.fn(), createMany: jest.fn() },
    note: { deleteMany: jest.fn(), create: jest.fn() },
    resource: { deleteMany: jest.fn(), createMany: jest.fn() },
    event: { deleteMany: jest.fn(), createMany: jest.fn() },
    assignment: { deleteMany: jest.fn(), createMany: jest.fn() },
    project: { deleteMany: jest.fn(), createMany: jest.fn() },
    habit: { deleteMany: jest.fn(), createMany: jest.fn() },
    tag: { deleteMany: jest.fn(), createMany: jest.fn() },
    folder: { deleteMany: jest.fn(), createMany: jest.fn(), update: jest.fn() },
    subject: { deleteMany: jest.fn(), createMany: jest.fn() },
    notification: { deleteMany: jest.fn(), createMany: jest.fn() },
    aISetting: { deleteMany: jest.fn(), createMany: jest.fn() },
  };

  return {
    prisma: {
      subject: { findMany: jest.fn().mockResolvedValue([]) },
      folder: { findMany: jest.fn().mockResolvedValue([]) },
      tag: { findMany: jest.fn().mockResolvedValue([]) },
      note: { findMany: jest.fn().mockResolvedValue([]) },
      assignment: { findMany: jest.fn().mockResolvedValue([]) },
      task: { findMany: jest.fn().mockResolvedValue([]) },
      project: { findMany: jest.fn().mockResolvedValue([]) },
      habit: { findMany: jest.fn().mockResolvedValue([]) },
      event: { findMany: jest.fn().mockResolvedValue([]) },
      resource: { findMany: jest.fn().mockResolvedValue([]) },
      notification: { findMany: jest.fn().mockResolvedValue([]) },
      aISetting: { findMany: jest.fn().mockResolvedValue([]) },
      attachment: { findMany: jest.fn().mockResolvedValue([]) },
      conversation: { findMany: jest.fn().mockResolvedValue([]) },
      $transaction: jest.fn(async (cb: (tx: typeof mockTx) => Promise<void>) => cb(mockTx)),
    },
  };
});

describe('BackupService', () => {
  let tempDir: string;
  const originalUploadsDir = process.env.UPLOADS_DIR;

  beforeEach(() => {
    jest.clearAllMocks();
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'unimanager-backup-test-'));
    process.env.UPLOADS_DIR = tempDir;
  });

  afterEach(() => {
    process.env.UPLOADS_DIR = originalUploadsDir;
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  it('exports attachment PDFs and embedded note upload files as base64', async () => {
    const pdfBytes = Buffer.from('%PDF-1.4 sample pdf');
    const imgBytes = Buffer.from('PNGDATA');
    fs.writeFileSync(path.join(tempDir, 'lecture.pdf'), pdfBytes);
    fs.writeFileSync(path.join(tempDir, 'diagram.png'), imgBytes);

    (prisma.attachment.findMany as jest.Mock).mockResolvedValue([
      {
        id: 'att-1',
        fileName: 'lecture.pdf',
        fileType: 'application/pdf',
        filePath: '/uploads/lecture.pdf',
        fileSize: pdfBytes.length,
        noteId: 'note-1',
        projectId: null,
        assignmentId: null,
        userId: 'user-1',
        createdAt: new Date('2026-01-01T00:00:00Z'),
      },
    ]);

    (prisma.note.findMany as jest.Mock).mockResolvedValue([
      {
        id: 'note-1',
        title: 'Lecture 1',
        content: 'See ![diagram](/uploads/diagram.png) and [missing](/uploads/missing.pdf)',
        isRichText: false,
        isPinned: false,
        isFavorite: false,
        folderId: null,
        subjectId: null,
        semester: null,
        userId: 'user-1',
        createdAt: new Date('2026-01-01T00:00:00Z'),
        tags: [],
      },
    ]);

    const service = new BackupService();
    const backup = await service.exportData('user-1');

    expect(backup.version).toBe('1.1.0');
    expect(backup.data.files).toEqual([
      {
        filename: 'lecture.pdf',
        contentBase64: pdfBytes.toString('base64'),
        size: pdfBytes.length,
      },
      {
        filename: 'diagram.png',
        contentBase64: imgBytes.toString('base64'),
        size: imgBytes.length,
      },
    ]);
    expect(backup.data.missingFiles).toEqual(['missing.pdf']);
  });

  it('restores embedded files into UPLOADS_DIR and sanitizes filenames', async () => {
    const pdfBytes = Buffer.from('%PDF-1.4 restored');
    const service = new BackupService();

    const result = await service.importData('user-1', {
      version: '1.1.0',
      data: {
        notes: [
          {
            id: 'note-1',
            title: 'Restored Note',
            content: 'Body',
            isRichText: false,
            isPinned: false,
            isFavorite: false,
            folderId: null,
            subjectId: null,
            createdAt: '2026-01-01T00:00:00Z',
            tags: [],
          },
        ],
        files: [
          {
            filename: '../../evil/syllabus.pdf',
            contentBase64: pdfBytes.toString('base64'),
            size: pdfBytes.length,
          },
        ],
      },
    });

    expect(result.restoredCounts.notes).toBe(1);
    expect(result.restoredCounts.files).toBe(1);
    const restoredPath = path.join(tempDir, 'syllabus.pdf');
    expect(fs.existsSync(restoredPath)).toBe(true);
    expect(fs.readFileSync(restoredPath)).toEqual(pdfBytes);
  });

  it('exports a ZIP archive containing backup.json, files/, and notes/, and imports it back', async () => {
    const pdfBytes = Buffer.from('%PDF-1.4 zip pdf');
    fs.writeFileSync(path.join(tempDir, 'slides.pdf'), pdfBytes);

    (prisma.attachment.findMany as jest.Mock).mockResolvedValue([
      {
        id: 'att-zip',
        fileName: 'slides.pdf',
        fileType: 'application/pdf',
        filePath: '/uploads/slides.pdf',
        fileSize: pdfBytes.length,
        noteId: 'note-zip',
        projectId: null,
        assignmentId: null,
        userId: 'user-1',
        createdAt: new Date('2026-01-01T00:00:00Z'),
      },
    ]);

    (prisma.note.findMany as jest.Mock).mockResolvedValue([
      {
        id: 'note-zip',
        title: 'Algorithms',
        content: 'Dynamic programming notes',
        isRichText: false,
        isPinned: false,
        isFavorite: false,
        folderId: null,
        subjectId: null,
        semester: null,
        userId: 'user-1',
        createdAt: new Date('2026-01-01T00:00:00Z'),
        tags: [],
      },
    ]);

    const service = new BackupService();
    const zipBuffer = await service.exportZipBuffer('user-1');

    // Remove the file before import to prove importZipBuffer restores it from the archive
    fs.unlinkSync(path.join(tempDir, 'slides.pdf'));
    expect(fs.existsSync(path.join(tempDir, 'slides.pdf'))).toBe(false);

    const result = await service.importZipBuffer('user-1', zipBuffer);
    expect(result.restoredCounts.notes).toBe(1);
    expect(result.restoredCounts.attachments).toBe(1);
    expect(result.restoredCounts.files).toBe(1);
    expect(fs.readFileSync(path.join(tempDir, 'slides.pdf'))).toEqual(pdfBytes);
  });
});
