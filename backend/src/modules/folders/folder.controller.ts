import { Request, Response, NextFunction } from 'express';
import { FolderService } from './folder.service';
import { getAuthUserId } from '../../utils/auth';
import { BadRequestError } from '../../utils/errors';

export class FolderController {
  private service = new FolderService();

  getAll = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const folders = await this.service.getAllFolders(getAuthUserId(req));
      res.status(200).json({
        status: 'success',
        results: folders.length,
        data: { folders },
      });
    } catch (error) {
      next(error);
    }
  };

  create = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const userId = getAuthUserId(req);
      const { name, parentId } = req.body;
      if (!name) {
        throw new BadRequestError('Folder name is required.');
      }
      const folder = await this.service.createFolder(userId, name, parentId);
      res.status(201).json({
        status: 'success',
        data: { folder },
      });
    } catch (error) {
      next(error);
    }
  };

  delete = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      await this.service.deleteFolder(req.params.id, getAuthUserId(req));
      res.status(200).json({
        status: 'success',
        message: 'Folder deleted successfully.',
      });
    } catch (error) {
      next(error);
    }
  };
}
