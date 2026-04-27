/**
 * CORS Configuration
 * Handles environment-specific origin validation and security
 */

interface CorsOptions {
    origin: string | string[] | ((origin: string | undefined, callback: (err: Error | null, allow?: boolean) => void) => void);
    credentials: boolean;
    methods?: string[];
    allowedHeaders?: string[];
    maxAge?: number;
}

/**
 * Get allowed origins based on environment
 */
function getAllowedOrigins(): string[] {
    const env = process.env.NODE_ENV || 'development';
    const frontendUrl = process.env.FRONTEND_URL;

    const allowedOrigins: string[] = [];

    switch (env) {
        case 'production':
            // In production, only allow specified frontend URL
            if (frontendUrl) {
                allowedOrigins.push(frontendUrl);
            } else {
                console.warn('WARNING: FRONTEND_URL not set in production. CORS may not work correctly.');
            }
            break;

        case 'staging':
            // In staging, allow staging frontend and localhost
            if (frontendUrl) allowedOrigins.push(frontendUrl);
            allowedOrigins.push('http://localhost:5173', 'http://127.0.0.1:5173');
            break;

        case 'development':
        default:
            // In development, allow localhost and common dev ports
            allowedOrigins.push(
                'http://localhost:5173',
                'http://127.0.0.1:5173',
                'http://localhost:3000',
                'http://127.0.0.1:3000',
                'http://localhost:5174',
                'http://127.0.0.1:5174'
            );
            if (frontendUrl) allowedOrigins.push(frontendUrl);
            break;
    }

    return allowedOrigins;
}

/**
 * Create CORS configuration object
 */
export function getCorsConfig(): CorsOptions {
    const allowedOrigins = getAllowedOrigins();
    const env = process.env.NODE_ENV || 'development';

    const corsConfig: CorsOptions = {
        origin: (origin, callback) => {
            // Allow requests with no origin (like mobile apps, curl requests, etc)
            if (!origin) {
                return callback(null, true);
            }

            if (allowedOrigins.includes(origin)) {
                callback(null, true);
            } else {
                if (env !== 'production') {
                    console.warn(`CORS blocked request from origin: ${origin}`);
                }
                callback(new Error('Not allowed by CORS policy'), false);
            }
        },
        credentials: true,
        methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
        allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With'],
        maxAge: 3600, // Cache preflight requests for 1 hour
    };

    return corsConfig;
}

/**
 * Validate if origin is allowed (helper function)
 */
export function isOriginAllowed(origin: string | undefined): boolean {
    if (!origin) return true; // Allow requests with no origin

    const allowedOrigins = getAllowedOrigins();
    return allowedOrigins.includes(origin);
}
