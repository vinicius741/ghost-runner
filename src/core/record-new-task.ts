import { spawn, ChildProcess } from 'child_process';
import path from 'path';
import fs from 'fs';
import { getProfileDir } from '../config/browserConfig';
import { APP_ROOT, TASKS_DIR, initializeRuntimeStorage } from '../config/runtimePaths';

initializeRuntimeStorage();

const args = process.argv.slice(2);
const nameArg = args.find(a => a.startsWith('--name='));
const typeArg = args.find(a => a.startsWith('--type='));

if (nameArg && typeArg) {
  const taskName = nameArg.split('=')[1];
  const taskType = typeArg.split('=')[1];

  if (!['public', 'private'].includes(taskType)) {
    console.error('Invalid type. Use public or private.');
    process.exit(1);
  }

  const targetDir = path.join(TASKS_DIR, taskType);
  if (!fs.existsSync(targetDir)) {
    fs.mkdirSync(targetDir, { recursive: true });
  }

  const targetFile = path.join(targetDir, `${taskName}.js`);

  if (fs.existsSync(targetFile)) {
    console.log(`Task ${taskName} already exists at ${targetFile}. Appending/Editing...`);
  } else {
    const templatePath = path.join(TASKS_DIR, 'public', 'template.js');
    let content = '';
    if (fs.existsSync(templatePath)) {
      content = fs.readFileSync(templatePath, 'utf8');
    } else {
      content = `module.exports = {\n  run: async (page) => {\n    // Paste code here\n  }\n};\n`;
    }
    fs.writeFileSync(targetFile, content);
    console.log(`Created new task file: ${targetFile}`);
  }
}

console.log('Starting Playwright Recorder...');
const profileDir = getProfileDir();
console.log(`Loading Profile from: ${profileDir}`);
console.log('Note: This will open a browser window. Perform your actions, then copy the code from the inspector.');

// --channel=chrome: codegen must use the same system Chrome as the bot, or the
// persistent profile can hit a version mismatch.
const playwrightArgs: string[] = [
  'codegen',
  `--viewport-size=1920,1080`,
  `--user-data-dir=${profileDir}`,
  '--channel=chrome'
];

const playwrightCli = path.join(APP_ROOT, 'node_modules', 'playwright', 'cli.js');
const command = fs.existsSync(playwrightCli) ? process.execPath : 'pnpx';
const argsForCommand = command === process.execPath ? [playwrightCli, ...playwrightArgs] : ['playwright', ...playwrightArgs];

// A packaged APP_ROOT lives inside a read-only ASAR archive, which cannot be a cwd.
const spawnCwd = APP_ROOT.endsWith('.asar') ? path.dirname(APP_ROOT) : APP_ROOT;

const child: ChildProcess = spawn(command, argsForCommand, {
  cwd: spawnCwd,
  stdio: 'inherit',
  shell: command === 'pnpx', // only the pnpx fallback is a shell command
  // Inside the packaged Electron app, process.execPath is the Electron binary;
  // ELECTRON_RUN_AS_NODE makes it run the Playwright CLI as plain Node.
  env: command === process.execPath && process.versions.electron
    ? { ...process.env, ELECTRON_RUN_AS_NODE: '1' }
    : process.env,
});

child.on('close', (code: number | null) => {
  console.log(`Recorder exited with code ${code}`);
});
