import { Router, Response } from 'express';
import multer from 'multer';
import path from 'path';
import * as XLSX from 'xlsx';
import prisma from '../prisma/client';
import { authenticate, authorize, AuthRequest } from '../middleware/auth.middleware';
import { ingestLogEntries, processLogsForDate, processLogsForDateWithTx } from '../services/attendance.service';
import { PunchDirection } from '@prisma/client';

const router = Router();

const storage = multer.diskStorage({
  destination: path.join(__dirname, '../../uploads'),
  filename: (_req, file, cb) => {
    cb(null, `${Date.now()}-${file.originalname}`);
  },
});

const upload = multer({
  storage,
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (['.xlsx', '.xls', '.csv'].includes(ext)) cb(null, true);
    else cb(new Error('Only Excel and CSV files are allowed'));
  },
  limits: { fileSize: 10 * 1024 * 1024 }, // 10MB
});

/**
 * Helper: Parse time string in various formats (HH:MM, HH:MM:SS, etc.)
 */
function parseTimeString(timeStr: string | number): number | null {
  if (!timeStr) return null;

  const str = timeStr.toString().trim();

  // Handle Excel serial time (decimal between 0-1)
  if (typeof timeStr === 'number' && timeStr > 0 && timeStr < 1) {
    // Excel time is fraction of a day
    return timeStr * 24 * 60; // Convert to minutes
  }

  // Handle HH:MM or HH:MM:SS format
  const parts = str.split(':');
  if (parts.length >= 2) {
    const hours = parseInt(parts[0]);
    const minutes = parseInt(parts[1]);
    if (!isNaN(hours) && !isNaN(minutes)) {
      return hours * 60 + minutes;
    }
  }

  return null;
}

