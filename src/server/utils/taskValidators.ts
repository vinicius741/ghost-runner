export function isValidTaskName(taskName: string): boolean {
  // Forward slashes are NOT allowed to prevent path traversal attacks
  const validPattern = /^[a-zA-Z0-9_-]+$/;
  return (
    validPattern.test(taskName) &&
    taskName.length > 0 &&
    taskName.length < 100
  );
}

export function sanitizeTaskName(taskName: string): string {
  return taskName.replace(/[^a-zA-Z0-9_-]/g, '');
}

export function hasValidTaskNameLength(taskName: string): boolean {
  const MIN_TASK_NAME_LENGTH = 1;
  const MAX_TASK_NAME_LENGTH = 100;
  return (
    taskName.length >= MIN_TASK_NAME_LENGTH &&
    taskName.length <= MAX_TASK_NAME_LENGTH
  );
}

// Blocks traversal sequences that could escape the tasks directory, including
// encoded forms that would slip past a literal '../' check.
export function hasNoPathTraversal(taskName: string): boolean {
  const pathTraversalPatterns = [
    '../',
    '..\\',
    '%2e%2e',
    '%252e',
    '..%2f',
    '..%5c',
  ];

  const lowerName = taskName.toLowerCase();
  return !pathTraversalPatterns.some(pattern => lowerName.includes(pattern));
}

export function validateTaskName(taskName: string): {
  valid: boolean;
  error?: string;
} {
  if (!hasValidTaskNameLength(taskName)) {
    return {
      valid: false,
      error: 'Task name must be between 1 and 100 characters',
    };
  }

  if (!hasNoPathTraversal(taskName)) {
    return {
      valid: false,
      error: 'Task name contains invalid path traversal sequences',
    };
  }

  if (!isValidTaskName(taskName)) {
    return {
      valid: false,
      error: 'Task name contains invalid characters. Use only alphanumeric characters, hyphens, and underscores',
    };
  }

  return { valid: true };
}
