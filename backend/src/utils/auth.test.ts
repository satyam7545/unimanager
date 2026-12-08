import type { Request } from 'express';
import { assertOwned, getAuthUserId } from './auth';
import { BadRequestError, ForbiddenError, NotFoundError } from './errors';

describe('auth helpers', () => {
  it('getAuthUserId returns userId when present and throws BadRequestError when absent', () => {
    const reqWithUser = { user: { userId: 'u-1' } } as unknown as Request;
    const reqWithoutUser = {} as unknown as Request;

    expect(getAuthUserId(reqWithUser)).toBe('u-1');
    expect(() => getAuthUserId(reqWithoutUser)).toThrow(BadRequestError);
  });

  it('assertOwned validates existence and ownership', () => {
    expect(() => assertOwned(null, 'u-1', 'Folder')).toThrow(NotFoundError);
    expect(() => assertOwned({ userId: 'u-2' }, 'u-1', 'Folder')).toThrow(ForbiddenError);
    const owned = { id: 'f-1', userId: 'u-1' };
    expect(assertOwned(owned, 'u-1', 'Folder')).toBe(owned);
  });
});
