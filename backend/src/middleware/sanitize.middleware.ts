import { Request, Response, NextFunction } from 'express';

/**
 * Sanitize string input to prevent XSS attacks
 * Removes HTML tags and dangerous characters
 */
function sanitizeString(str: string | undefined): string | undefined {
    if (!str || typeof str !== 'string') return str;

    // Remove HTML tags
    let sanitized = str.replace(/<[^>]*>/g, '');

    // Escape special characters that could be used in XSS
    sanitized = sanitized
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#x27;')
        .replace(/\//g, '&#x2F;');

    return sanitized;
}

/**
 * Recursively sanitize all string values in an object
 */
function sanitizeObject(obj: any): any {
    if (typeof obj !== 'object' || obj === null) {
        if (typeof obj === 'string') return sanitizeString(obj);
        return obj;
    }

    if (Array.isArray(obj)) {
        return obj.map(item => sanitizeObject(item));
    }

    const sanitized: any = {};
    for (const key in obj) {
        if (obj.hasOwnProperty(key)) {
            const value = obj[key];
            if (typeof value === 'string') {
                sanitized[key] = sanitizeString(value);
            } else if (typeof value === 'object') {
                sanitized[key] = sanitizeObject(value);
            } else {
                sanitized[key] = value;
            }
        }
    }
    return sanitized;
}

/**
 * Middleware to sanitize incoming JSON request body
 * Prevents XSS attacks by removing HTML tags and escaping special characters
 */
export function sanitizeInput(req: Request, res: Response, next: NextFunction): void {
    if (req.body && typeof req.body === 'object') {
        req.body = sanitizeObject(req.body);
    }
    next();
}

/**
 * Validate string length to prevent buffer overflow attacks
 */
export function validateStringLength(str: string | undefined, maxLength: number = 5000): boolean {
    if (!str) return true;
    if (typeof str !== 'string') return true;
    return str.length <= maxLength;
}

/**
 * Validate email format
 */
export function validateEmail(email: string): boolean {
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    return emailRegex.test(email);
}

/**
 * Validate employee ID format (alphanumeric)
 */
export function validateEmployeeId(id: string): boolean {
    return /^[a-zA-Z0-9_-]+$/.test(id);
}
