import dotenv from "dotenv";
dotenv.config();

function required(key: string): string {
    const value = process.env[key];
    if (!value) {
        throw new Error(`[env] Missing required environment variable: ${key}`);
    }
    return value;
}

function optional(key: string, fallback: string): string {
    return process.env[key] ?? fallback;
}

function optionalInt(key: string, fallback: number): number {
    const val = process.env[key];
    if (!val) return fallback;
    const parsed = parseInt(val, 10);
    if (isNaN(parsed))
        throw new Error(`[env] ${key} must be an integer, got: ${val}`);
    return parsed;
}

function optionalBool(key: string, fallback: boolean): boolean {
    const val = process.env[key];
    if (!val) return fallback;
    return val === "true" || val === "1";
}

export const env = {
    NODE_ENV: optional("NODE_ENV", "development") as
        | "development"
        | "production"
        | "test",
    PORT: optionalInt("PORT", 3000),

    DATABASE_URL: required("DATABASE_URL"),
    DB_POOL_MAX: optionalInt("DB_POOL_MAX", 10),

    REDIS_URL: required("REDIS_URL"),

    ARGON2_MEMORY_COST: optionalInt("ARGON2_MEMORY_COST", 65536),
    ARGON2_TIME_COST: optionalInt("ARGON2_TIME_COST", 3),
    ARGON2_PARALLELISM: optionalInt("ARGON2_PARALLELISM", 1),

    KEY_ROTATION_GRACE_MINUTES: optionalInt("KEY_ROTATION_GRACE_MINUTES", 15),

    RATE_LIMIT_GLOBAL: optionalInt("RATE_LIMIT_GLOBAL", 1000),
    RATE_LIMIT_BURST: optionalInt("RATE_LIMIT_BURST", 50),
    RATE_LIMIT_BURST_WINDOW_SECONDS: optionalInt(
        "RATE_LIMIT_BURST_WINDOW_SECONDS",
        5
    ),
    RATE_LIMIT_WARNING_THRESHOLD: optionalInt(
        "RATE_LIMIT_WARNING_THRESHOLD",
        80
    ),

    SMTP_HOST: required("SMTP_HOST"),
    SMTP_PORT: optionalInt("SMTP_PORT", 587),
    SMTP_SECURE: optionalBool("SMTP_SECURE", false),
    SMTP_USER: required("SMTP_USER"),
    SMTP_PASS: required("SMTP_PASS"),
    EMAIL_FROM: optional("EMAIL_FROM", "noreply@multitenant-api.local"),

    // BullMQ
    EMAIL_QUEUE_MAX_RETRIES: optionalInt("EMAIL_QUEUE_MAX_RETRIES", 3),
    EMAIL_QUEUE_BACKOFF_BASE_MS: optionalInt(
        "EMAIL_QUEUE_BACKOFF_BASE_MS",
        5000
    ),

    INTERNAL_API_KEY: required("INTERNAL_API_KEY"),

    // Audit
    AUDIT_PAGE_SIZE: optionalInt("AUDIT_PAGE_SIZE", 50),
} as const;
