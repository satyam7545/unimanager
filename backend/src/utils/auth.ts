import { Request } from 'express';
import { BadRequestError, ForbiddenError, NotFoundError } from './errors';

/**
 * Extracts the authenticated userId from an Express request, throwing if missing.
 */
export function getAuthUserId(req: Request): string {
  if (!req.user?.userId) {
    throw new BadRequestError('User session context missing.');
  }
  return req.user.userId;
}

/**
 * Asserts that a database record exists and is owned by `userId`.
 */
export function assertOwned<T extends { userId: string }>(
  record: T | null | undefined,
  userId: string,
  entityName: string
): T {
  if (!record) {
    throw new NotFoundError(`${entityName} not found.`);
  }
  if (record.userId !== userId) {
    throw new ForbiddenError(`Access to this ${entityName.toLowerCase()} is denied.`);
  }
  return record;
}
