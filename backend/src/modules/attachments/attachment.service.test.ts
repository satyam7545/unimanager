import fs from 'fs';
import os from 'os';
import path from 'path';
import { AttachmentService } from './attachment.service';
import { prisma } from '../../utils/prisma';
import { BadRequestError, ForbiddenError, NotFoundError } from '../../utils/errors';

jest.mock('../../utils/prisma', () => ({
  prisma: {
    note: { findUnique: jest.fn() },
    assignment: { findUnique: jest.fn() },
    project: { findUnique: jest.fn() },
    attachment: {
      create: jest.fn(),
      findUnique: jest.fn(),
      delete: jest.fn(),
    },
  },
}));

describe('AttachmentService', () => {
  const service = new AttachmentService();
  let tempDir: string;

  beforeEach(() => {
    jest.clearAllMocks();
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'unimanager-attach-'));
  });

  afterEach(() => {
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  it('rejects upload with no parent link', async () => {
    await expect(
      service.upload(
        'user-1',
        { originalname: 'doc.pdf', mimetype: 'application/pdf', size: 4, buffer: Buffer.from('test') },
        {},
        tempDir
      )
    ).rejects.toThrow(BadRequestError);
  });

  it('rejects upload when parent belongs to another user', async () => {
    (prisma.note.findUnique as jest.Mock).mockResolvedValue({ id: 'n1', userId: 'other-user' });

    await expect(
      service.upload(
        'user-1',
        { originalname: 'doc.pdf', mimetype: 'application/pdf', size: 4, buffer: Buffer.from('test') },
        { noteId: 'n1' },
        tempDir
      )
    ).rejects.toThrow(ForbiddenError);
  });

  it('writes file to disk and creates attachment record on valid upload', async () => {
    (prisma.note.findUnique as jest.Mock).mockResolvedValue({ id: 'n1', userId: 'user-1' });
    (prisma.attachment.create as jest.Mock).mockImplementation(async ({ data }) => ({ id: 'att-1', ...data }));

    const result = await service.upload(
      'user-1',
      { originalname: 'notes.pdf', mimetype: 'application/pdf', size: 5, buffer: Buffer.from('hello') },
      { noteId: 'n1' },
      tempDir
    );

    expect(result.filePath).toMatch(/^\/uploads\/.+\.pdf$/);
    const savedFilename = path.basename(result.filePath);
    expect(fs.existsSync(path.join(tempDir, savedFilename))).toBe(true);
    expect(fs.readFileSync(path.join(tempDir, savedFilename), 'utf8')).toBe('hello');
  });

  it('unlinks file from disk and deletes DB record on delete', async () => {
    const filePathOnDisk = path.join(tempDir, 'sample.pdf');
    fs.writeFileSync(filePathOnDisk, 'pdf-bytes');

    (prisma.attachment.findUnique as jest.Mock).mockResolvedValue({
      id: 'att-1',
      userId: 'user-1',
      filePath: '/uploads/sample.pdf',
    });
    (prisma.attachment.delete as jest.Mock).mockResolvedValue({ id: 'att-1' });

    await service.delete('user-1', 'att-1', [tempDir]);

    expect(fs.existsSync(filePathOnDisk)).toBe(false);
    expect(prisma.attachment.delete).toHaveBeenCalledWith({ where: { id: 'att-1' } });
  });

  it('throws NotFoundError when deleting missing attachment', async () => {
    (prisma.attachment.findUnique as jest.Mock).mockResolvedValue(null);
    await expect(service.delete('user-1', 'missing', [tempDir])).rejects.toThrow(NotFoundError);
  });
});
