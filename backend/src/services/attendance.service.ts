import prisma from '../prisma/client';
import { AttendanceStatus, PunchDirection } from '@prisma/client';

interface LogEntry {
  employeeId: string;
  timestamp: Date;
  direction: PunchDirection;
  location: string;
}

/**
 * Core logic: take a list of raw log records (already from DB) grouped by employeeId
 * and compute attendance for each employee on each unique date.
 */
async function computeAttendanceFromLogs(
  logs: Array<{ userId: string; employeeId: string; timestamp: Date; direction: string }>,
  tx: any
): Promise<{ processed: number; anomalies: number }> {
  // Group by userId + date (using local date, not UTC)
  const grouped: Record<string, typeof logs> = {};
  for (const log of logs) {
    // Calculate local date in IST (UTC+5:30) for India
    const date = new Date(log.timestamp);
    const istDate = new Date(date.getTime() + (5.5 * 60 * 60 * 1000) - (date.getTimezoneOffset() * 60 * 1000));
    const dateKey = istDate.toISOString().split('T')[0];
    const key = `${log.userId}::${dateKey}`;
    if (!grouped[key]) grouped[key] = [];
    grouped[key].push(log);
  }

  let processed = 0;
  let anomalyCount = 0;

  for (const [key, entries] of Object.entries(grouped)) {
    const [userId, dateStr] = key.split('::');
    // Convert IST date to UTC midnight (IST midnight = UTC 18:30 previous day)
    const istMidnight = new Date(dateStr + 'T00:00:00');
    const startOfDay = new Date(istMidnight.getTime() - (5.5 * 60 * 60 * 1000));

    // Sort entries by timestamp
    entries.sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime());

    const inPunches = entries.filter(e => e.direction === 'IN');
    const outPunches = entries.filter(e => e.direction === 'OUT');

    const firstIn = inPunches.length > 0 ? new Date(inPunches[0].timestamp) : null;
    const lastOut = outPunches.length > 0 ? new Date(outPunches[outPunches.length - 1].timestamp) : null;

    // Check if shift spans midnight
    const spansMiddnight = firstIn && lastOut && lastOut.getDate() !== firstIn.getDate();

    // Calculate total minutes, accounting for night shifts
    let totalMinutes: number | null = null;
    if (firstIn && lastOut) {
      let workTime = (lastOut.getTime() - firstIn.getTime()) / 60000; // in minutes
      // If work time is negative, shift spans midnight - add 24 hours
      if (workTime < 0) workTime += 1440;
      totalMinutes = Math.floor(workTime);
    }

    // Determine status
    let status: AttendanceStatus = 'INCOMPLETE';
    if (firstIn && lastOut && totalMinutes !== null) {
      // 300 minutes = 5 hours threshold for P/2
      if (totalMinutes > 300) status = 'PRESENT'; // More than 5 hours
      else if (totalMinutes >= 180) status = 'HALF_DAY'; // 3-5 hours (P/2)
      else status = 'INCOMPLETE'; // Less than 3 hours
    } else if (!firstIn && !lastOut) {
      status = 'ABSENT';
    }

    // Upsert attendance
    const attendance = await tx.attendance.upsert({
      where: { userId_date: { userId, date: startOfDay } },
      update: { firstIn, lastOut, totalMinutes, status },
      create: { userId, date: startOfDay, firstIn, lastOut, totalMinutes, status },
    });

    // Detect anomalies
    const anomalies: { type: string; description: string }[] = [];

    if (firstIn && !lastOut) {
      anomalies.push({ type: 'MISSING_OUT', description: 'No OUT punch recorded for the day' });
    }

    // Check for OUT before IN on same day (logical error in data)
    if (firstIn && lastOut && !spansMiddnight && lastOut < firstIn) {
      anomalies.push({
        type: 'OUT_BEFORE_IN',
        description: `OUT punch (${lastOut.toLocaleTimeString()}) appears before IN punch (${firstIn.toLocaleTimeString()}). Check the Direction column in uploaded data — ensure IN is before OUT.`,
      });
    }

    // Check consecutive IN punches
    for (let i = 1; i < entries.length; i++) {
      if (entries[i].direction === 'IN' && entries[i - 1].direction === 'IN') {
        anomalies.push({
          type: 'CONSECUTIVE_IN',
          description: `Consecutive IN punches at ${new Date(entries[i - 1].timestamp).toLocaleTimeString()} and ${new Date(entries[i].timestamp).toLocaleTimeString()}`,
        });
      }
    }

    // Night shift detection
    if (spansMiddnight) {
      anomalies.push({
        type: 'NIGHT_SHIFT',
        description: `Shift spans midnight (IN: ${firstIn!.toLocaleString()}, OUT: ${lastOut!.toLocaleString()}). Total work time: ${totalMinutes} minutes.`,
      });
    }

    if (anomalies.length > 0) {
      await tx.anomaly.deleteMany({ where: { attendanceId: attendance.id } });
      await tx.anomaly.createMany({
        data: anomalies.map(a => ({ ...a, attendanceId: attendance.id })),
      });
      anomalyCount += anomalies.length;
    }

    processed++;
  }

  return { processed, anomalies: anomalyCount };
}

