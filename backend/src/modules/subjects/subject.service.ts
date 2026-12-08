import { Subject } from '@prisma/client';
import { prisma } from '../../utils/prisma';
import { assertOwned } from '../../utils/auth';

export class SubjectService {
  async getAllSubjects(userId: string, filters: { semester?: string } = {}): Promise<Subject[]> {
    const { semester } = filters;
    return prisma.subject.findMany({
      where: {
        userId,
        ...(semester && { semester }),
      },
      orderBy: { name: 'asc' },
    });
  }

  async getSubjectDetails(id: string, userId: string) {
    const subject = await prisma.subject.findFirst({
      where: { id, userId },
      include: {
        notes: {
          select: { id: true, title: true, content: true, isPinned: true, isFavorite: true, updatedAt: true, attachments: true },
        },
        assignments: {
          select: { id: true, title: true, description: true, deadline: true, status: true, priority: true, attachments: true },
        },
        resources: true,
      },
    });
    return assertOwned(subject, userId, 'Subject');
  }

  async createSubject(userId: string, name: string, color: string, semester?: string | null): Promise<Subject> {
    return prisma.subject.create({
      data: {
        userId,
        name,
        color,
        semester: semester || null,
      },
    });
  }

  async updateSubject(id: string, userId: string, name?: string, color?: string, semester?: string | null): Promise<Subject> {
    assertOwned(await prisma.subject.findUnique({ where: { id } }), userId, 'Subject');
    return prisma.subject.update({
      where: { id },
      data: {
        ...(name && { name }),
        ...(color && { color }),
        ...(semester !== undefined && { semester: semester || null }),
      },
    });
  }

  async deleteSubject(id: string, userId: string): Promise<void> {
    assertOwned(await prisma.subject.findUnique({ where: { id } }), userId, 'Subject');
    await prisma.subject.delete({ where: { id } });
  }
}
