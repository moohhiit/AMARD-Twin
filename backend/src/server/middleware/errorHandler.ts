import type { Request, Response, NextFunction } from "express";
import logger from "../utils/logger";

export interface ApiError extends Error {
  statusCode?: number;
  code?: string;
}

export function errorHandler(
  err: ApiError,
  _req: Request,
  res: Response,
  _next: NextFunction
): void {
  const statusCode = err.statusCode || 500;
  const code = err.code || "INTERNAL_ERROR";
  logger.error({ err, statusCode, code }, "Request error");

  const messages: Record<number, string> = {
    400: "The request is invalid. Check the details and try again.",
    401: "You need to sign in to continue.",
    403: "You do not have permission to do that.",
    404: "The requested resource was not found.",
    409: "That change conflicts with existing data. Please try again.",
    429: "Too many requests. Please try again in a minute.",
  };
  res.status(statusCode).json({
    success: false,
    error: messages[statusCode] ?? "Something went wrong. Please try again.",
  });
}

export function notFoundHandler(_req: Request, res: Response): void {
  res.status(404).json({ success: false, error: "The requested page was not found." });
}