/**
 * Process raw logs for a specific date and compute attendance records
 */
export async function processLogsForDate(date: Date): Promise<{ processed: number; anomalies: number }> {
  const startOfDay = new Date(date);
  startOfDay.setHours(0, 0, 0, 0);
  const endOfDay = new Date(date);
  endOfDay.setHours(23, 59, 59, 999);

  // Get all raw logs for the day
  const logs = await prisma.rawLog.findMany({
    where: { timestamp: { gte: startOfDay, lte: endOfDay } },
    orderBy: { timestamp: 'asc' },
  });

  // Group by employeeId
  const grouped: Record<string, typeof logs> = {};
  for (const log of logs) {
    if (!grouped[log.employeeId]) grouped[log.employeeId] = [];
    grouped[log.employeeId].push(log);
  }

  let processed = 0;
  let anomalyCount = 0;

  for (const [employeeId, entries] of Object.entries(grouped)) {
    const user = await prisma.user.findFirst({ where: { employeeId, deletedAt: null } });
    if (!user) continue;

    const inPunches = entries.filter(e => e.direction === 'IN');
    const outPunches = entries.filter(e => e.direction === 'OUT');

    const firstIn = inPunches.length > 0 ? inPunches[0].timestamp : null;
    const lastOut = outPunches.length > 0 ? outPunches[outPunches.length - 1].timestamp : null;

    // Check if shift spans midnight
    const spansMiddnight = firstIn && lastOut && lastOut.getDate() !== firstIn.getDate();

    // Calculate total minutes, accounting for night shifts
    let totalMinutes: number | null = null;
    if (firstIn && lastOut) {
      let workTime = (lastOut.getTime() - firstIn.getTime()) / 60000; // in minutes
      // If work time is negative, shift spans midnight - add 24 hours
      if (workTime < 0) workTime += 1440;
      totalMinutes = Math.floor(workTime);
    }

    // Determine status
    let status: AttendanceStatus = 'INCOMPLETE';
    if (firstIn && lastOut && totalMinutes !== null) {
      // 300 minutes = 5 hours threshold for P/2
      if (totalMinutes > 300) status = 'PRESENT'; // More than 5 hours
      else if (totalMinutes >= 180) status = 'HALF_DAY'; // 3-5 hours (P/2)
      else status = 'INCOMPLETE'; // Less than 3 hours
    } else if (!firstIn && !lastOut) {
      status = 'ABSENT';
    }

    // Upsert attendance
    const attendance = await prisma.attendance.upsert({
      where: { userId_date: { userId: user.id, date: startOfDay } },
      update: { firstIn, lastOut, totalMinutes, status },
      create: { userId: user.id, date: startOfDay, firstIn, lastOut, totalMinutes, status },
    });

    // Detect anomalies
    const anomalies: { type: string; description: string }[] = [];

    if (firstIn && !lastOut) {
      anomalies.push({ type: 'MISSING_OUT', description: 'No OUT punch recorded for the day' });
    }

    // Check for OUT before IN on same day (logical error in data)
    if (firstIn && lastOut && !spansMiddnight && lastOut < firstIn) {
      anomalies.push({
        type: 'OUT_BEFORE_IN',
        description: `OUT punch (${lastOut.toLocaleTimeString()}) appears before IN punch (${firstIn.toLocaleTimeString()}). Check the Direction column in uploaded data — ensure IN is before OUT.`,
      });
    }

    for (let i = 1; i < entries.length; i++) {
      if (entries[i].direction === 'IN' && entries[i - 1].direction === 'IN') {
        anomalies.push({
          type: 'CONSECUTIVE_IN',
          description: `Consecutive IN punches at ${entries[i - 1].timestamp.toLocaleTimeString()} and ${entries[i].timestamp.toLocaleTimeString()}`,
        });
      }
    }

    if (spansMiddnight) {
      anomalies.push({
        type: 'NIGHT_SHIFT',
        description: `Shift spans midnight (IN: ${firstIn!.toLocaleString()}, OUT: ${lastOut!.toLocaleString()}). Total work time: ${totalMinutes} minutes.`,
      });
    }

    if (anomalies.length > 0) {
      await prisma.anomaly.deleteMany({ where: { attendanceId: attendance.id } });
      await prisma.anomaly.createMany({
        data: anomalies.map(a => ({ ...a, attendanceId: attendance.id })),
      });
      anomalyCount += anomalies.length;
    }

    processed++;
  }

  return { processed, anomalies: anomalyCount };
}

