import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { prisma } from '../../utils/prisma';
import { BadRequestError, ForbiddenError, NotFoundError } from '../../utils/errors';
import { getPrimaryUploadDir, getUploadCandidateDirs } from '../../utils/uploads';

export interface AttachmentParentInput {
  noteId?: string | null;
  assignmentId?: string | null;
  projectId?: string | null;
}

export interface UploadedFileInput {
  originalname: string;
  mimetype: string;
  size: number;
  buffer: Buffer;
}

export class AttachmentService {
  private async assertParentOwned(userId: string, parent: AttachmentParentInput): Promise<void> {
    if (parent.noteId) {
      const note = await prisma.note.findUnique({ where: { id: parent.noteId } });
      if (!note) throw new NotFoundError('Note not found.');
      if (note.userId !== userId) throw new ForbiddenError('Access to this note is denied.');
    }

    if (parent.assignmentId) {
      const assignment = await prisma.assignment.findUnique({ where: { id: parent.assignmentId } });
      if (!assignment) throw new NotFoundError('Assignment not found.');
      if (assignment.userId !== userId) throw new ForbiddenError('Access to this assignment is denied.');
    }

    if (parent.projectId) {
      const project = await prisma.project.findUnique({ where: { id: parent.projectId } });
      if (!project) throw new NotFoundError('Project not found.');
      if (project.userId !== userId) throw new ForbiddenError('Access to this project is denied.');
    }
  }

  /**
   * Verify parent ownership, persist file to disk, and create the Attachment record.
   */
  async upload(
    userId: string,
    file: UploadedFileInput,
    parent: AttachmentParentInput,
    uploadDir: string = getPrimaryUploadDir()
  ) {
    if (!parent.noteId && !parent.assignmentId && !parent.projectId) {
      throw new BadRequestError('Attachment must be linked to a note, assignment, or project.');
    }

    await this.assertParentOwned(userId, parent);

    await fs.promises.mkdir(uploadDir, { recursive: true });
    const fileExt = path.extname(file.originalname);
    const uniqueFilename = `${Date.now()}-${crypto.randomBytes(16).toString('hex')}${fileExt}`;
    const filePathOnDisk = path.join(uploadDir, uniqueFilename);

    await fs.promises.writeFile(filePathOnDisk, file.buffer);

    return prisma.attachment.create({
      data: {
        userId,
        fileName: file.originalname,
        fileType: file.mimetype,
        fileSize: file.size,
        filePath: `/uploads/${uniqueFilename}`,
        noteId: parent.noteId || null,
        assignmentId: parent.assignmentId || null,
        projectId: parent.projectId || null,
      },
    });
  }

  /**
   * Verify attachment ownership, unlink matching files on disk, and delete the DB record.
   */
  async delete(
    userId: string,
    id: string,
    candidateDirs: string[] = getUploadCandidateDirs()
  ): Promise<void> {
    const attachment = await prisma.attachment.findUnique({ where: { id } });
    if (!attachment) {
      throw new NotFoundError('Attachment not found.');
    }
    if (attachment.userId !== userId) {
      throw new ForbiddenError('Access to this attachment is denied.');
    }

    const filename = path.basename(attachment.filePath);
    for (const dir of candidateDirs) {
      const filePathOnDisk = path.join(dir, filename);
      if (fs.existsSync(filePathOnDisk)) {
        try {
          await fs.promises.unlink(filePathOnDisk);
        } catch (e) {
          console.warn(`Failed to unlink ${filePathOnDisk}:`, e);
        }
      }
    }

    await prisma.attachment.delete({ where: { id } });
  }
}

export const attachmentService = new AttachmentService();
