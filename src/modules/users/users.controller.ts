import { Request, Response } from 'express';
import * as usersService from './users.service';

export async function listUsers(req: Request, res: Response): Promise<void> {
  const users = await usersService.listUsers(req.tenant.id);
  res.status(200).json({ data: users });
}

export async function getUser(req: Request, res: Response): Promise<void> {
  const { userId } = req.params as { userId: string };
  const user = await usersService.getUser(userId, req.tenant.id);
  res.status(200).json({ data: user });
}

export async function inviteUser(req: Request, res: Response): Promise<void> {
  const { email, name, role } = req.body as { email?: string; name?: string; role?: string };
  if (!email || !name) {
    res.status(400).json({ error: { code: 'BAD_REQUEST', message: 'email and name are required' } });
    return;
  }
  const user = await usersService.inviteUser({
    tenantId:    req.tenant.id,
    email,
    name,
    role:        role === 'owner' ? 'owner' : 'member',
    invitedBy:   req.currentUser.id,
    inviterName: req.currentUser.name,
    tenantName:  req.tenant.name,
  } , req);
  res.status(201).json({ data: user });
}

export async function changeRole(req: Request, res: Response): Promise<void> {
  const { userId } = req.params as { userId: string };
  const { role } = req.body as { role?: string };
  if (!role || !['owner', 'member'].includes(role)) {
    res.status(400).json({ error: { code: 'BAD_REQUEST', message: 'role must be "owner" or "member"' } });
    return;
  }
  const result = await usersService.changeUserRole(userId, req.tenant.id, role as 'owner' | 'member', req.currentUser.id , req);
  res.status(200).json({ data: result.updated });
}

export async function deactivateUser(req: Request, res: Response): Promise<void> {
  const { userId } = req.params as { userId: string };
  console.log(req, "as")
  const result = await usersService.deactivateTenantUser(userId, req.tenant.id, req.currentUser.id , req);
  res.status(200).json({ data: result.updated });
}