/**
 * Parse uploaded Excel/CSV data and store as raw logs
 */
export async function ingestLogEntries(entries: LogEntry[]): Promise<{ stored: number; unmatched: string[] }> {
  let stored = 0;
  const unmatched: string[] = [];

  for (const entry of entries) {
    const user = await prisma.user.findFirst({ where: { employeeId: entry.employeeId, deletedAt: null } });
    if (!user) {
      if (!unmatched.includes(entry.employeeId)) unmatched.push(entry.employeeId);
      continue;
    }

    await prisma.rawLog.create({
      data: {
        userId: user.id,
        employeeId: entry.employeeId,
        timestamp: entry.timestamp,
        direction: entry.direction,
        location: entry.location,
      },
    });
    stored++;
  }

  return { stored, unmatched };
}

/**
 * Ingest log entries within a transaction AND immediately process attendance.
 * This is the key function for the admin upload flow:
 * 1. Stores raw logs
 * 2. Computes attendance for ALL dates found in the entries
 * 3. Creates anomaly records
 * All within a single transaction for atomicity.
 */
export async function ingestAndProcessEntries(
  entries: LogEntry[],
  tx: any
): Promise<{ stored: number; unmatched: string[]; processed: number; anomalies: number; datesProcessed: string[] }> {
  let stored = 0;
  const unmatched: string[] = [];
  const storedLogs: Array<{ userId: string; employeeId: string; timestamp: Date; direction: string }> = [];

  for (const entry of entries) {
    const user = await tx.user.findFirst({ where: { employeeId: entry.employeeId, deletedAt: null } });
    if (!user) {
      if (!unmatched.includes(entry.employeeId)) unmatched.push(entry.employeeId);
      continue;
    }

    await tx.rawLog.create({
      data: {
        userId: user.id,
        employeeId: entry.employeeId,
        timestamp: entry.timestamp,
        direction: entry.direction,
        location: entry.location,
      },
    });

    storedLogs.push({
      userId: user.id,
      employeeId: entry.employeeId,
      timestamp: entry.timestamp,
      direction: entry.direction,
    });

    stored++;
  }

  // Now process attendance for all unique dates found in entries
  // We need to re-fetch ALL raw logs for each date (not just newly added ones)
  // because attendance computation needs all punches for the day
  const uniqueDates = [...new Set(storedLogs.map(l => l.timestamp.toISOString().split('T')[0]))];

  let totalProcessed = 0;
  let totalAnomalies = 0;

  for (const dateStr of uniqueDates) {
    const startOfDay = new Date(dateStr + 'T00:00:00.000Z');
    const endOfDay = new Date(dateStr + 'T23:59:59.999Z');

    // Get ALL raw logs for this date (including previously existing ones)
    const allLogsForDate = await tx.rawLog.findMany({
      where: { timestamp: { gte: startOfDay, lte: endOfDay } },
      orderBy: { timestamp: 'asc' },
    });

    const { processed, anomalies } = await computeAttendanceFromLogs(allLogsForDate, tx);
    totalProcessed += processed;
    totalAnomalies += anomalies;
  }

  return {
    stored,
    unmatched,
    processed: totalProcessed,
    anomalies: totalAnomalies,
    datesProcessed: uniqueDates,
  };
}

