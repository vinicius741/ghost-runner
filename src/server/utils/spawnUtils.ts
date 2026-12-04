import path from 'path';

// ASAR archives are read-only and cannot be a spawn cwd (Electron packaging), so use their parent directory.
export function resolveSpawnCwd(cwd: string): string {
  return cwd.endsWith('.asar') ? path.dirname(cwd) : cwd;
}
