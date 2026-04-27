import rateLimit from 'express-rate-limit';

/**
 * Rate limiter for login attempts
 * Allow 5 login attempts per 15 minutes per IP
 */
export const loginLimiter = rateLimit({
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: 5, // 5 attempts
    message: 'Too many login attempts. Please try again after 15 minutes.',
    standardHeaders: true, // Return rate limit info in `RateLimit-*` headers
    legacyHeaders: false, // Disable `X-RateLimit-*` headers
    skip: (req) => {
        // Skip rate limiting for health checks
        return req.path === '/health';
    },
});

/**
 * Rate limiter for general API calls
 * Allow 30 requests per minute per IP
 */
export const apiLimiter = rateLimit({
    windowMs: 1 * 60 * 1000, // 1 minute
    max: 30, // 30 requests
    message: 'Too many requests from this IP, please try again later.',
    standardHeaders: true,
    legacyHeaders: false,
    skip: (req) => {
        // Skip rate limiting for health checks
        return req.path === '/health';
    },
});

/**
 * Rate limiter for file uploads
 * Allow 10 file uploads per 30 minutes per IP to prevent storage abuse
 */
export const uploadLimiter = rateLimit({
    windowMs: 30 * 60 * 1000, // 30 minutes
    max: 10, // 10 uploads
    message: 'Too many file uploads. Please try again after 30 minutes.',
    standardHeaders: true,
    legacyHeaders: false,
});
