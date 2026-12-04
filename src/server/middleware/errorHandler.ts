import { Request, Response, NextFunction } from 'express';
import { ZodError } from 'zod';
import { AppError, isAppError } from '../errors/AppError';
import { ErrorCode } from '../errors/errorCodes';
import { logger } from '../utils/logger';

interface ErrorResponse {
  error: string;
  code?: string;
  details?: Array<{
    path: string;
    message: string;
  }>;
  stack?: string;
}

function formatZodError(error: ZodError): ErrorResponse {
  return {
    error: 'Validation failed',
    code: ErrorCode.VALIDATION_ERROR,
    details: error.issues.map((err) => ({
      path: err.path.join('.'),
      message: err.message,
    })),
  };
}

function normalizeError(error: unknown): AppError {
  if (isAppError(error)) {
    return error;
  }

  if (error instanceof ZodError) {
    return new AppError(
      'Validation failed',
      ErrorCode.VALIDATION_ERROR,
      400,
      { zodErrors: error.issues }
    );
  }

  if (error instanceof Error) {
    return new AppError(
      error.message,
      ErrorCode.INTERNAL_ERROR,
      500,
      { originalError: error.name },
      false // Not operational - programming error
    );
  }

  return new AppError(
    'An unexpected error occurred',
    ErrorCode.INTERNAL_ERROR,
    500,
    { rawError: String(error) },
    false
  );
}

// Must be registered last in the middleware chain.
export function errorHandler(
  err: unknown,
  req: Request,
  res: Response,
  _next: NextFunction
): void {
  const appError = normalizeError(err);

  // Operational errors are expected, so they log as warnings; anything else is a bug and gets the stack.
  if (appError.isOperational) {
    logger.warn('Operational error', {
      code: appError.code,
      message: appError.message,
      path: req.path,
      method: req.method,
      context: appError.context,
    });
  } else {
    logger.error('Unexpected error', {
      code: appError.code,
      message: appError.message,
      path: req.path,
      method: req.method,
      context: appError.context,
      stack: err instanceof Error ? err.stack : undefined,
    });
  }

  const response: ErrorResponse = {
    error: appError.message,
    code: appError.code,
  };

  if (err instanceof ZodError) {
    response.details = formatZodError(err).details;
  }

  if (process.env.NODE_ENV === 'development' && err instanceof Error) {
    response.stack = err.stack;
  }

  res.status(appError.statusCode).json(response);
}

export function notFoundHandler(
  req: Request,
  res: Response,
  _next: NextFunction
): void {
  res.status(404).json({
    error: `Route ${req.method} ${req.path} not found`,
    code: ErrorCode.NOT_FOUND,
  });
}
