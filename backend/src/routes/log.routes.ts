import { Router, Response } from 'express';
import prisma from '../prisma/client';
import { authenticate, AuthRequest } from '../middleware/auth.middleware';
import { getViewableUserIds } from '../services/hierarchy.service';

const router = Router();

// GET /api/logs/:date?userId=...
router.get('/:date', authenticate, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { date } = req.params as { date: string };
    const userId = req.query.userId as string | undefined;
    const targetUserId = userId || req.user!.userId;
    const viewable = await getViewableUserIds(req.user!.userId, req.user!.role);

    if (!viewable.includes(targetUserId)) {
      res.status(403).json({ error: 'Not authorized to view these logs' });
      return;
    }

    const d = new Date(targetUserId === req.user!.userId ? date : date);
    const start = new Date(d);
    start.setHours(0, 0, 0, 0);
    const end = new Date(d);
    end.setHours(23, 59, 59, 999);

    const logs = await prisma.rawLog.findMany({
      where: {
        userId: targetUserId,
        timestamp: { gte: start, lte: end },
      },
      orderBy: { timestamp: 'asc' },
      include: { user: { select: { name: true, employeeId: true } } },
    });

    res.json(logs);
  } catch (err) {
    console.error('Log fetch error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;
