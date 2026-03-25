import { Request, Response } from 'express';
import { fetchTenantMetrics, fetchAllTenantMetrics } from './metrics.queries';
import { AppError } from '../../utils/AppError';

export async function getAllMetrics(_req: Request, res: Response): Promise<void> {
  const metrics = await fetchAllTenantMetrics();

  res.status(200).json({
    data: {
      generatedAt:  new Date().toISOString(),
      tenantCount:  metrics.length,
      tenants:      metrics,
    },
  });
}

export async function getTenantMetrics(req: Request, res: Response): Promise<void> {
  const { tenantId } = req.params as { tenantId: string };

  if (!tenantId) {
    throw AppError.badRequest('tenantId is required');
  }

  const metrics = await fetchTenantMetrics(tenantId);

  res.status(200).json({
    data: {
      generatedAt: new Date().toISOString(),
      ...metrics,
    },
  });
}
