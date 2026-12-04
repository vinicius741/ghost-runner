// Tasks print markers as "[TASK_STATUS:STATUS]optional_json_data" on stdout; this is the wire format the parser reads.
import type { ParsedTaskStatus, TaskStatusData } from '../../types/task.types';
import { isValidTaskStatus } from '../../types/task.types';

export const TASK_STATUS_PREFIX = '[TASK_STATUS:';

export function parseTaskStatus(line: string): ParsedTaskStatus | null {
  const startIndex = line.indexOf(TASK_STATUS_PREFIX);

  if (startIndex === -1) {
    return null;
  }

  const endIndex = line.indexOf(']', startIndex);
  if (endIndex === -1) {
    return null;
  }

  const status = line.substring(startIndex + TASK_STATUS_PREFIX.length, endIndex);
  const jsonPart = line.substring(endIndex + 1);

  if (!isValidTaskStatus(status)) {
    return null;
  }

  try {
    const data = jsonPart ? JSON.parse(jsonPart) : {};
    return { status, data };
  } catch {
    // Malformed JSON still counts as the status; only its data is dropped.
    return { status, data: {} };
  }
}

export function parseTaskStatuses(lines: string[]): ParsedTaskStatus[] {
  const results: ParsedTaskStatus[] = [];

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;

    const parsed = parseTaskStatus(trimmed);
    if (parsed) {
      results.push(parsed);
    }
  }

  return results;
}

export function containsTaskStatus(line: string): boolean {
  return line.includes(TASK_STATUS_PREFIX);
}

export function extractStatus(line: string): string | null {
  const startIndex = line.indexOf(TASK_STATUS_PREFIX);

  if (startIndex === -1) {
    return null;
  }

  const endIndex = line.indexOf(']', startIndex);
  if (endIndex === -1) {
    return null;
  }

  const status = line.substring(startIndex + TASK_STATUS_PREFIX.length, endIndex);

  return isValidTaskStatus(status) ? status : null;
}

export function createStatusMarker(
  status: 'STARTED' | 'COMPLETED' | 'COMPLETED_WITH_DATA' | 'FAILED',
  data?: TaskStatusData
): string {
  const jsonPart = data && Object.keys(data).length > 0 ? JSON.stringify(data) : '';
  return `${TASK_STATUS_PREFIX}${status}]${jsonPart}`;
}