// POST /api/upload
router.post('/', authenticate, authorize('DIRECTOR', 'MANAGER', 'SUPERVISOR'), upload.single('file'), async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    if (!req.file) {
      res.status(400).json({ error: 'No file uploaded' });
      return;
    }

    const workbook = XLSX.readFile(req.file.path);
    const sheetName = workbook.SheetNames[0];
    const sheet = workbook.Sheets[sheetName];
    const rows: any[] = XLSX.utils.sheet_to_json(sheet);

    if (rows.length === 0) {
      res.status(400).json({ error: 'File contains no data' });
      return;
    }

    // Validate that required columns exist
    const firstRow = rows[0];
    const columnHeaders = Object.keys(firstRow);

    // Check for Employee ID column
    const hasEmployeeId = columnHeaders.some(h =>
      h.toLowerCase().includes('employee') || h.toLowerCase().includes('empid') || h.toLowerCase() === 'emp id'
    );

    if (!hasEmployeeId) {
      res.status(400).json({
        error: 'Excel file must contain Employee ID/EmpID column',
        providedColumns: columnHeaders,
      });
      return;
    }

    // Check if this is the new format (with In Time / Out Time columns)
    const hasInTime = columnHeaders.some(h =>
      h.toLowerCase().includes('in time') || h.toLowerCase().includes('intime') || h.toLowerCase() === 'in time'
    );
    const hasOutTime = columnHeaders.some(h =>
      h.toLowerCase().includes('out time') || h.toLowerCase().includes('outtime') || h.toLowerCase() === 'out time'
    );
    const hasDate = columnHeaders.some(h =>
      h.toLowerCase() === 'date'
    );

    // Check if this is the old format (with Direction/Timestamp columns)
    const hasDirection = columnHeaders.some(h =>
      h.toLowerCase().includes('direction') || h.toLowerCase().includes('type') || h.toLowerCase().includes('in/out')
    );
    const hasTimestamp = columnHeaders.some(h =>
      h.toLowerCase().includes('timestamp') || h.toLowerCase().includes('datetime')
    );

    let entries: any[] = [];

    if (hasInTime && hasOutTime && hasDate) {
      // NEW FORMAT: In Time / Out Time columns
      entries = rows.flatMap((row: any) => {
        const employeeId = row['EMP ID'] || row['Employee ID'] || row['EmployeeID'] || row['employee_id'] || '';
        const inTimeStr = row['In Time'] || row['In time'] || row['inTime'] || '';
        const outTimeStr = row['Out Time'] || row['Out time'] || row['outTime'] || '';
        const dateStr = row['Date'] || row['date'] || '';

        if (!employeeId || !dateStr) return [];

        // Parse the date
        let dateObj: Date;
        if (typeof dateStr === 'number') {
          dateObj = new Date(Math.round((dateStr - 25569) * 86400 * 1000));
        } else {
          dateObj = new Date(dateStr);
        }

        if (isNaN(dateObj.getTime())) return [];

        const result: any[] = [];

        // Parse In Time
        const inMinutes = parseTimeString(inTimeStr);
        if (inMinutes !== null) {
          const inDate = new Date(dateObj);
          inDate.setHours(Math.floor(inMinutes / 60), inMinutes % 60, 0);
          result.push({
            employeeId: employeeId.toString().trim(),
            timestamp: inDate,
            direction: 'IN' as PunchDirection,
            location: row['Location'] || row['Gate'] || 'Unknown',
          });
        }

        // Parse Out Time
        const outMinutes = parseTimeString(outTimeStr);
        if (outMinutes !== null) {
          const outDate = new Date(dateObj);
          outDate.setHours(Math.floor(outMinutes / 60), outMinutes % 60, 0);
          // If out time is earlier in the day than in time, assume it's next day
          if (inMinutes !== null && outMinutes < inMinutes) {
            outDate.setDate(outDate.getDate() + 1);
          }
          result.push({
            employeeId: employeeId.toString().trim(),
            timestamp: outDate,
            direction: 'OUT' as PunchDirection,
            location: row['Location'] || row['Gate'] || 'Unknown',
          });
        }

        return result;
      }).filter(e => e.employeeId && !isNaN(e.timestamp.getTime()));
    } else if (hasDirection && hasTimestamp) {
      // OLD FORMAT: Separate Direction and Timestamp columns
      entries = rows.map((row: any) => {
        const employeeId = row['Employee ID'] || row['EmployeeID'] || row['employee_id'] || row['EmpID'] || '';
        const timestamp = row['Timestamp'] || row['DateTime'] || row['timestamp'] || row['Date Time'] || '';
        const direction = (row['Direction'] || row['Type'] || row['direction'] || row['In/Out'] || '').toString().toUpperCase();
        const location = row['Location'] || row['Gate'] || row['location'] || row['Floor'] || 'Unknown';

        let parsedDate: Date;
        if (typeof timestamp === 'number') {
          parsedDate = new Date(Math.round((timestamp - 25569) * 86400 * 1000));
        } else {
          parsedDate = new Date(timestamp);
        }

        return {
          employeeId: employeeId.toString().trim(),
          timestamp: parsedDate,
          direction: (direction === 'IN' ? 'IN' : 'OUT') as PunchDirection,
          location: location.toString().trim(),
        };
      }).filter(e => e.employeeId && !isNaN(e.timestamp.getTime()));
    } else {
      res.status(400).json({
        error: 'Excel format not recognized. Use either: (1) In Time, Out Time, Date columns OR (2) Timestamp, Direction columns',
        providedColumns: columnHeaders,
        supportedFormats: [
          '1. In Time, Out Time, Date, EMP ID (recommended)',
          '2. Timestamp, Direction, EMP ID'
        ]
      });
      return;
    }

    if (entries.length === 0) {
      res.status(400).json({ error: 'No valid attendance records found in file' });
      return;
    }

    const result = await ingestLogEntries(entries);

    // Process attendance for unique dates
    const uniqueDates = [...new Set(entries.map(e => e.timestamp.toISOString().split('T')[0]))];

    let processedDays = 0;
    let totalAnomalies = 0;

    // Process each date independently to avoid transaction timeout
    for (const dateStr of uniqueDates) {
      const dateObj = new Date(dateStr);
      const { processed, anomalies } = await processLogsForDate(dateObj);
      processedDays += processed;
      totalAnomalies += anomalies;
    }

    const summary = { processedDays, totalAnomalies };

    res.json({
      message: 'File processed successfully',
      file: req.file.originalname,
      rawLogsStored: result.stored,
      unmatchedEmployees: result.unmatched,
      attendanceProcessed: summary.processedDays,
      anomaliesDetected: summary.totalAnomalies,
      datesProcessed: uniqueDates,
    });
  } catch (err) {
    console.error('Upload error details:', err);
    const errorMessage = err instanceof Error ? err.message : 'Unknown error';
    const errorStack = err instanceof Error ? err.stack : '';
    console.error('Error stack:', errorStack);
    res.status(500).json({
      error: 'Failed to process file',
      details: errorMessage,
      stack: process.env.NODE_ENV === 'development' ? errorStack : undefined
    });
  }
});

export default router;
