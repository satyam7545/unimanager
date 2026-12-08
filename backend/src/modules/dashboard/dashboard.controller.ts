import { Request, Response, NextFunction } from 'express';
import { BadRequestError } from '../../utils/errors';
import { dashboardService } from './dashboard.service';

export class DashboardController {
  getSummary = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.user) {
        throw new BadRequestError('User session context missing.');
      }
      const semester = req.query.semester ? String(req.query.semester) : undefined;
      const data = await dashboardService.getSummary(req.user.userId, semester);

      res.status(200).json({
        status: 'success',
        data
      });
    } catch (error) {
      next(error);
    }
  };
}