/**
 * Process raw logs for a specific date and compute attendance records (with transaction support)
 * Used for atomic operations to prevent race conditions
 */
export async function processLogsForDateWithTx(
  date: Date,
  tx: any  // Prisma transaction client
): Promise<{ processed: number; anomalies: number }> {
  const startOfDay = new Date(date);
  startOfDay.setHours(0, 0, 0, 0);
  const endOfDay = new Date(date);
  endOfDay.setHours(23, 59, 59, 999);

  // Get all raw logs for the day
  const logs = await tx.rawLog.findMany({
    where: { timestamp: { gte: startOfDay, lte: endOfDay } },
    orderBy: { timestamp: 'asc' },
  });

  // Group by employeeId
  const grouped: Record<string, typeof logs> = {};
  for (const log of logs) {
    if (!grouped[log.employeeId]) grouped[log.employeeId] = [];
    grouped[log.employeeId].push(log);
  }

  let processed = 0;
  let anomalyCount = 0;

  for (const [employeeId, entries] of Object.entries(grouped)) {
    const user = await tx.user.findUnique({ where: { employeeId } });
    if (!user || user.deletedAt) continue;

    const inPunches = entries.filter((e: any) => e.direction === 'IN');
    const outPunches = entries.filter((e: any) => e.direction === 'OUT');

    const firstIn = inPunches.length > 0 ? inPunches[0].timestamp : null;
    const lastOut = outPunches.length > 0 ? outPunches[outPunches.length - 1].timestamp : null;

    // Check if shift spans midnight
    const spansMiddnight = firstIn && lastOut && lastOut.getDate() !== firstIn.getDate();

    // Calculate total minutes, accounting for night shifts
    let totalMinutes: number | null = null;
    if (firstIn && lastOut) {
      let workTime = (lastOut.getTime() - firstIn.getTime()) / 60000; // in minutes
      // If work time is negative, shift spans midnight - add 24 hours
      if (workTime < 0) workTime += 1440;
      totalMinutes = Math.floor(workTime);
    }

    // Determine status
    let status: AttendanceStatus = 'INCOMPLETE';
    if (firstIn && lastOut && totalMinutes !== null) {
      // 300 minutes = 5 hours threshold for P/2
      if (totalMinutes > 300) status = 'PRESENT'; // More than 5 hours
      else if (totalMinutes >= 180) status = 'HALF_DAY'; // 3-5 hours (P/2)
      else status = 'INCOMPLETE'; // Less than 3 hours
    } else if (!firstIn && !lastOut) {
      status = 'ABSENT';
    }

    // Upsert attendance (within transaction)
    const attendance = await tx.attendance.upsert({
      where: { userId_date: { userId: user.id, date: startOfDay } },
      update: { firstIn, lastOut, totalMinutes, status },
      create: { userId: user.id, date: startOfDay, firstIn, lastOut, totalMinutes, status },
    });

    // Detect anomalies
    const anomalies: { type: string; description: string }[] = [];

    if (firstIn && !lastOut) {
      anomalies.push({ type: 'MISSING_OUT', description: 'No OUT punch recorded for the day' });
    }

    // Check for OUT before IN on same day (logical error in data)
    if (firstIn && lastOut && !spansMiddnight && lastOut < firstIn) {
      anomalies.push({
        type: 'OUT_BEFORE_IN',
        description: `OUT punch (${lastOut.toLocaleTimeString()}) appears before IN punch (${firstIn.toLocaleTimeString()}). Check the Direction column in uploaded data — ensure IN is before OUT.`,
      });
    }

    for (let i = 1; i < entries.length; i++) {
      if (entries[i].direction === 'IN' && entries[i - 1].direction === 'IN') {
        anomalies.push({
          type: 'CONSECUTIVE_IN',
          description: `Consecutive IN punches at ${entries[i - 1].timestamp.toLocaleTimeString()} and ${entries[i].timestamp.toLocaleTimeString()}`,
        });
      }
    }

    if (spansMiddnight) {
      anomalies.push({
        type: 'NIGHT_SHIFT',
        description: `Shift spans midnight (IN: ${firstIn!.toLocaleString()}, OUT: ${lastOut!.toLocaleString()}). Total work time: ${totalMinutes} minutes.`,
      });
    }

    if (anomalies.length > 0) {
      await tx.anomaly.deleteMany({ where: { attendanceId: attendance.id } });
      await tx.anomaly.createMany({
        data: anomalies.map(a => ({ ...a, attendanceId: attendance.id })),
      });
      anomalyCount += anomalies.length;
    }

    processed++;
  }

  return { processed, anomalies: anomalyCount };
}

