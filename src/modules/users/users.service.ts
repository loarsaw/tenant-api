import { AppError } from '../../utils/AppError';
import {
  findUserById,
  findUserByEmail,
  listUsersByTenant,
  insertUser,
  updateUserRole,
  deactivateUser,
} from './users.queries';
import {Request} from "express"
import { enqueueUserInvited } from '../../queue/emailQueue';
import type { User, UserRole } from '../../types';
import { audit } from '../audit/audit.writer';


export async function listUsers(tenantId: string): Promise<User[]> {
  return listUsersByTenant(tenantId);
}

export async function getUser(userId: string, tenantId: string): Promise<User> {
  const user = await findUserById(userId, tenantId);
  if (!user) throw AppError.notFound('User');
  return user;
}

export interface InviteUserParams {
  tenantId:    string;
  email:       string;
  name:        string;
  role:        UserRole;
  invitedBy:   string;
  inviterName: string;
  tenantName:  string;
}

export async function inviteUser(params: InviteUserParams , req: Request): Promise<User> {
  const existing = await findUserByEmail(params.email, params.tenantId);
  if (existing) {
    throw AppError.conflict(
      `A user with email ${params.email} already exists in this organisation`
    );
  }

  const user = await insertUser({
    tenantId:  params.tenantId,
    email:     params.email,
    name:      params.name,
    role:      params.role,
    invitedBy: params.invitedBy,
  });

  // Fire-and-forget — enqueue invite email
  enqueueUserInvited({
    tenantId:     params.tenantId,
    inviteeEmail: params.email,
    inviteeName:  params.name,
    tenantName:   params.tenantName,
    inviterName:  params.inviterName,
    role:         params.role,
  }).catch((err: Error) =>
    console.error('[users.service] Failed to enqueue invite email:', err.message)
  );

  audit(req, {
  action:        'USER_INVITED',
  resourceType:  'user',
  resourceId:    user.id,
  previousValue: null,
  newValue:      { email: user.email, role: user.role },
}).catch((err: Error) =>
  console.error('[audit] USER_INVITED write failed:', err.message)
);

  return user;
}

export async function changeUserRole(
  userId: string,
  tenantId: string,
  newRole: UserRole,
  actorId: string,
  req: Request
): Promise<{ previous: User; updated: User }> {
  
  if (userId === actorId) throw AppError.badRequest('You cannot change your own role');
  const existing = await findUserById(userId, tenantId);
  
  if (!existing) throw AppError.notFound('User');
  const updated = await updateUserRole(userId, tenantId, newRole);
  audit(req, {
  action:        'USER_ROLE_CHANGED',
  resourceType:  'user',
  resourceId:    userId,
  previousValue: { role: existing.role },
  newValue:      { role: newRole },
}).catch((err: Error) =>
  console.error('[audit] USER_ROLE_CHANGED write failed:', err.message)
);
  if (!updated) throw AppError.notFound('User');
  return { previous: existing, updated };
}

export async function deactivateTenantUser(
  userId: string,
  tenantId: string,
  actorId: string,
  req: Request
): Promise<{ previous: User; updated: User }> {
  
  if (userId === actorId) throw AppError.badRequest('You cannot deactivate your own account');
  const existing = await findUserById(userId, tenantId);
  if (!existing) throw AppError.notFound('User');
  if (!existing.is_active) throw AppError.conflict('User is already deactivated');
  const updated = await deactivateUser(userId, tenantId);
  audit(req, {
  action:        'USER_DEACTIVATED',
  resourceType:  'user',
  resourceId:    userId,
  previousValue: { is_active: true },
  newValue:      { is_active: false },
}).catch((err: Error) =>
  console.error('[audit] USER_DEACTIVATED write failed:', err.message)
);
  if (!updated) throw AppError.notFound('User');
  return { previous: existing, updated };
}
