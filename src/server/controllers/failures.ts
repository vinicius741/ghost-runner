import type { Server } from 'socket.io';
import { failureRepository, type FailureRecord } from '../repositories/FailureRepository';

export type { FailureRecord };

/**
 * A matching failure (same task and errorType within 24 hours) has its count
 * incremented instead of a new entry being created.
 */
export async function recordFailure(
  taskName: string,
  errorType: string,
  errorMessage: string,
  errorContext: Record<string, unknown>,
  io?: Server
): Promise<FailureRecord> {
  const failure = await failureRepository.record(
    taskName,
    errorType,
    errorMessage,
    errorContext
  );

  if (io) {
    io.emit('failure-recorded', failure);
  }

  return failure;
}

export async function clearFailures(io?: Server): Promise<void> {
  await failureRepository.clear();

  if (io) {
    io.emit('failures-cleared');
  }
}

export async function dismissFailure(id: string, io?: Server): Promise<boolean> {
  const success = await failureRepository.dismiss(id);

  if (success && io) {
    io.emit('failure-dismissed', id);
  }

  return success;
}

/**
 * If all failures are dismissed, returns all records.
 */
export const getFailuresHandler = async (): Promise<{ failures: FailureRecord[] }> => {
  const failures = await failureRepository.getActive();
  return { failures };
};

export const clearFailuresHandler = async (io?: Server): Promise<{ message: string }> => {
  await clearFailures(io);
  return { message: 'All failures cleared.' };
};

export const dismissFailureHandler = async (id: string, io?: Server): Promise<{ success: boolean; message?: string }> => {
  const success = await dismissFailure(id, io);
  if (!success) {
    return { success: false, message: 'Failure not found.' };
  }
  return { success: true, message: 'Failure dismissed.' };
};
