import { Request, Response, NextFunction } from 'express';
import { ZodSchema, ZodError } from 'zod';

interface ValidationErrorResponse {
  error: string;
  details: Array<{
    path: string;
    message: string;
  }>;
}

function formatZodErrors(error: ZodError): ValidationErrorResponse {
  const details = error.issues.map((err) => ({
    path: err.path.join('.'),
    message: err.message,
  }));

  return {
    error: 'Validation failed',
    details,
  };
}

export function validateBody<T>(schema: ZodSchema<T>) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const result = schema.safeParse(req.body);

    if (!result.success) {
      const errorResponse = formatZodErrors(result.error);
      res.status(400).json(errorResponse);
      return;
    }

    // Use the parsed output so schema defaults and transforms reach the handler.
    req.body = result.data;
    next();
  };
}

export function validateParams<T>(schema: ZodSchema<T>) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const result = schema.safeParse(req.params);

    if (!result.success) {
      const errorResponse = formatZodErrors(result.error);
      res.status(400).json(errorResponse);
      return;
    }

    req.params = result.data as Record<string, string>;
    next();
  };
}

export function validateQuery<T>(schema: ZodSchema<T>) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const result = schema.safeParse(req.query);

    if (!result.success) {
      const errorResponse = formatZodErrors(result.error);
      res.status(400).json(errorResponse);
      return;
    }

    req.query = result.data as Record<string, string | string[] | undefined>;
    next();
  };
}
