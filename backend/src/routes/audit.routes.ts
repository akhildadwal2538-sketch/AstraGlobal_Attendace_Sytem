import { Router, Response } from 'express';
import prisma from '../prisma/client';
import { authenticate, authorize, AuthRequest } from '../middleware/auth.middleware';
import { getViewableUserIds } from '../services/hierarchy.service';

const router = Router();

// GET /api/audit?targetUserId=...
router.get('/', authenticate, authorize('DIRECTOR', 'MANAGER', 'SUPERVISOR'), async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { targetUserId, limit } = req.query;

    // Get viewable user IDs based on hierarchy
    const viewableIds = await getViewableUserIds(req.user!.userId, req.user!.role);

    const where: any = {
      OR: [
        { userId: req.user!.userId }, // Own logs
        { targetUserId: { in: viewableIds } }, // Logs for subordinates
      ]
    };

    // If specific target user is requested, verify authorization
    if (targetUserId) {
      if (!viewableIds.includes(targetUserId as string)) {
        res.status(403).json({ error: 'Not authorized to view these audit logs' });
        return;
      }
      where.targetUserId = targetUserId;
    }

    const logs = await prisma.auditLog.findMany({
      where,
      include: { user: { select: { name: true, role: true, employeeId: true } } },
      orderBy: { createdAt: 'desc' },
      take: parseInt(limit as string) || 50,
    });

    res.json(logs);
  } catch (err) {
    console.error('Audit fetch error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;
