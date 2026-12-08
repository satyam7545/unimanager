import { Note } from '@prisma/client';
import { prisma } from '../../utils/prisma';
import { assertOwned } from '../../utils/auth';

export interface NoteFilters {
  search?: string;
  folderId?: string | null;
  subjectId?: string | null;
  isPinned?: boolean;
  isFavorite?: boolean;
  semester?: string | null;
}

export class NoteService {
  async getAllNotes(userId: string, filters: NoteFilters = {}) {
    const { search, folderId, subjectId, isPinned, isFavorite, semester } = filters;

    return prisma.note.findMany({
      where: {
        userId,
        AND: [
          search
            ? {
                OR: [
                  { title: { contains: search } },
                  { content: { contains: search } },
                ],
              }
            : {},
          folderId !== undefined ? { folderId } : {},
          subjectId !== undefined ? { subjectId } : {},
          isPinned !== undefined ? { isPinned } : {},
          isFavorite !== undefined ? { isFavorite } : {},
          semester
            ? {
                OR: [
                  { semester },
                  { subject: { semester } },
                ],
              }
            : {},
        ],
      },
      select: {
        id: true,
        title: true,
        isRichText: true,
        isPinned: true,
        isFavorite: true,
        folderId: true,
        subjectId: true,
        semester: true,
        userId: true,
        createdAt: true,
        updatedAt: true,
        tags: true,
        subject: { select: { id: true, name: true, color: true, semester: true } },
        attachments: { select: { id: true, fileName: true, fileType: true, fileSize: true } },
      },
      orderBy: [
        { isPinned: 'desc' },
        { updatedAt: 'desc' },
      ],
    });
  }

  async getNoteDetails(id: string, userId: string): Promise<Note> {
    const note = await prisma.note.findUnique({
      where: { id },
      include: {
        tags: true,
        subject: { select: { id: true, name: true, color: true, semester: true } },
        attachments: true,
      },
    });
    return assertOwned(note, userId, 'Note');
  }

  private async validateParents(userId: string, folderId?: string | null, subjectId?: string | null): Promise<void> {
    if (folderId) {
      assertOwned(await prisma.folder.findUnique({ where: { id: folderId } }), userId, 'Folder');
    }
    if (subjectId) {
      assertOwned(await prisma.subject.findUnique({ where: { id: subjectId } }), userId, 'Subject');
    }
  }

  async createNote(
    userId: string,
    data: {
      title: string;
      content: string;
      isRichText?: boolean;
      folderId?: string | null;
      subjectId?: string | null;
      semester?: string | null;
    }
  ): Promise<Note> {
    await this.validateParents(userId, data.folderId, data.subjectId);

    return prisma.note.create({
      data: {
        userId,
        title: data.title,
        content: data.content,
        isRichText: data.isRichText ?? false,
        folderId: data.folderId || null,
        subjectId: data.subjectId || null,
        semester: data.semester || null,
      },
      include: {
        tags: true,
      },
    });
  }

  async updateNote(
    id: string,
    userId: string,
    data: {
      title?: string;
      content?: string;
      isRichText?: boolean;
      isPinned?: boolean;
      isFavorite?: boolean;
      folderId?: string | null;
      subjectId?: string | null;
      semester?: string | null;
    },
    tags?: string[]
  ): Promise<Note> {
    assertOwned(await prisma.note.findUnique({ where: { id } }), userId, 'Note');
    await this.validateParents(userId, data.folderId, data.subjectId);

    const tagIds = tags ? await this.findOrCreateTags(userId, tags) : undefined;

    return prisma.note.update({
      where: { id },
      data: {
        ...data,
        ...(tagIds && {
          tags: {
            set: tagIds.map((tagId) => ({ id: tagId })),
          },
        }),
      },
      include: {
        tags: true,
        subject: { select: { id: true, name: true, color: true, semester: true } },
      },
    });
  }

  async deleteNote(id: string, userId: string): Promise<void> {
    assertOwned(await prisma.note.findUnique({ where: { id } }), userId, 'Note');
    await prisma.note.delete({ where: { id } });
  }

  private async findOrCreateTags(userId: string, tagNames: string[]): Promise<string[]> {
    const trimmedNames = tagNames.map((n) => n.trim()).filter((n) => n.length > 0);
    const uniqueNames = [...new Set(trimmedNames)];

    if (uniqueNames.length === 0) {
      return [];
    }

    const existingTags = await prisma.tag.findMany({
      where: { userId, name: { in: uniqueNames } },
    });

    const existingNames = new Set(existingTags.map((t) => t.name));
    const missingNames = uniqueNames.filter((name) => !existingNames.has(name));

    if (missingNames.length > 0) {
      await prisma.tag.createMany({
        data: missingNames.map((name) => ({
          name,
          userId,
          color: '#8B5CF6',
        })),
        skipDuplicates: true,
      });

      const newTags = await prisma.tag.findMany({
        where: { userId, name: { in: missingNames } },
      });

      existingTags.push(...newTags);
    }

    const tagMap = new Map(existingTags.map((t) => [t.name, t.id]));
    return trimmedNames
      .map((name) => tagMap.get(name))
      .filter((id): id is string => id !== undefined);
  }
}
