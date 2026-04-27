import { Router, Response } from 'express';
import prisma from '../prisma/client';
import { authenticate, authorize, AuthRequest } from '../middleware/auth.middleware';
import { getViewableUserIds } from '../services/hierarchy.service';

const router = Router();

// GET /api/users/subordinates
router.get('/subordinates', authenticate, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const viewable = await getViewableUserIds(req.user!.userId, req.user!.role);
    const users = await prisma.user.findMany({
      where: { id: { in: viewable }, deletedAt: null }, // Exclude soft-deleted
      select: { id: true, employeeId: true, name: true, email: true, role: true },
      orderBy: { name: 'asc' },
    });
    res.json(users);
  } catch (err) {
    res.status(500).json({ error: 'Internal server error' });
  }
});

// GET /api/users — admin list
router.get('/', authenticate, authorize('DIRECTOR'), async (_req: AuthRequest, res: Response): Promise<void> => {
  try {
    const users = await prisma.user.findMany({
      where: { deletedAt: null }, // Exclude soft-deleted
      select: {
        id: true, employeeId: true, name: true, email: true, role: true, supervisorId: true,
        supervisor: { select: { name: true } }
      },
      orderBy: { name: 'asc' },
    });
    res.json(users);
  } catch (err) {
    res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;
