import { Request, Response, NextFunction } from 'express';
import { NoteService } from './note.service';
import { getAuthUserId } from '../../utils/auth';

export class NoteController {
  private service = new NoteService();

  getAll = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const userId = getAuthUserId(req);
      const { search, folderId, subjectId, isPinned, isFavorite, semester } = req.query;

      const filters = {
        ...(search && { search: String(search) }),
        ...(folderId && { folderId: String(folderId) }),
        ...(folderId === 'null' && { folderId: null }),
        ...(subjectId && { subjectId: String(subjectId) }),
        ...(subjectId === 'null' && { subjectId: null }),
        ...(isPinned !== undefined && { isPinned: isPinned === 'true' }),
        ...(isFavorite !== undefined && { isFavorite: isFavorite === 'true' }),
        ...(semester && { semester: String(semester) }),
      };

      const notes = await this.service.getAllNotes(userId, filters);

      res.status(200).json({
        status: 'success',
        results: notes.length,
        data: { notes },
      });
    } catch (error) {
      next(error);
    }
  };

  getById = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const note = await this.service.getNoteDetails(req.params.id, getAuthUserId(req));
      res.status(200).json({
        status: 'success',
        data: { note },
      });
    } catch (error) {
      next(error);
    }
  };

  create = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const note = await this.service.createNote(getAuthUserId(req), req.body);
      res.status(201).json({
        status: 'success',
        data: { note },
      });
    } catch (error) {
      next(error);
    }
  };

  update = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { title, content, isRichText, isPinned, isFavorite, folderId, subjectId, semester, tags } = req.body;

      const note = await this.service.updateNote(
        req.params.id,
        getAuthUserId(req),
        { title, content, isRichText, isPinned, isFavorite, folderId, subjectId, semester },
        tags
      );

      res.status(200).json({
        status: 'success',
        data: { note },
      });
    } catch (error) {
      next(error);
    }
  };

  delete = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      await this.service.deleteNote(req.params.id, getAuthUserId(req));
      res.status(200).json({
        status: 'success',
        message: 'Note deleted successfully.',
      });
    } catch (error) {
      next(error);
    }
  };
}
