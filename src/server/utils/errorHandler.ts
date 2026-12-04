import { Response } from 'express';

// Always answers 500 with the message only; `context` is just the log prefix.
export function handleControllerError(
  error: unknown,
  res: Response,
  context?: string
): void {
  const prefix = context ? `${context}:` : 'Controller error:';
  console.error(prefix, error);

  const message = error instanceof Error ? error.message : 'Unknown error';
  res.status(500).json({ error: `Internal Server Error: ${message}` });
}

export function getErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Unknown error';
}
