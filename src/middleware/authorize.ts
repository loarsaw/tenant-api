import { Request, Response, NextFunction } from 'express';
import { AppError } from '../utils/AppError';
import type { UserRole } from '../types';

/**
 * Returns a middleware that allows only the specified roles.
 *
 * @param roles - One or more roles that are permitted to access the route.
 *                If multiple roles are passed, any one of them grants access.
 */
export function authorize(...roles: UserRole[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.currentUser) {
      return next(AppError.unauthorized('Authentication required'));
    }

    if (!roles.includes(req.currentUser.role)) {
      return next(
        AppError.forbidden(
          `This action requires one of the following roles: ${roles.join(', ')}. ` +
          `Your role is: ${req.currentUser.role}`
        )
      );
    }

    next();
  };
}

export const ownerOnly = authorize('owner');

export const anyRole = authorize('owner', 'member');
