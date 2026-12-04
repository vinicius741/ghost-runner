import { z } from 'zod';

export const MAX_TASK_CONTENT_SIZE = 500_000;

export const taskTypeSchema = z.enum(['public', 'private', 'root'], {
  message: 'Task type must be "public", "private", or "root"',
});

export const taskNameSchema = z
  .string()
  .min(1, 'Task name is required')
  .max(100, 'Task name must be 100 characters or less')
  .regex(/^[a-zA-Z0-9_-]+$/, 'Task name can only contain letters, numbers, hyphens, and underscores')
  .refine(
    (name) => !name.includes('..') && !name.includes('/') && !name.includes('\\'),
    'Task name contains invalid path traversal sequences'
  );

// Request body for POST /api/tasks/run
export const runTaskSchema = z.object({
  taskName: taskNameSchema,
});

// Request body for POST /api/record
export const recordTaskSchema = z.object({
  taskName: taskNameSchema,
  type: taskTypeSchema.optional().default('private'),
});

// Request body for POST /api/upload-task
export const uploadTaskSchema = z.object({
  taskName: taskNameSchema,
  type: z.enum(['public', 'private'], {
    message: 'Task type must be "public" or "private"',
  }),
  content: z
    .string()
    .min(1, 'Task content is required')
    .max(MAX_TASK_CONTENT_SIZE, 'Task content is too large (max 500KB)'),
});

export type RunTaskInput = z.infer<typeof runTaskSchema>;
export type RecordTaskInput = z.infer<typeof recordTaskSchema>;
export type UploadTaskInput = z.infer<typeof uploadTaskSchema>;
