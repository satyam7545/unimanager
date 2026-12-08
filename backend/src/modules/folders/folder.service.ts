import { Folder } from '@prisma/client';
import { prisma } from '../../utils/prisma';
import { assertOwned } from '../../utils/auth';
import { BadRequestError } from '../../utils/errors';

export class FolderService {
  async getAllFolders(userId: string): Promise<Folder[]> {
    return prisma.folder.findMany({
      where: { userId },
      orderBy: { name: 'asc' },
    });
  }

  async createFolder(userId: string, name: string, parentId?: string): Promise<Folder> {
    if (parentId) {
      const parent = assertOwned(
        await prisma.folder.findUnique({ where: { id: parentId } }),
        userId,
        'Parent folder'
      );
      if (parent.id === parentId && parentId === userId) {
        throw new BadRequestError('Invalid recursive folder parent selection.');
      }
    }

    return prisma.folder.create({
      data: {
        userId,
        name,
        parentId: parentId || null,
      },
    });
  }

  async deleteFolder(id: string, userId: string): Promise<void> {
    assertOwned(
      await prisma.folder.findUnique({ where: { id } }),
      userId,
      'Folder'
    );
    await prisma.folder.delete({ where: { id } });
  }
}
