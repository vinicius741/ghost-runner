import { ErrorCode, ERROR_MESSAGES } from './errorCodes';

export interface ErrorContext {
  [key: string]: unknown;
}

export class AppError extends Error {
  public readonly code: ErrorCode;

  public readonly statusCode: number;

  public readonly context?: ErrorContext;

  public readonly isOperational: boolean;

  constructor(
    message: string,
    code: ErrorCode,
    statusCode: number = 500,
    context?: ErrorContext,
    isOperational: boolean = true
  ) {
    super(message);
    this.name = 'AppError';
    this.code = code;
    this.statusCode = statusCode;
    this.context = context;
    this.isOperational = isOperational;

    // Ensure proper prototype chain for instanceof checks
    Object.setPrototypeOf(this, AppError.prototype);
  }

  toJSON(): Record<string, unknown> {
    return {
      error: this.message,
      code: this.code,
      ...(this.context && { context: this.context }),
    };
  }

  static fromCode(code: ErrorCode, context?: ErrorContext): AppError {
    const message = ERROR_MESSAGES[code];
    const statusCode = getStatusCodeForCode(code);
    return new AppError(message, code, statusCode, context);
  }

  static validation(message: string, context?: ErrorContext): AppError {
    return new AppError(message, ErrorCode.VALIDATION_ERROR, 400, context);
  }

  static notFound(resource: string, context?: ErrorContext): AppError {
    return new AppError(
      `${resource} not found`,
      ErrorCode.NOT_FOUND,
      404,
      context
    );
  }
}

function getStatusCodeForCode(code: ErrorCode): number {
  switch (code) {
    case ErrorCode.VALIDATION_ERROR:
    case ErrorCode.TASK_NAME_INVALID:
    case ErrorCode.SCHEDULE_INVALID:
    case ErrorCode.SETTINGS_INVALID:
    case ErrorCode.CRON_EXPRESSION_INVALID:
      return 400;

    case ErrorCode.UNAUTHORIZED:
      return 401;

    case ErrorCode.FORBIDDEN:
      return 403;

    case ErrorCode.NOT_FOUND:
    case ErrorCode.TASK_NOT_FOUND:
    case ErrorCode.FAILURE_NOT_FOUND:
    case ErrorCode.FILE_NOT_FOUND:
      return 404;

    default:
      return 500;
  }
}

export function isAppError(error: unknown): error is AppError {
  return error instanceof AppError;
}
