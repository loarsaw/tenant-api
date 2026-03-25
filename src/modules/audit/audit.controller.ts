import { Request, Response } from 'express';
import { getAuditLogs, verifyChain } from './audit.service';
import { env } from '../../config/env';

export async function listAuditLogs(req: Request, res: Response): Promise<void> {
  const {
    cursor,
    limit: limitParam,
    userId,
    action,
    resourceType,
    from,
    to,
  } = req.query as Record<string, string | undefined>;

  const limit = Math.min(
    parseInt(limitParam ?? String(env.AUDIT_PAGE_SIZE), 10) || env.AUDIT_PAGE_SIZE,
    100  
    
  );

  const page = await getAuditLogs({
    tenantId:     req.tenant.id,
    userId,
    action,
    resourceType,
    from,
    to,
    cursor,
    limit,
  });

  res.status(200).json({
    data:       page.data,
    pagination: {
      nextCursor: page.nextCursor,
      hasMore:    page.hasMore,
      limit,
    },
  });
}

export async function verifyAuditChain(req: Request, res: Response): Promise<void> {
  const result = await verifyChain(req.tenant.id);

  res.status(200).json({
    data: {
      intact:              result.intact,
      entriesChecked:      result.entriesChecked,
      firstBrokenEntryId:  result.firstBrokenEntryId,
      message:             result.message,
    },
  });
}
