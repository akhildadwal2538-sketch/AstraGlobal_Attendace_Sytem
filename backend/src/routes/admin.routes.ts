import { Router, Response } from 'express';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import * as XLSX from 'xlsx';
import prisma from '../prisma/client';
import { authenticate, authorize, AuthRequest } from '../middleware/auth.middleware';
import { ingestLogEntries, processLogsForDate } from '../services/attendance.service';
import { getSubordinateIds } from '../services/hierarchy.service';
import { PunchDirection } from '@prisma/client';
import { Prisma } from '@prisma/client';
import bcrypt from 'bcryptjs';

const router = Router();

// Middleware: only DIRECTOR can access admin routes
router.use(authenticate, authorize('DIRECTOR'));

// ============ EMPLOYEE MANAGEMENT ============

// GET /api/admin/employees — List all employees (excluding deleted ones)
router.get('/employees', async (_req: AuthRequest, res: Response): Promise<void> => {
    try {
        const users = await prisma.user.findMany({
            where: { deletedAt: null }, // Exclude soft-deleted employees
            select: {
                id: true,
                employeeId: true,
                name: true,
                email: true,
                role: true,
                supervisorId: true,
                supervisor: { select: { name: true } },
                createdAt: true,
            },
            orderBy: { name: 'asc' },
        });
        res.json(users);
    } catch (err) {
        const errorMessage = err instanceof Error ? err.message : String(err);
        console.error('Employee list error:', errorMessage, err);
        res.status(500).json({ error: 'Internal server error', details: process.env.NODE_ENV === 'development' ? errorMessage : undefined });
    }
});

// POST /api/admin/employees — Create employee
router.post('/employees', async (req: AuthRequest, res: Response): Promise<void> => {
    try {
        const { employeeId, name, email, password, role, supervisorId } = req.body;
        console.log(`[CREATE EMPLOYEE] Starting creation for employeeId: ${employeeId}`);

        // Validation
        if (!employeeId || !name || !email || !password) {
            res.status(400).json({ error: 'employeeId, name, email, and password are required' });
            return;
        }

        // Validate role
        const validRoles = ['DIRECTOR', 'MANAGER', 'SUPERVISOR', 'AGENT'];
        const finalRole = role || 'AGENT';
        if (!validRoles.includes(finalRole)) {
            res.status(400).json({ error: `Invalid role. Must be one of: ${validRoles.join(', ')}` });
            return;
        }

        // Check if employee already exists (exclude soft-deleted users)
        console.log(`[CREATE EMPLOYEE] Checking if employeeId exists: ${employeeId}`);
        const existing = await prisma.user.findFirst({
            where: { employeeId, deletedAt: null }
        });
        if (existing) {
            console.log(`[CREATE EMPLOYEE] Employee ID already exists: ${employeeId}`);
            res.status(400).json({ error: 'Employee ID already exists' });
            return;
        }

        console.log(`[CREATE EMPLOYEE] Checking if email exists: ${email}`);
        const existingEmail = await prisma.user.findFirst({
            where: { email, deletedAt: null }
        });
        if (existingEmail) {
            console.log(`[CREATE EMPLOYEE] Email already exists: ${email}`);
            res.status(400).json({ error: 'Email already exists' });
            return;
        }

        // Validate supervisor if provided (must not be deleted)
        let validSupervisorId: string | null = null;
        if (supervisorId && supervisorId.trim() !== '') {
            console.log(`[CREATE EMPLOYEE] Validating supervisor: ${supervisorId}`);
            const supervisor = await prisma.user.findUnique({ where: { id: supervisorId } });
            if (!supervisor || supervisor.deletedAt) {
                console.log(`[CREATE EMPLOYEE] Supervisor not found or inactive: ${supervisorId}`);
                res.status(404).json({ error: 'Supervisor not found or is inactive' });
                return;
            }
            validSupervisorId = supervisorId;
        }

        // Hash password
        console.log(`[CREATE EMPLOYEE] Hashing password`);
        const passwordHash = await bcrypt.hash(password, 10);

        // Create user
        console.log(`[CREATE EMPLOYEE] Creating user in database: ${employeeId}`);
        const user = await prisma.user.create({
            data: {
                employeeId,
                name,
                email,
                passwordHash,
                role: finalRole,
                supervisorId: validSupervisorId,
            },
            select: {
                id: true,
                employeeId: true,
                name: true,
                email: true,
                role: true,
                supervisorId: true,
            },
        });
        console.log(`[CREATE EMPLOYEE] User created successfully: ${user.id}`);

        // Log the action
        console.log(`[CREATE EMPLOYEE] Creating audit log`);
        await prisma.auditLog.create({
            data: {
                userId: req.user!.userId,
                action: 'EMPLOYEE_CREATED',
                targetUserId: user.id,
                newValue: { employeeId, name, email, role: finalRole },
            },
        });
        console.log(`[CREATE EMPLOYEE] Audit log created`);

        res.status(201).json({ message: 'Employee created successfully', user });
    } catch (err: any) {
        console.error(`[CREATE EMPLOYEE] ERROR CAUGHT:`, err);
        const errorMessage = err instanceof Error ? err.message : String(err);
        const errorCode = err?.code || null;

        console.error(`[CREATE EMPLOYEE] Error code: ${errorCode}, Message: ${errorMessage}`);

        // Handle Prisma unique constraint violations
        if (errorCode === 'P2002') {
            const target = err.meta?.target?.[0] || 'unknown field';
            let userMessage = 'This value already exists';

            if (target === 'employee_id') {
                userMessage = 'Employee ID already exists';
            } else if (target === 'email') {
                userMessage = 'Email already exists';
            }

            console.error(`[CREATE EMPLOYEE] Unique constraint violation on ${target}`);
            if (!res.headersSent) {
                res.status(400).json({ error: userMessage });
            }
            return;
        }

        console.error(`[CREATE EMPLOYEE] Unhandled error:`, errorMessage);
        if (!res.headersSent) {
            res.status(500).json({ error: 'Internal server error', details: process.env.NODE_ENV === 'development' ? errorMessage : undefined });
        }
    }
});

