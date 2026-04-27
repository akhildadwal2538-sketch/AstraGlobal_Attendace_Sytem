/**
 * Simple structured logging utility
 * Logs with timestamps and severity levels
 */

type LogLevel = 'DEBUG' | 'INFO' | 'WARN' | 'ERROR';

interface LogEntry {
    timestamp: string;
    level: LogLevel;
    message: string;
    context?: string;
    error?: any;
}

class Logger {
    private isDevelopment = process.env.NODE_ENV !== 'production';

    /**
     * Format log output with timestamp and level
     */
    private formatLog(level: LogLevel, message: string, context?: string, error?: any): string {
        const timestamp = new Date().toISOString();
        let log = `[${timestamp}] [${level}]`;

        if (context) {
            log += ` [${context}]`;
        }

        log += ` ${message}`;

        if (error) {
            log += `\n  Error: ${error instanceof Error ? error.message : String(error)}`;
            if (this.isDevelopment && error instanceof Error && error.stack) {
                log += `\n${error.stack}`;
            }
        }

        return log;
    }

    /**
     * Get console color for log level (only in development)
     */
    private getColor(level: LogLevel): string {
        const colors: Record<LogLevel, string> = {
            DEBUG: '\x1b[36m', // Cyan
            INFO: '\x1b[32m',  // Green
            WARN: '\x1b[33m',  // Yellow
            ERROR: '\x1b[31m', // Red
        };
        return colors[level];
    }

    private resetColor = '\x1b[0m';

    /**
     * Debug level log (only in development)
     */
    debug(message: string, context?: string): void {
        if (this.isDevelopment) {
            const formatted = this.formatLog('DEBUG', message, context);
            console.log(`${this.getColor('DEBUG')}${formatted}${this.resetColor}`);
        }
    }

    /**
     * Info level log
     */
    info(message: string, context?: string): void {
        const formatted = this.formatLog('INFO', message, context);
        console.log(`${this.getColor('INFO')}${formatted}${this.resetColor}`);
    }

    /**
     * Warning level log
     */
    warn(message: string, context?: string, error?: any): void {
        const formatted = this.formatLog('WARN', message, context, error);
        console.warn(`${this.getColor('WARN')}${formatted}${this.resetColor}`);
    }

    /**
     * Error level log
     */
    error(message: string, context?: string, error?: any): void {
        const formatted = this.formatLog('ERROR', message, context, error);
        console.error(`${this.getColor('ERROR')}${formatted}${this.resetColor}`);
    }

    /**
     * Log HTTP request (for debugging)
     */
    logRequest(method: string, path: string, statusCode?: number, duration?: number): void {
        if (statusCode) {
            const status = statusCode >= 500 ? 'ERROR' : statusCode >= 400 ? 'WARN' : 'INFO';
            this.debug(`${method} ${path} -> ${statusCode}${duration ? ` (${duration}ms)` : ''}`, 'HTTP');
        }
    }

    /**
     * Log database operation
     */
    logDb(operation: string, table: string, error?: any): void {
        if (error) {
            this.warn(`DB ${operation} on ${table} failed`, 'DATABASE', error);
        } else if (this.isDevelopment) {
            this.debug(`DB ${operation} on ${table}`, 'DATABASE');
        }
    }

    /**
     * Log authentication events
     */
    logAuth(action: string, userId?: string, success: boolean = true): void {
        const message = `Auth ${action}${userId ? ` for user ${userId}` : ''}`;
        if (success) {
            this.info(message, 'AUTH');
        } else {
            this.warn(message, 'AUTH');
        }
    }

    /**
     * Log file operation
     */
    logFile(operation: string, filename: string, error?: any): void {
        if (error) {
            this.error(`File ${operation} (${filename})`, 'FILE', error);
        } else if (this.isDevelopment) {
            this.debug(`File ${operation} (${filename})`, 'FILE');
        }
    }
}

export const logger = new Logger();
