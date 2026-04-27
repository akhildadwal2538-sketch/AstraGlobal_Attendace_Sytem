import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import path from 'path';
import authRoutes from './routes/auth.routes';
import attendanceRoutes from './routes/attendance.routes';
import logRoutes from './routes/log.routes';
import uploadRoutes from './routes/upload.routes';
import editRoutes from './routes/edit.routes';
import userRoutes from './routes/user.routes';
import auditRoutes from './routes/audit.routes';
import adminRoutes from './routes/admin.routes';
import { apiLimiter, loginLimiter, uploadLimiter } from './middleware/rate-limit.middleware';
import { sanitizeInput } from './middleware/sanitize.middleware';
import { logger } from './utils/logger';
import { getCorsConfig } from './config/cors.config';

dotenv.config();

const app = express();
const PORT = process.env.PORT || 4000;

// Middleware
app.use(cors(getCorsConfig())); // Use environment-aware CORS configuration
app.use(express.json());
app.use(sanitizeInput); // Apply input sanitization to prevent XSS
app.use('/uploads', express.static(path.join(__dirname, '../uploads')));

// Apply rate limiting to API routes
app.use('/api/', apiLimiter); // General API rate limit

// Routes with specific rate limiters
app.use('/api/auth', loginLimiter, authRoutes);
app.use('/api/attendance', attendanceRoutes);
app.use('/api/logs', logRoutes);
app.use('/api/upload', uploadLimiter, uploadRoutes);
app.use('/api/edit-request', editRoutes);
app.use('/api/users', userRoutes);
app.use('/api/audit', auditRoutes);
app.use('/api/admin', adminRoutes);

// Health check
app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// Error handler
app.use((err: any, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  logger.error('Unhandled error', 'SERVER', err);
  res.status(500).json({ error: 'Internal server error' });
});

app.listen(PORT, () => {
  logger.info(`Server running on http://localhost:${PORT}`, 'STARTUP');
});

export default app;