// DELETE /api/admin/employees/:id — Soft delete employee (sets deletedAt timestamp)
router.delete('/employees/:id', async (req: AuthRequest, res: Response): Promise<void> => {
    try {
        const id = req.params.id as string;

        const user = await prisma.user.findUnique({ where: { id } });
        if (!user) {
            res.status(404).json({ error: 'Employee not found' });
            return;
        }

        // Prevent deleting the current user
        if (id === req.user!.userId) {
            res.status(400).json({ error: 'Cannot delete your own account' });
            return;
        }

        // Store user info before deletion
        const userInfo = {
            employeeId: user.employeeId,
            name: user.name,
            email: user.email,
            role: user.role,
        };

        // Soft delete - set deletedAt timestamp instead of hard delete
        await prisma.user.update({
            where: { id },
            data: { deletedAt: new Date() },
        });

        // Log the action
        await prisma.auditLog.create({
            data: {
                userId: req.user!.userId,
                action: 'EMPLOYEE_DELETED',
                targetUserId: id,
                oldValue: userInfo,
            },
        });

        res.json({ message: 'Employee deleted successfully' });
    } catch (err: any) {
        const errorMessage = err instanceof Error ? err.message : String(err);

        if (err.code === 'P2025') {
            res.status(404).json({ error: 'Employee not found' });
            return;
        }

        console.error('Employee deletion error:', errorMessage, err);
        res.status(500).json({ error: 'Internal server error', details: process.env.NODE_ENV === 'development' ? errorMessage : undefined });
    }
});

// ============ ATTENDANCE UPLOAD REQUESTS ============

const storage = multer.diskStorage({
    destination: path.join(__dirname, '../../uploads'),
    filename: (_req, file, cb) => {
        cb(null, `attendance-${Date.now()}-${file.originalname}`);
    },
});

