import { Request, Response } from 'express';
import { AdminService } from '../services/admin.service';

export const getAllLinks = async (req: Request, res: Response) => {
  const userId = req.query.userId as string | undefined;
  const isActiveParam = req.query.isActive as string | undefined;
  const isActive = isActiveParam !== undefined ? isActiveParam === 'true' : undefined;

  const links = await AdminService.getAllLinks({ userId, isActive });
  res.json(links);
};

export const deactivateLink = async (req: Request, res: Response) => {
  const id = req.params.id as string;
  const result = await AdminService.deactivateLink(id);
  res.json(result);
};
