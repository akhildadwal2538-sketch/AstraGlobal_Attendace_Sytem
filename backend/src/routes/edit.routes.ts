import { Router, Response } from 'express';
import prisma from '../prisma/client';
import { authenticate, authorize, AuthRequest } from '../middleware/auth.middleware';
import { isSubordinate, getSubordinateIds } from '../services/hierarchy.service';

/**
 * EDIT REQUEST ROUTES
 * 
 * Edit Request Workflow:
 * 1. Employee submits request (edit_requests table, PENDING)
 * 2. Manager/Supervisor approves/rejects
 * 3. On APPROVAL:
 *    - attendance record is UPSERTED (created if missing, updated if exists)
 *    - Audit log created for transparency
 *    - Change immediately visible to ALL hierarchy levels
 * 
 * Visibility After Approval:
 * - Employee: Sees updated attendance in Dashboard (queries own records)
 * - Supervisors: See update in Team Dashboard (queries team records via getViewableUserIds)
 * - Managers: See update + can view in Audit Page
 * - Directors: Full visibility
 * 
 * Key: Changes are stored in single 'attendance' table, so all role-based
 * queries automatically reflect the update without lag.
 */
const router = Router();

// POST /api/edit-request — Agent submits edit request
router.post('/', authenticate, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { date, reason, newFirstIn, newLastOut } = req.body as { date: string; reason: string; newFirstIn?: string; newLastOut?: string };
    if (!date || !reason) {
      res.status(400).json({ error: 'Date and reason are required' });
      return;
    }

    // Directors (admins) cannot submit edit requests
    if (req.user!.role === 'DIRECTOR') {
      res.status(403).json({ error: 'Admin users cannot submit edit requests' });
      return;
    }

    const request = await prisma.editRequest.create({
      data: {
        requestorId: req.user!.userId,
        date: new Date(date),
        reason,
        newFirstIn: newFirstIn ? new Date(newFirstIn) : null,
        newLastOut: newLastOut ? new Date(newLastOut) : null,
      },
    });

    res.status(201).json(request);
  } catch (err) {
    console.error('Edit request error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// GET /api/edit-request — Get edit requests (own for agents, subordinates for managers+)
router.get('/', authenticate, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const statusQuery = typeof req.query.status === 'string' ? req.query.status : undefined;
    const where: any = {};

    if (req.user!.role === 'AGENT') {
      where.requestorId = req.user!.userId;
    } else {
      const subIds = await getSubordinateIds(req.user!.userId);
      where.requestorId = { in: subIds };
    }

    if (statusQuery) where.status = statusQuery;

    const requests = await prisma.editRequest.findMany({
      where,
      include: {
        requestor: { select: { name: true, employeeId: true, role: true } },
        approver: { select: { name: true } },
      },
      orderBy: { createdAt: 'desc' },
    });

    res.json(requests);
  } catch (err) {
    res.status(500).json({ error: 'Internal server error' });
  }
});

