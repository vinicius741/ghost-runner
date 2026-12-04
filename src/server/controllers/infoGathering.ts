import { promises as fs } from 'fs';
import type { Request, Response } from 'express';
import type { Server } from 'socket.io';
import { INFO_GATHERING_FILE } from '../config';
import { handleControllerError, getErrorMessage } from '../utils/errorHandler';

const DEFAULT_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const STORAGE_VERSION = 1;
const MAX_TASK_NAME_LENGTH = 100;
const VALID_TASK_NAME_PATTERN = /^[a-zA-Z0-9_-]+$/;

// Requires the canonical toISOString form (UTC with milliseconds), not any parseable date.
function isValidISODate(value: string): boolean {
  if (typeof value !== 'string') return false;
  const date = new Date(value);
  return !isNaN(date.getTime()) && date.toISOString() === value;
}

/**
 * The character whitelist keeps names safe for file paths (no path traversal).
 */
export function validateTaskName(taskName: unknown): string {
  if (typeof taskName !== 'string') {
    throw new Error('Task name must be a string');
  }
  if (taskName.length === 0 || taskName.length > MAX_TASK_NAME_LENGTH) {
    throw new Error(`Task name must be between 1 and ${MAX_TASK_NAME_LENGTH} characters`);
  }
  if (!VALID_TASK_NAME_PATTERN.test(taskName)) {
    throw new Error('Task name can only contain letters, numbers, hyphens, and underscores');
  }
  return taskName;
}

/**
 * Output is rendered as HTML, so every value must be escaped to prevent XSS.
 */
export function escapeHtml(unsafe: unknown): string {
  if (typeof unsafe !== 'string') {
    return String(unsafe);
  }
  return unsafe
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

export function sanitizeData(data: unknown): unknown {
  if (data === null || data === undefined) {
    return data;
  }
  if (typeof data === 'string') {
    return escapeHtml(data);
  }
  if (Array.isArray(data)) {
    return data.map(sanitizeData);
  }
  if (typeof data === 'object') {
    const sanitized: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(data)) {
      sanitized[escapeHtml(key)] = sanitizeData(value);
    }
    return sanitized;
  }
  return data;
}

/** On-disk shape of info-gathering.json. */
interface InfoGatheringData {
  version: number;
  tasks: Record<string, TaskResultEntry>;
}

export interface TaskResultEntry {
  taskName: string;
  category: string;
  displayName: string;
  data: unknown;
  lastUpdated: string;
  expiresAt?: string;
  metadata: {
    dataType: 'key-value' | 'table' | 'custom';
    renderedBy?: string;
  };
}

/** Serialises read-modify-write cycles on info-gathering.json across concurrent requests. */
class FileLock {
  private locked = false;
  private waitQueue: Array<() => void> = [];

  async acquire(): Promise<void> {
    if (!this.locked) {
      this.locked = true;
      return;
    }
    return new Promise<void>((resolve) => {
      this.waitQueue.push(resolve);
    });
  }

  release(): void {
    if (this.waitQueue.length > 0) {
      const nextResolve = this.waitQueue.shift();
      if (nextResolve) nextResolve();
    } else {
      this.locked = false;
    }
  }
}

const fileLock = new FileLock();

function cleanupExpiredTasks(tasks: Record<string, TaskResultEntry>): Record<string, TaskResultEntry> {
  const now = Date.now();
  const cleaned: Record<string, TaskResultEntry> = {};

  for (const [key, task] of Object.entries(tasks)) {
    // Entries without a valid expiresAt never expire.
    if (!task.expiresAt || !isValidISODate(task.expiresAt)) {
      cleaned[key] = task;
      continue;
    }

    const expiryDate = new Date(task.expiresAt).getTime();
    if (expiryDate > now) {
      cleaned[key] = task;
    }
  }

  return cleaned;
}