/**
 * Create attendance records for all supervisors/seniors of employees processed on a given date
 * This reflects that supervisors have handled/approved their team's attendance
 * Used within transaction for atomic operations
 */
export async function processSupervisorsAttendanceForDateWithTx(
  date: Date,
  tx: any  // Prisma transaction client
): Promise<{ supervisorsProcessed: number }> {
  const startOfDay = new Date(date);
  startOfDay.setHours(0, 0, 0, 0);

  // Get all attendance records processed for this date
  const attendanceRecords = await tx.attendance.findMany({
    where: { date: startOfDay },
    include: { user: true },
  });

  if (attendanceRecords.length === 0) {
    return { supervisorsProcessed: 0 };
  }

  // Collect all unique supervisors up the hierarchy
  const supervisorIds = new Set<string>();

  for (const record of attendanceRecords) {
    let currentUser = record.user;

    // Traverse up the hierarchy
    while (currentUser.supervisorId) {
      supervisorIds.add(currentUser.supervisorId);

      // Get the supervisor
      const supervisor = await tx.user.findUnique({
        where: { id: currentUser.supervisorId },
      });

      if (!supervisor || supervisor.deletedAt) break; // Stop if supervisor deleted
      currentUser = supervisor;
    }
  }

  // Create/update attendance records for all supervisors
  let supervisorsProcessed = 0;
  for (const supervisorId of supervisorIds) {
    await tx.attendance.upsert({
      where: { userId_date: { userId: supervisorId, date: startOfDay } },
      update: {
        status: 'PRESENT',
        isManualEdit: false, // Mark as auto-generated from batch approval
      },
      create: {
        userId: supervisorId,
        date: startOfDay,
        status: 'PRESENT',
        firstIn: null,
        lastOut: null,
        totalMinutes: null,
        isManualEdit: false, // Mark as auto-generated from batch approval
      },
    });
    supervisorsProcessed++;
  }

  return { supervisorsProcessed };
}

/**
 * Process supervisors attendance for multiple dates within a transaction.
 * Used after processing attendance for entries that span multiple dates.
 */
export async function processSupervisorsAttendanceForDatesWithTx(
  dates: string[],
  tx: any
): Promise<{ supervisorsProcessed: number }> {
  let totalSupervisorsProcessed = 0;

  for (const dateStr of dates) {
    const dateObj = new Date(dateStr + 'T00:00:00.000Z');
    const { supervisorsProcessed } = await processSupervisorsAttendanceForDateWithTx(dateObj, tx);
    totalSupervisorsProcessed += supervisorsProcessed;
  }

  return { supervisorsProcessed: totalSupervisorsProcessed };
}
