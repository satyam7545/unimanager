import { Request, Response, NextFunction } from 'express';
import { BadRequestError } from '../../utils/errors';
import { attachmentService } from './attachment.service';

export class AttachmentController {
  upload = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.user) {
        throw new BadRequestError('User session context missing.');
      }
      if (!req.file) {
        throw new BadRequestError('No file uploaded.');
      }

      const { noteId, assignmentId, projectId } = req.body;
      const attachment = await attachmentService.upload(req.user.userId, req.file, {
        noteId,
        assignmentId,
        projectId,
      });

      res.status(201).json({
        status: 'success',
        data: { attachment },
      });
    } catch (error) {
      next(error);
    }
  };

  delete = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.user) {
        throw new BadRequestError('User session context missing.');
      }
      await attachmentService.delete(req.user.userId, req.params.id);

      res.status(200).json({
        status: 'success',
        message: 'Attachment deleted successfully.',
      });
    } catch (error) {
      next(error);
    }
  };
}
