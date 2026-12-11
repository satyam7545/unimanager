import { Request, Response, NextFunction } from 'express';
import { BackupService } from './backup.service';
import { BadRequestError } from '../../utils/errors';

export class BackupController {
  private service = new BackupService();

  exportBackup = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.user) {
        throw new BadRequestError('User session context missing.');
      }
      const backup = await this.service.exportData(req.user.userId);
      res.status(200).json({
        status: 'success',
        data: { backup },
      });
    } catch (error) {
      next(error);
    }
  };

  exportBackupZip = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.user) {
        throw new BadRequestError('User session context missing.');
      }
      const zipBuffer = await this.service.exportZipBuffer(req.user.userId);
      const dateStr = new Date().toISOString().split('T')[0];
      res.setHeader('Content-Type', 'application/zip');
      res.setHeader('Content-Disposition', `attachment; filename="unimanager_backup_${dateStr}.zip"`);
      res.status(200).send(zipBuffer);
    } catch (error) {
      next(error);
    }
  };

  importBackup = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.user) {
        throw new BadRequestError('User session context missing.');
      }

      if (req.file) {
        const isZip =
          req.file.originalname.toLowerCase().endsWith('.zip') ||
          req.file.mimetype === 'application/zip' ||
          req.file.mimetype === 'application/x-zip-compressed';

        const result = isZip
          ? await this.service.importZipBuffer(req.user.userId, req.file.buffer)
          : await this.service.importData(req.user.userId, JSON.parse(req.file.buffer.toString('utf8')));

        res.status(200).json({
          status: 'success',
          message: 'Database state and files restored successfully.',
          data: result,
        });
        return;
      }

      const { backup } = req.body;
      if (!backup) {
        throw new BadRequestError('No backup data payload provided.');
      }
      const result = await this.service.importData(req.user.userId, backup);
      res.status(200).json({
        status: 'success',
        message: 'Database state and files restored successfully.',
        data: result,
      });
    } catch (error) {
      next(error);
    }
  };
}
