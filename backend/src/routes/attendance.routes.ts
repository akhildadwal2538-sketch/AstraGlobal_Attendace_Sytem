import { Router, Response } from 'express';
import * as XLSX from 'xlsx';
import prisma from '../prisma/client';
import { authenticate, authorize, AuthRequest } from '../middleware/auth.middleware';
import { getViewableUserIds, isSubordinate } from '../services/hierarchy.service';

/**
 * ATTENDANCE ROUTES
 * 
 * Data Consistency Guarantee:
 * When attendance is edited (via edit request or direct edit), the change is immediately
 * visible to:
 * - The employee in their dashboard
 * - All supervisors/managers in their team views
 * - Everyone in audit logs
 * 
 * This works because:
 * 1. All attendance data lives in a single 'attendance' table
 * 2. Dashboard queries use getViewableUserIds() to determine what each role can see
 * 3. When attendance is updated, all hierarchy levels see the change on next query
 * 4. No data caching — queries are real-time
 */
const router = Router();

// GET /api/attendance?userId=...&month=...&year=...
router.get('/', authenticate, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { userId, month, year, date } = req.query;
    const viewable = await getViewableUserIds(req.user!.userId, req.user!.role);

    const targetUserId = (userId as string) || req.user!.userId;

    if (!viewable.includes(targetUserId)) {
      res.status(403).json({ error: 'Not authorized to view this user\'s attendance' });
      return;
    }

    const where: any = { userId: targetUserId };

    if (date) {
      const d = new Date(date as string);
      d.setHours(0, 0, 0, 0);
      where.date = d;
    } else if (month && year) {
      const m = parseInt(month as string);
      const y = parseInt(year as string);
      const start = new Date(y, m - 1, 1);
      const end = new Date(y, m, 0, 23, 59, 59);
      where.date = { gte: start, lte: end };
    }

    const records = await prisma.attendance.findMany({
      where,
      include: { anomalies: true, user: { select: { name: true, employeeId: true } } },
      orderBy: { date: 'desc' },
    });

    res.json(records);
  } catch (err) {
    console.error('Attendance fetch error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// GET /api/attendance/team — for supervisors+
router.get('/team', authenticate, authorize('DIRECTOR', 'MANAGER', 'SUPERVISOR'), async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { date, month, year } = req.query;
    const viewable = await getViewableUserIds(req.user!.userId, req.user!.role);

    const where: any = { userId: { in: viewable } };

    if (date) {
      const d = new Date(date as string);
      d.setHours(0, 0, 0, 0);
      where.date = d;
    } else if (month && year) {
      const m = parseInt(month as string);
      const y = parseInt(year as string);
      where.date = { gte: new Date(y, m - 1, 1), lte: new Date(y, m, 0, 23, 59, 59) };
    } else {
      // Default: today
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      where.date = today;
    }

    const records = await prisma.attendance.findMany({
      where,
      include: {
        anomalies: true,
        user: { select: { id: true, name: true, employeeId: true, role: true } },
      },
      orderBy: [{ user: { name: 'asc' } }, { date: 'desc' }],
    });

    res.json(records);
  } catch (err) {
    console.error('Team attendance error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// PUT /api/attendance/edit — manual edit by supervisor+
router.put('/edit', authenticate, authorize('DIRECTOR', 'MANAGER', 'SUPERVISOR'), async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { attendanceId, firstIn, lastOut, status, reason } = req.body;

    if (!attendanceId || !reason) {
      res.status(400).json({ error: 'attendanceId and reason required' });
      return;
    }

    const attendance = await prisma.attendance.findUnique({
      where: { id: attendanceId },
      include: { user: true },
    });

    if (!attendance) {
      res.status(404).json({ error: 'Attendance record not found' });
      return;
    }

    // Check hierarchy — can only edit subordinates
    const canEdit = await isSubordinate(req.user!.userId, attendance.userId);
    if (!canEdit) {
      res.status(403).json({ error: 'Cannot edit attendance for this user' });
      return;
    }

    const oldValue = {
      firstIn: attendance.firstIn,
      lastOut: attendance.lastOut,
      status: attendance.status,
      totalMinutes: attendance.totalMinutes,
    };

    // Compute new total from provided times or use existing
    const newFirstIn = firstIn ? new Date(firstIn) : attendance.firstIn;
    const newLastOut = lastOut ? new Date(lastOut) : attendance.lastOut;

    // Check if shift spans midnight
    const spansMiddnight = newFirstIn && newLastOut && newLastOut.getDate() !== newFirstIn.getDate();

    let totalMinutes = attendance.totalMinutes;
    if (newFirstIn && newLastOut) {
      let workTime = (newLastOut.getTime() - newFirstIn.getTime()) / 60000; // in minutes
      // If work time is negative, shift spans midnight - add 24 hours
      if (workTime < 0) workTime += 1440;
      totalMinutes = Math.floor(workTime);
    }

    // Determine status based on total minutes if not explicitly provided
    let newStatus = status || attendance.status;
    if (!status && newFirstIn && newLastOut && totalMinutes !== null) {
      if (totalMinutes > 300) newStatus = 'PRESENT';
      else if (totalMinutes >= 180) newStatus = 'HALF_DAY';
      else newStatus = 'INCOMPLETE';
    } else if (!status && !newFirstIn && !newLastOut) {
      newStatus = 'ABSENT';
    }

    // Update attendance record (visible to all hierarchy levels through dashboard queries)
    const updated = await prisma.attendance.update({
      where: { id: attendanceId },
      data: {
        firstIn: newFirstIn,
        lastOut: newLastOut,
        totalMinutes,
        status: newStatus as any,
        isManualEdit: true,
      },
    });

    // Create audit log visible to all hierarchy levels
    // Managers and supervisors can review why changes were made
    await prisma.auditLog.create({
      data: {
        userId: req.user!.userId,
        action: 'ATTENDANCE_EDIT',
        targetUserId: attendance.userId,
        targetDate: attendance.date,
        oldValue,
        newValue: {
          firstIn: updated.firstIn,
          lastOut: updated.lastOut,
          status: updated.status,
          totalMinutes: updated.totalMinutes,
        },
        reason: `Direct edit by ${req.user!.userId}: ${reason}`,
      },
    });

    res.json(updated);
  } catch (err) {
    console.error('Attendance edit error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// GET /api/attendance/stats?userId=...&month=...&year=...
router.get('/stats', authenticate, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const targetUserId = (req.query.userId as string) || req.user!.userId;
    const viewable = await getViewableUserIds(req.user!.userId, req.user!.role);

    if (!viewable.includes(targetUserId)) {
      res.status(403).json({ error: 'Not authorized' });
      return;
    }

    const now = new Date();
    const month = parseInt(req.query.month as string) || now.getMonth() + 1;
    const year = parseInt(req.query.year as string) || now.getFullYear();

    const start = new Date(year, month - 1, 1);
    const end = new Date(year, month, 0, 23, 59, 59);

    const records = await prisma.attendance.findMany({
      where: { userId: targetUserId, date: { gte: start, lte: end } },
    });

    const stats = {
      totalDays: records.length,
      present: records.filter(r => r.status === 'PRESENT').length,
      absent: records.filter(r => r.status === 'ABSENT').length,
      halfDay: records.filter(r => r.status === 'HALF_DAY').length,
      incomplete: records.filter(r => r.status === 'INCOMPLETE').length,
      avgHours: records.filter(r => r.totalMinutes).length > 0
        ? (records.filter(r => r.totalMinutes).reduce((sum, r) => sum + (r.totalMinutes || 0), 0) / records.filter(r => r.totalMinutes).length / 60).toFixed(1)
        : '0',
    };

    res.json(stats);
  } catch (err) {
    res.status(500).json({ error: 'Internal server error' });
  }
});

// PUT /api/attendance/mark-absence — mark absence as announced/unanounced
router.put('/mark-absence', authenticate, authorize('DIRECTOR', 'MANAGER', 'SUPERVISOR'), async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { attendanceId, absenceType } = req.body;

    if (!attendanceId || !absenceType) {
      res.status(400).json({ error: 'attendanceId and absenceType (ANNOUNCED/UNANOUNCED) required' });
      return;
    }

    if (!['ANNOUNCED', 'UNANOUNCED'].includes(absenceType)) {
      res.status(400).json({ error: 'absenceType must be ANNOUNCED or UNANOUNCED' });
      return;
    }

    const attendance = await prisma.attendance.findUnique({
      where: { id: attendanceId },
      include: { user: true },
    });

    if (!attendance) {
      res.status(404).json({ error: 'Attendance record not found' });
      return;
    }

    // Check hierarchy — can only edit subordinates
    const canEdit = await isSubordinate(req.user!.userId, attendance.userId);
    if (!canEdit) {
      res.status(403).json({ error: 'Cannot edit attendance for this user' });
      return;
    }

    // Only allow marking absences
    if (attendance.status !== 'ABSENT') {
      res.status(400).json({ error: 'Can only mark ABSENT records as announced/unanounced' });
      return;
    }

    const oldValue = { absenceType: attendance.absenceType };

    // Update absence type
    const updated = await prisma.attendance.update({
      where: { id: attendanceId },
      data: { absenceType: absenceType as any },
    });

    // Create audit log
    await prisma.auditLog.create({
      data: {
        userId: req.user!.userId,
        action: 'ABSENCE_MARKED',
        targetUserId: attendance.userId,
        targetDate: attendance.date,
        oldValue,
        newValue: { absenceType: updated.absenceType },
        reason: `Absence marked as ${absenceType} by supervisor`,
      },
    });

    res.json(updated);
  } catch (err) {
    console.error('Mark absence error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// GET /api/attendance/export?month=...&year=... — export attendance as Excel
router.get('/export', authenticate, authorize('DIRECTOR', 'MANAGER', 'SUPERVISOR'), async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { month, year } = req.query;
    const viewable = await getViewableUserIds(req.user!.userId, req.user!.role);

    const now = new Date();
    const m = parseInt(month as string) || now.getMonth() + 1;
    const y = parseInt(year as string) || now.getFullYear();

    const start = new Date(y, m - 1, 1);
    const end = new Date(y, m, 0, 23, 59, 59);

    const records = await prisma.attendance.findMany({
      where: {
        userId: { in: viewable },
        date: { gte: start, lte: end }
      },
      include: { user: true },
      orderBy: [{ user: { name: 'asc' } }, { date: 'asc' }]
    });

    // Format data for Excel export
    const exportData = records.map(record => {
      const dayName = new Date(record.date).toLocaleDateString('en-US', { weekday: 'long' });
      const dateStr = new Date(record.date).toISOString().split('T')[0];

      const inTime = record.firstIn ? new Date(record.firstIn).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: false }) : '-';
      const outTime = record.lastOut ? new Date(record.lastOut).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: false }) : '-';

      const hours = record.totalMinutes ? Math.floor(record.totalMinutes / 60) : 0;
      const mins = record.totalMinutes ? record.totalMinutes % 60 : 0;
      const totalHours = `${hours}:${mins.toString().padStart(2, '0')}`;

      // Status mapping: P for PRESENT, P/2 for HALF_DAY, A for ABSENT, - for INCOMPLETE
      let statusDisplay = '-';
      if (record.status === 'PRESENT') statusDisplay = 'P';
      else if (record.status === 'HALF_DAY') statusDisplay = 'P/2';
      else if (record.status === 'ABSENT') {
        statusDisplay = record.absenceType === 'ANNOUNCED' ? 'A' : 'UA'; // A = announced, UA = unanounced
      }

      return {
        'EMP ID': record.user.employeeId,
        'NAME': record.user.name,
        'DATE': dateStr,
        'DAY': dayName,
        'IN TIME': inTime,
        'OUT TIME': outTime,
        'TOTAL HOURS': totalHours,
        'STATUS': statusDisplay,
        'ABSENCE TYPE': record.absenceType || '-'
      };
    });

    // Create Excel workbook
    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.json_to_sheet(exportData);

    // Set column widths
    ws['!cols'] = [
      { wch: 12 }, // EMP ID
      { wch: 20 }, // NAME
      { wch: 12 }, // DATE
      { wch: 12 }, // DAY
      { wch: 10 }, // IN TIME
      { wch: 10 }, // OUT TIME
      { wch: 12 }, // TOTAL HOURS
      { wch: 10 }, // STATUS
      { wch: 14 }  // ABSENCE TYPE
    ];

    XLSX.utils.book_append_sheet(wb, ws, `Attendance ${m}/${y}`);

    // Send file
    const fileName = `Attendance_${y}-${String(m).padStart(2, '0')}.xlsx`;
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
    res.send(XLSX.write(wb, { bookType: 'xlsx', type: 'buffer' }));
  } catch (err) {
    console.error('Export error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;
