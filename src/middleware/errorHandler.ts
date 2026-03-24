import { Request, Response, NextFunction } from "express";
import { AppError } from "../utils/AppError";
import { env } from "../config/env";

export function errorHandler(
    err: unknown,
    req: Request,
    res: Response,
    _next: NextFunction
): void {
    if (err instanceof AppError) {
        res.status(err.statusCode).json({
            error: {
                code: err.code,
                message: err.message,
                ...(err.details ? { details: err.details } : {}),
            },
        });
        return;
    }

    if (err instanceof Error) {
        console.error("[errorHandler] Unhandled error:", {
            name: err.name,
            message: err.message,
            stack: err.stack,
            path: req.path,
            method: req.method,
        });

        res.status(500).json({
            error: {
                code: "INTERNAL_ERROR",
                message: "An unexpected error occurred",
                // Expose details in dev only
                ...(env.NODE_ENV !== "production"
                    ? { details: { name: err.name, message: err.message } }
                    : {}),
            },
        });
        return;
    }

    console.error("[errorHandler] Non-error thrown:", err);
    res.status(500).json({
        error: {
            code: "INTERNAL_ERROR",
            message: "An unexpected error occurred",
        },
    });
}