const upload = multer({
    storage,
    fileFilter: (_req, file, cb) => {
        const ext = path.extname(file.originalname).toLowerCase();
        if (['.xlsx', '.xls', '.csv'].includes(ext)) cb(null, true);
        else cb(new Error('Only Excel and CSV files are allowed'));
    },
    limits: { fileSize: 10 * 1024 * 1024 },
});

/**
 * Helper: Parse Excel rows into structured log entries.
 * Supports flexible column headers.
 */
function parseExcelRows(rows: any[]): {
    entries: Array<{ employeeId: string; timestamp: Date; direction: PunchDirection; location: string }>;
    errors: string[];
} {
    const errors: string[] = [];

    const entries = rows
        .map((row: any, idx: number) => {
            const employeeId = row['Employee ID'] || row['EmployeeID'] || row['employee_id'] || row['EmpID'] || row['Emp ID'] || '';
            const timestamp = row['Timestamp'] || row['DateTime'] || row['timestamp'] || row['Date Time'] || row['Date'] || '';
            const direction = (row['Direction'] || row['Type'] || row['direction'] || row['In/Out'] || row['InOut'] || row['IN/OUT'] || '').toString().toUpperCase();
            const location = row['Location'] || row['Gate'] || row['location'] || row['Floor'] || 'Unknown';

            if (!employeeId) {
                errors.push(`Row ${idx + 2}: Missing Employee ID`);
                return null;
            }

            let parsedDate: Date;
            if (typeof timestamp === 'number') {
                // Excel serial date number
                parsedDate = new Date(Math.round((timestamp - 25569) * 86400 * 1000));
            } else {
                parsedDate = new Date(timestamp);
            }

            if (isNaN(parsedDate.getTime())) {
                errors.push(`Row ${idx + 2}: Invalid timestamp "${timestamp}" for Employee ${employeeId}`);
                return null;
            }

            return {
                employeeId: employeeId.toString().trim(),
                timestamp: parsedDate,
                direction: (direction === 'IN' ? 'IN' : 'OUT') as PunchDirection,
                location: location.toString().trim(),
            };
        })
        .filter((e): e is NonNullable<typeof e> => e !== null);

    return { entries, errors };
}

/**
 * POST /api/admin/attendance-upload
 * 
 * Upload attendance file, parse it, ingest raw logs, process attendance
 * for ALL employees across ALL dates found in the Excel, and mark
 * attendance in the database immediately.
 * 
 * This is a direct-process flow (no pending approval needed since
 * only DIRECTOR can access this). The upload request is recorded
 * for audit trail purposes.
 */