// PUT /api/edit-request/:id — Approve/reject
router.put('/:id', authenticate, authorize('DIRECTOR', 'MANAGER', 'SUPERVISOR'), async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { id } = req.params as { id: string };
    const statusParam = req.body.status as string;
    const { reviewNote } = req.body as { reviewNote?: string };

    if (!['APPROVED', 'REJECTED'].includes(statusParam)) {
      res.status(400).json({ error: 'Status must be APPROVED or REJECTED' });
      return;
    }

    const request = await prisma.editRequest.findUnique({ where: { id } });
    if (!request) {
      res.status(404).json({ error: 'Edit request not found' });
      return;
    }

    // Fetch requestor and approver with hierarchy info
    const requestor = await prisma.user.findUnique({
      where: { id: request.requestorId },
      select: { id: true, supervisorId: true }
    });

    const approver = await prisma.user.findUnique({
      where: { id: req.user!.userId },
      select: { id: true, role: true }
    });

    if (!requestor || !approver) {
      res.status(404).json({ error: 'User not found' });
      return;
    }

    // Directors can approve anyone
    // Non-directors can only approve direct reports (not same level supervisors)
    if (approver.role !== 'DIRECTOR') {
      if (requestor.supervisorId !== approver.id) {
        res.status(403).json({ error: 'Can only approve direct reports' });
        return;
      }
    }

    const updated = await prisma.editRequest.update({
      where: { id },
      data: { status: statusParam as any, approverId: req.user!.userId, reviewNote },
    });

    // If approved, update attendance (visible to all hierarchy levels)
    if (statusParam === 'APPROVED') {
      const dateStart = new Date(request.date);
      dateStart.setHours(0, 0, 0, 0);

      // Get the employee's latest record to preserve other fields
      let attendance = await prisma.attendance.findUnique({
        where: { userId_date: { userId: request.requestorId, date: dateStart } },
      });

      const newFirstIn = request.newFirstIn || (attendance?.firstIn || null);
      const newLastOut = request.newLastOut || (attendance?.lastOut || null);

      // Check if shift spans midnight
      const spansMiddnight = newFirstIn && newLastOut && newLastOut.getDate() !== newFirstIn.getDate();

      // Calculate total minutes, accounting for night shifts
      let totalMinutes: number | null = null;
      if (newFirstIn && newLastOut) {
        let workTime = (newLastOut.getTime() - newFirstIn.getTime()) / 60000; // in minutes
        // If work time is negative, shift spans midnight - add 24 hours
        if (workTime < 0) workTime += 1440;
        totalMinutes = Math.floor(workTime);
      }

      // Determine attendance status based on total minutes
      let newStatus = 'INCOMPLETE';
      if (newFirstIn && newLastOut && totalMinutes !== null) {
        if (totalMinutes >= 360) newStatus = 'PRESENT'; // 6+ hours = present
        else if (totalMinutes >= 180) newStatus = 'HALF_DAY'; // 3-6 hours = half day
        else newStatus = 'INCOMPLETE'; // Less than 3 hours = incomplete
      } else if (!newFirstIn && !newLastOut) {
        newStatus = 'ABSENT';
      }

      // Store old values for audit
      const oldValue = attendance ? {
        firstIn: attendance.firstIn,
        lastOut: attendance.lastOut,
        status: attendance.status,
        totalMinutes: attendance.totalMinutes,
        spansMiddnight: attendance.lastOut && attendance.lastOut.getDate() !== attendance.firstIn?.getDate(),
      } : {
        firstIn: null,
        lastOut: null,
        status: 'ABSENT',
        totalMinutes: null,
        spansMiddnight: false,
      };

      // Upsert attendance record (create if not exists, update if exists)
      // This ensures the record is created even if it didn't exist before
      const updatedAttendance = await prisma.attendance.upsert({
        where: { userId_date: { userId: request.requestorId, date: dateStart } },
        create: {
          userId: request.requestorId,
          date: dateStart,
          firstIn: newFirstIn,
          lastOut: newLastOut,
          totalMinutes,
          status: newStatus as any,
          isManualEdit: true,
        },
        update: {
          firstIn: newFirstIn,
          lastOut: newLastOut,
          totalMinutes,
          status: newStatus as any,
          isManualEdit: true,
        },
      });

      // Create audit log for transparency
      // This log is visible to all managers/supervisors in the hierarchy
      await prisma.auditLog.create({
        data: {
          userId: req.user!.userId,
          action: 'EDIT_REQUEST_APPROVED',
          targetUserId: request.requestorId,
          targetDate: dateStart,
          oldValue,
          newValue: {
            firstIn: updatedAttendance.firstIn,
            lastOut: updatedAttendance.lastOut,
            status: updatedAttendance.status,
            totalMinutes: updatedAttendance.totalMinutes,
          },
          reason: `Edit request approved by ${req.user!.userId}: ${request.reason}`,
        },
      });
    } else if (statusParam === 'REJECTED') {
      // Log rejection action
      await prisma.auditLog.create({
        data: {
          userId: req.user!.userId,
          action: 'EDIT_REQUEST_REJECTED',
          targetUserId: request.requestorId,
          targetDate: request.date,
          reason: `Edit request rejected: ${reviewNote}`,
        },
      });
    }

    res.json(updated);
  } catch (err) {
    console.error('Edit request review error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;
