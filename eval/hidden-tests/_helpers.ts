import fs from 'fs';
import os from 'os';
import path from 'path';

export const ROOT = path.resolve(__dirname, '..');

export function tmpDir(label: string): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), `gr-eval-${label}-`));
}