router.post('/attendance-upload', upload.single('file'), async (req: AuthRequest, res: Response): Promise<void> => {
    try {
        if (!req.file) {
            res.status(400).json({ error: 'No file uploaded' });
            return;
        }

        // Parse Excel file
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
        const hasEmployeeId = columnHeaders.some(h =>
            h.toLowerCase().includes('employee') || h.toLowerCase().includes('empid') || h.toLowerCase().includes('emp id')
        );
        const hasTimestamp = columnHeaders.some(h =>
            h.toLowerCase().includes('timestamp') || h.toLowerCase().includes('datetime') ||
            h.toLowerCase().includes('time') || h.toLowerCase().includes('date')
        );
        const hasDirection = columnHeaders.some(h =>
            h.toLowerCase().includes('direction') || h.toLowerCase().includes('type') ||
            h.toLowerCase().includes('in/out') || h.toLowerCase().includes('inout') || h.toLowerCase().includes('in_out')
        );

        if (!hasEmployeeId || !hasTimestamp || !hasDirection) {
            res.status(400).json({
                error: 'Excel file must contain columns: Employee ID/EmpID, Timestamp/DateTime/Date, Direction/Type/In-Out',
                providedColumns: columnHeaders,
                requiredColumns: ['Employee ID', 'Timestamp', 'Direction']
            });
            return;
        }

        // Parse entries from Excel
        const { entries, errors: parseErrors } = parseExcelRows(rows);

        if (entries.length === 0) {
            res.status(400).json({
                error: 'No valid entries found in file',
                parseErrors,
            });
            return;
        }

        // Step 1: Ingest raw logs into the database
        const { stored, unmatched } = await ingestLogEntries(entries);

        if (stored === 0) {
            res.status(400).json({
                error: 'No matching employees found in the system for the uploaded data',
                unmatchedEmployees: unmatched,
            });
            return;
        }

        // Step 2: Process attendance for ALL unique dates found in the entries
        const uniqueDates = [...new Set(entries.map(e => e.timestamp.toISOString().split('T')[0]))];
        let totalProcessed = 0;
        let totalAnomalies = 0;

        for (const dateStr of uniqueDates) {
            const dateObj = new Date(dateStr + 'T00:00:00.000Z');
            const { processed, anomalies } = await processLogsForDate(dateObj);
            totalProcessed += processed;
            totalAnomalies += anomalies;
        }

        // Step 3: Process supervisors' attendance for all processed dates
        let supervisorsProcessed = 0;
        for (const dateStr of uniqueDates) {
            const dateObj = new Date(dateStr + 'T00:00:00.000Z');

            const attendanceRecords = await prisma.attendance.findMany({
                where: { date: dateObj },
                include: { user: true },
            });

            const supervisorIds = new Set<string>();
            for (const record of attendanceRecords) {
                let currentUser = record.user;
                while (currentUser.supervisorId) {
                    supervisorIds.add(currentUser.supervisorId);
                    const supervisor = await prisma.user.findUnique({ where: { id: currentUser.supervisorId } });
                    if (!supervisor || supervisor.deletedAt) break;
                    currentUser = supervisor;
                }
            }

            for (const supervisorId of supervisorIds) {
                await prisma.attendance.upsert({
                    where: { userId_date: { userId: supervisorId, date: dateObj } },
                    update: { status: 'PRESENT', isManualEdit: false },
                    create: { userId: supervisorId, date: dateObj, status: 'PRESENT', firstIn: null, lastOut: null, totalMinutes: null, isManualEdit: false },
                });
                supervisorsProcessed++;
            }
        }

        // Step 4: Create upload request record (auto-approved for DIRECTOR)
        const uploadRequest = await prisma.attendanceUploadRequest.create({
            data: {
                requestorId: req.user!.userId,
                fileName: req.file.originalname,
                uploadDate: new Date(uniqueDates[0] + 'T00:00:00.000Z'),
                recordsCount: stored,
                status: 'APPROVED',
                approverId: req.user!.userId,
                approvedAt: new Date(),
            },
        });

        // Step 5: Log the action
        await prisma.auditLog.create({
            data: {
                userId: req.user!.userId,
                action: 'ATTENDANCE_UPLOAD_APPROVED',
                reason: `Direct upload and auto-approved: ${stored} records from ${req.file.originalname}`,
                newValue: {
                    fileName: req.file.originalname,
                    recordsStored: stored,
                    recordsProcessed: totalProcessed,
                    supervisorsProcessed,
                    unmatchedEmployees: unmatched,
                    datesProcessed: uniqueDates,
                    anomaliesDetected: totalAnomalies,
                },
            },
        });

        res.status(201).json({
            message: `Attendance processed successfully! ${totalProcessed} employee records updated across ${uniqueDates.length} date(s).`,
            uploadRequest,
            summary: {
                originalName: req.file.originalname,
                rawLogsStored: stored,
                attendanceRecordsProcessed: totalProcessed,
                supervisorRecordsProcessed: supervisorsProcessed,
                unmatchedEmployees: unmatched,
                datesProcessed: uniqueDates,
                anomaliesDetected: totalAnomalies,
                parseErrors: parseErrors.length > 0 ? parseErrors : undefined,
            },
        });
    } catch (err) {
        const errorMessage = err instanceof Error ? err.message : String(err);
        console.error('Attendance upload error:', errorMessage, err);
        res.status(500).json({ error: 'Failed to process file', details: process.env.NODE_ENV === 'development' ? errorMessage : undefined });
    }
});

