import { Request } from 'express';
import { writeAudit, WriteAuditParams } from './audit.service';

type AuditEventParams = Omit<
  WriteAuditParams,
  'tenantId' | 'actorUserId' | 'actorKeyId' | 'actorIp'
>;

export function audit(req: Request, params: AuditEventParams) {
  return writeAudit({
    tenantId:      req.tenant.id,
    actorUserId:   req.currentUser.id,
    actorKeyId:    req.apiKey.id,
    actorIp:       getClientIp(req),
    ...params,
  });
}

export function auditSystem(
  tenantId: string,
  params: AuditEventParams & { actorIp?: string }
) {
  return writeAudit({
    tenantId,
    actorUserId: null,
    actorKeyId:  null,
    actorIp:     params.actorIp ?? '127.0.0.1',
    ...params,
  });
}

function getClientIp(req: Request): string {
 
  return (
    req.ip ??
    (req.headers['x-forwarded-for'] as string | undefined)?.split(',')[0]?.trim() ??
    req.socket.remoteAddress ??
    '0.0.0.0'
  );
}
