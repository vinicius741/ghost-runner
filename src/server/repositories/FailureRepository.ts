import { promises as fs } from 'fs';
import { FAILURES_FILE } from '../config';
import { FAILURE_ERROR_TYPES } from '../../../shared/types';
import type { FailureRecord, FailureErrorType } from '../../../shared/types';

export type { FailureRecord, FailureErrorType } from '../../../shared/types';

const FAILURE_DEDUPE_WINDOW_MS = 24 * 60 * 60 * 1000;

export class FailureRepository {
  private readonly filePath: string;

  constructor(filePath: string = FAILURES_FILE) {
    this.filePath = filePath;
  }

  /** Returns [] when the file does not exist yet; other read errors are rethrown. */
  async getAll(): Promise<FailureRecord[]> {
    try {
      const content = await fs.readFile(this.filePath, 'utf-8');
      const failures = JSON.parse(content) as FailureRecord[];
      return failures;
    } catch (error) {
      const errnoError = error as NodeJS.ErrnoException;
      // Normal on first run.
      if (errnoError.code === 'ENOENT') {
        return [];
      }
      console.error('Error reading failures file:', error);
      throw error;
    }
  }

  async getById(id: string): Promise<FailureRecord | undefined> {
    const failures = await this.getAll();
    return failures.find((f) => f.id === id);
  }

  async save(failures: FailureRecord[]): Promise<void> {
    await fs.writeFile(this.filePath, JSON.stringify(failures, null, 2), 'utf-8');
  }

  async clear(): Promise<void> {
    await this.save([]);
  }

  createRecord(
    taskName: string,
    errorType: string,
    errorMessage: string,
    errorContext: Record<string, unknown>
  ): FailureRecord {
    const now = new Date().toISOString();
    const id = `${taskName}-${errorType}-${Date.now()}`;

    // Unrecognised types from task output are stored as 'unknown'.
    const validatedErrorType: FailureErrorType = (FAILURE_ERROR_TYPES as readonly string[]).includes(errorType)
      ? (errorType as FailureErrorType)
      : 'unknown';

    return {
      id,
      taskName,
      errorType: validatedErrorType,
      context: {
        ...errorContext,
        errorMessage,
      },
      timestamp: now,
      count: 1,
      lastSeen: now,
      dismissed: false,
    };
  }

  /** Same task and errorType within the dedupe window bump `count` on the existing record instead of adding one. */
  async record(
    taskName: string,
    errorType: string,
    errorMessage: string,
    errorContext: Record<string, unknown>
  ): Promise<FailureRecord> {
    const failures = await this.getAll();
    const now = new Date();
    const windowStart = new Date(now.getTime() - FAILURE_DEDUPE_WINDOW_MS).toISOString();

    const existingFailure = failures.find(
      (f) =>
        f.taskName === taskName &&
        f.errorType === errorType &&
        !f.dismissed &&
        f.lastSeen >= windowStart
    );

    if (existingFailure) {
      const previousLastSeen = existingFailure.lastSeen;
      existingFailure.count += 1;
      existingFailure.lastSeen = now.toISOString();
      existingFailure.context = {
        ...existingFailure.context,
        ...errorContext,
        errorMessage,
        previousLastSeen,
      };
      await this.save(failures);
      return existingFailure;
    }

    const newFailure = this.createRecord(taskName, errorType, errorMessage, errorContext);
    failures.push(newFailure);
    await this.save(failures);

    return newFailure;
  }

  /** Returns false when no record has the given id. */
  async dismiss(id: string): Promise<boolean> {
    const failures = await this.getAll();
    const failure = failures.find((f) => f.id === id);

    if (!failure) {
      return false;
    }

    failure.dismissed = true;
    await this.save(failures);

    return true;
  }

  /**
   * Falls back to all records when every failure is dismissed, so the UI keeps showing
   * history instead of an empty state.
   */
  async getActive(): Promise<FailureRecord[]> {
    const failures = await this.getAll();
    const activeFailures = failures.filter((f) => !f.dismissed);
    return activeFailures.length > 0 ? activeFailures : failures;
  }
}

export const failureRepository = new FailureRepository();