async function readInfoGatheringFile(): Promise<InfoGatheringData> {
  try {
    const content = await fs.readFile(INFO_GATHERING_FILE, 'utf-8');
    const data = JSON.parse(content) as InfoGatheringData;
    if (typeof data.version !== 'number') {
      data.version = STORAGE_VERSION;
    }
    if (typeof data.tasks !== 'object') {
      data.tasks = {};
    }
    return data;
  } catch (error) {
    // File doesn't exist yet - return empty structure (normal on first run)
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
      return { version: STORAGE_VERSION, tasks: {} };
    }
    console.error('Error reading info-gathering file:', error);
    return { version: STORAGE_VERSION, tasks: {} };
  }
}

async function writeInfoGatheringFile(data: InfoGatheringData): Promise<void> {
  await fileLock.acquire();
  try {
    await fs.writeFile(INFO_GATHERING_FILE, JSON.stringify(data, null, 2), 'utf-8');
  } finally {
    fileLock.release();
  }
}

export async function storeInfoGatheringResult(
  taskName: string,
  data: unknown,
  metadata: { category?: string; displayName?: string; dataType?: string; ttl?: number; renderedBy?: string },
  io?: Server
): Promise<TaskResultEntry> {
  const validatedTaskName = validateTaskName(taskName);

  const fileData = await readInfoGatheringFile();

  // Clean up expired entries before writing new data
  fileData.tasks = cleanupExpiredTasks(fileData.tasks);

  const ttl = metadata.ttl ?? DEFAULT_TTL_MS;
  const now = new Date();
  const expiresAt = new Date(now.getTime() + ttl).toISOString();

  const sanitizedData = sanitizeData(data);
  const sanitizedCategory = escapeHtml(metadata.category || 'Uncategorized');
  const sanitizedDisplayName = escapeHtml(metadata.displayName || validatedTaskName);

  const entry: TaskResultEntry = {
    taskName: validatedTaskName,
    category: sanitizedCategory,
    displayName: sanitizedDisplayName,
    data: sanitizedData,
    lastUpdated: now.toISOString(),
    expiresAt,
    metadata: {
      dataType: (metadata.dataType as 'key-value' | 'table' | 'custom') || 'key-value',
      renderedBy: metadata.renderedBy
    }
  };

  fileData.tasks[validatedTaskName] = entry;
  await writeInfoGatheringFile(fileData);

  if (io) {
    io.emit('info-data-updated', { result: entry });
  }

  return entry;
}

export const getInfoGatheringData = async (req: Request, res: Response): Promise<void> => {
  try {
    const data = await readInfoGatheringFile();
    const now = Date.now();

    const activeResults = Object.values(data.tasks).filter(
      (task) => !task.expiresAt || !isValidISODate(task.expiresAt) || new Date(task.expiresAt).getTime() > now
    );

    res.json({ results: activeResults });
  } catch (error) {
    handleControllerError(error, res, 'Error getting info-gathering data');
  }
};

export const clearTaskResult = async (req: Request, res: Response): Promise<void> => {
  try {
    const { taskName } = req.params;

    const validatedTaskName = validateTaskName(taskName);

    const data = await readInfoGatheringFile();

    if (data.tasks[validatedTaskName]) {
      delete data.tasks[validatedTaskName];
      await writeInfoGatheringFile(data);

      const io = req.app.get('io') as Server;
      io.emit('info-gathering-result-cleared', { taskName: validatedTaskName });

      res.json({ success: true });
    } else {
      res.status(404).json({ error: 'Task result not found.' });
    }
  } catch (error) {
    console.error('Error clearing task result:', error);
    res.status(400).json({ error: `Failed to clear task result: ${getErrorMessage(error)}` });
  }
};

export const clearAllResults = async (req: Request, res: Response): Promise<void> => {
  try {
    await writeInfoGatheringFile({ version: STORAGE_VERSION, tasks: {} });

    const io = req.app.get('io') as Server;
    io.emit('info-gathering-all-cleared');

    res.json({ success: true });
  } catch (error) {
    handleControllerError(error, res, 'Error clearing all results');
  }
};