// GET /api/admin/attendance-uploads — Get upload requests
router.get('/attendance-uploads', async (req: AuthRequest, res: Response): Promise<void> => {
    try {
        const status = req.query.status as string | undefined;
        const where: any = {};

        if (status) where.status = status;

        const uploads = await prisma.attendanceUploadRequest.findMany({
            where,
            include: {
                requestor: { select: { name: true, employeeId: true, role: true } },
                approver: { select: { name: true } },
            },
            orderBy: { createdAt: 'desc' },
        });

        res.json(uploads);
    } catch (err) {
        const errorMessage = err instanceof Error ? err.message : String(err);
        console.error('Get uploads error:', errorMessage, err);
        res.status(500).json({ error: 'Internal server error', details: process.env.NODE_ENV === 'development' ? errorMessage : undefined });
    }
});

// PUT /api/admin/attendance-uploads/:id/approve — Approve upload and process attendance
// This is kept for cases where a non-director uploads and needs approval
router.put('/attendance-uploads/:id/approve', async (req: AuthRequest, res: Response): Promise<void> => {
    try {
        const id = req.params.id as string;
        const { reviewNote } = req.body;

        const uploadRequest = await prisma.attendanceUploadRequest.findUnique({
            where: { id },
            include: { requestor: true },
        });

        if (!uploadRequest) {
            res.status(404).json({ error: 'Upload request not found' });
            return;
        }

        if (uploadRequest.status !== 'PENDING') {
            res.status(400).json({ error: 'Only pending requests can be approved' });
            return;
        }

        // Use transaction to ensure atomic operation
        const result = await prisma.$transaction(async (tx) => {
            // Get the upload date — process raw logs for that date
            const uploadDate = uploadRequest.uploadDate;
            const startOfDay = new Date(uploadDate);
            startOfDay.setHours(0, 0, 0, 0);
            const endOfDay = new Date(uploadDate);
            endOfDay.setHours(23, 59, 59, 999);

            // Get all raw logs for a wide range around the upload date (±1 day to handle midnight crossings)
            const searchStart = new Date(startOfDay);
            searchStart.setDate(searchStart.getDate() - 1);
            const searchEnd = new Date(endOfDay);
            searchEnd.setDate(searchEnd.getDate() + 1);

            const logs = await tx.rawLog.findMany({
                where: { timestamp: { gte: startOfDay, lte: endOfDay } },
                orderBy: { timestamp: 'asc' },
            });

            // Group by userId + date and process attendance
            const grouped: Record<string, typeof logs> = {};
            for (const log of logs) {
                if (!grouped[log.employeeId]) grouped[log.employeeId] = [];
                grouped[log.employeeId].push(log);
            }

            let processed = 0;
            let anomalyCount = 0;

            for (const [employeeId, entries] of Object.entries(grouped)) {
                const user = await tx.user.findFirst({ where: { employeeId, deletedAt: null } });
                if (!user) continue;

                const inPunches = entries.filter(e => e.direction === 'IN');
                const outPunches = entries.filter(e => e.direction === 'OUT');

                const firstIn = inPunches.length > 0 ? inPunches[0].timestamp : null;
                const lastOut = outPunches.length > 0 ? outPunches[outPunches.length - 1].timestamp : null;

                let totalMinutes: number | null = null;
                if (firstIn && lastOut) {
                    let workTime = (lastOut.getTime() - firstIn.getTime()) / 60000;
                    if (workTime < 0) workTime += 1440;
                    totalMinutes = Math.floor(workTime);
                }

                let status: 'PRESENT' | 'ABSENT' | 'HALF_DAY' | 'INCOMPLETE' = 'INCOMPLETE';
                if (firstIn && lastOut && totalMinutes !== null) {
                    if (totalMinutes >= 360) status = 'PRESENT';
                    else if (totalMinutes >= 180) status = 'HALF_DAY';
                    else status = 'INCOMPLETE';
                } else if (!firstIn && !lastOut) {
                    status = 'ABSENT';
                }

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

                for (let i = 1; i < entries.length; i++) {
                    if (entries[i].direction === 'IN' && entries[i - 1].direction === 'IN') {
                        anomalies.push({
                            type: 'CONSECUTIVE_IN',
                            description: `Consecutive IN punches at ${entries[i - 1].timestamp.toLocaleTimeString()} and ${entries[i].timestamp.toLocaleTimeString()}`,
                        });
                    }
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

            // Process supervisors
            const attendanceRecords = await tx.attendance.findMany({
                where: { date: startOfDay },
                include: { user: true },
            });

            const supervisorIds = new Set<string>();
            for (const record of attendanceRecords) {
                let currentUser = record.user;
                while (currentUser.supervisorId) {
                    supervisorIds.add(currentUser.supervisorId);
                    const supervisor = await tx.user.findUnique({ where: { id: currentUser.supervisorId } });
                    if (!supervisor || supervisor.deletedAt) break;
                    currentUser = supervisor;
                }
            }

            let supervisorsProcessed = 0;
            for (const supervisorId of supervisorIds) {
                await tx.attendance.upsert({
                    where: { userId_date: { userId: supervisorId, date: startOfDay } },
                    update: { status: 'PRESENT', isManualEdit: false },
                    create: { userId: supervisorId, date: startOfDay, status: 'PRESENT', firstIn: null, lastOut: null, totalMinutes: null, isManualEdit: false },
                });
                supervisorsProcessed++;
            }

            // Update upload request status
            const updated = await tx.attendanceUploadRequest.update({
                where: { id },
                data: {
                    status: 'APPROVED',
                    approverId: req.user!.userId,
                    reviewNote,
                    approvedAt: new Date(),
                },
            });

            // Log the action
            await tx.auditLog.create({
                data: {
                    userId: req.user!.userId,
                    action: 'ATTENDANCE_UPLOAD_APPROVED',
                    reason: `Approved attendance upload from ${(uploadRequest as any).requestor.name} for date ${uploadRequest.uploadDate.toISOString().split('T')[0]}`,
                    newValue: {
                        uploadRequestId: id,
                        processedRecords: processed,
                        supervisorsProcessed,
                        anomaliesDetected: anomalyCount,
                    },
                },
            });

            return { updated, processed, anomalies: anomalyCount, supervisorsProcessed };
        }, {
            maxWait: 30000,
            timeout: 60000,
        });

        res.json({
            message: 'Upload approved and attendance processed for employees and supervisors',
            uploadRequest: result.updated,
            processingSummary: {
                attendanceRecordsProcessed: result.processed,
                supervisorRecordsProcessed: result.supervisorsProcessed,
                anomaliesDetected: result.anomalies,
            },
        });
    } catch (err) {
        const errorMessage = err instanceof Error ? err.message : String(err);
        console.error('Approve upload error:', errorMessage, err);
        res.status(500).json({ error: 'Internal server error', details: process.env.NODE_ENV === 'development' ? errorMessage : undefined });
    }
});

// PUT /api/admin/attendance-uploads/:id/reject — Reject upload request
router.put('/attendance-uploads/:id/reject', async (req: AuthRequest, res: Response): Promise<void> => {
    try {
        const id = req.params.id as string;
        const { reviewNote } = req.body;

        const uploadRequest = await prisma.attendanceUploadRequest.findUnique({
            where: { id },
            include: { requestor: true },
        });

        if (!uploadRequest) {
            res.status(404).json({ error: 'Upload request not found' });
            return;
        }

        if (uploadRequest.status !== 'PENDING') {
            res.status(400).json({ error: 'Only pending requests can be rejected' });
            return;
        }

        // Update upload request status
        const updated = await prisma.attendanceUploadRequest.update({
            where: { id },
            data: {
                status: 'REJECTED',
                approverId: req.user!.userId,
                reviewNote,
            },
        });

        // Log the action
        await prisma.auditLog.create({
            data: {
                userId: req.user!.userId,
                action: 'ATTENDANCE_UPLOAD_REJECTED',
                reason: `Rejected attendance upload from ${(uploadRequest as any).requestor.name} - ${reviewNote}`,
            },
        });

        res.json({
            message: 'Upload request rejected',
            uploadRequest: updated,
        });
    } catch (err) {
        const errorMessage = err instanceof Error ? err.message : String(err);
        console.error('Reject upload error:', errorMessage, err);
        res.status(500).json({ error: 'Internal server error', details: process.env.NODE_ENV === 'development' ? errorMessage : undefined });
    }
});

// DELETE /api/admin/attendance-uploads/:id — Delete upload file (only REJECTED or PENDING)
router.delete('/attendance-uploads/:id', async (req: AuthRequest, res: Response): Promise<void> => {
    try {
        const id = req.params.id as string;

        const uploadRequest = await prisma.attendanceUploadRequest.findUnique({
            where: { id },
            include: { requestor: true },
        });

        if (!uploadRequest) {
            res.status(404).json({ error: 'Upload request not found' });
            return;
        }

        // Only allow deletion of REJECTED or PENDING uploads
        if (uploadRequest.status !== 'REJECTED' && uploadRequest.status !== 'PENDING') {
            res.status(400).json({
                error: 'Only REJECTED or PENDING uploads can be deleted',
                currentStatus: uploadRequest.status,
            });
            return;
        }

        // Delete file from disk
        const uploadsDir = path.join(__dirname, '../../uploads');
        const filePath = path.join(uploadsDir, uploadRequest.fileName);

        // Prevent path traversal attacks
        if (!filePath.startsWith(uploadsDir)) {
            res.status(400).json({ error: 'Invalid file path' });
            return;
        }

        // Check if file exists and delete it
        if (fs.existsSync(filePath)) {
            fs.unlinkSync(filePath);
        }

        // Delete upload request from database
        await prisma.attendanceUploadRequest.delete({ where: { id } });

        // Log the action
        await prisma.auditLog.create({
            data: {
                userId: req.user!.userId,
                action: 'ATTENDANCE_UPLOAD_DELETED',
                reason: `Deleted ${uploadRequest.status} attendance upload from ${(uploadRequest as any).requestor.name} (file: ${uploadRequest.fileName})`,
            },
        });

        res.json({
            message: 'Upload request and file deleted successfully',
            fileName: uploadRequest.fileName,
        });
    } catch (err) {
        const errorMessage = err instanceof Error ? err.message : String(err);
        console.error('Delete upload error:', errorMessage, err);
        res.status(500).json({ error: 'Internal server error', details: process.env.NODE_ENV === 'development' ? errorMessage : undefined });
    }
});

// ============ AUDIT & ACTIONS TRACKING ============

// GET /api/admin/actions-by-juniors — See actions taken on requests by juniors
router.get('/actions-by-juniors', async (req: AuthRequest, res: Response): Promise<void> => {
    try {
        const subordinateIds = await getSubordinateIds(req.user!.userId);

        // Get all actions (edit requests, attendance uploads) taken by juniors
        const editRequestActions = await prisma.editRequest.findMany({
            where: {
                requestorId: { in: subordinateIds },
            },
            include: {
                requestor: { select: { name: true, employeeId: true, role: true } },
                approver: { select: { name: true } },
            },
            orderBy: { updatedAt: 'desc' },
        });

        const uploadActions = await prisma.attendanceUploadRequest.findMany({
            where: {
                requestorId: { in: subordinateIds },
            },
            include: {
                requestor: { select: { name: true, employeeId: true, role: true } },
                approver: { select: { name: true } },
            },
            orderBy: { createdAt: 'desc' },
        });

        // Get audit logs for actions by juniors
        const auditLogs = await prisma.auditLog.findMany({
            where: {
                userId: { in: subordinateIds },
            },
            include: {
                user: { select: { name: true, role: true, employeeId: true } },
            },
            orderBy: { createdAt: 'desc' },
            take: 100,
        });

        res.json({
            editRequests: editRequestActions,
            attendanceUploads: uploadActions,
            auditLogs,
            subordinateCount: subordinateIds.length,
        });
    } catch (err) {
        const errorMessage = err instanceof Error ? err.message : String(err);
        console.error('Get actions error:', errorMessage, err);
        res.status(500).json({ error: 'Internal server error', details: process.env.NODE_ENV === 'development' ? errorMessage : undefined });
    }
});

export default router;
