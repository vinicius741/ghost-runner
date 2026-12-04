import * as fs from 'fs/promises';
import path from 'path';
import { TASKS_DIR, BUNDLED_TASKS_DIR, getTaskRoots } from '../config';

export type TaskType = 'public' | 'private' | 'root';

export interface Task {
  /** Task name (filename without .js extension) */
  name: string;
  /** Task type indicating directory location */
  type: TaskType;
  /** Full path to the task file */
  path: string;
}

export interface TaskWithContent extends Task {
  /** Raw file content */
  content: string;
}

export class TaskRepository {
  private readonly tasksDir: string;
  private readonly bundledTasksDir: string;
  private readonly publicDir: string;
  private readonly privateDir: string;

  constructor(tasksDir: string = TASKS_DIR, bundledTasksDir: string = BUNDLED_TASKS_DIR) {
    this.tasksDir = tasksDir;
    this.bundledTasksDir = bundledTasksDir;
    this.publicDir = path.join(tasksDir, 'public');
    this.privateDir = path.join(tasksDir, 'private');
  }

  /**
   * Later sets overwrite earlier ones, so a name resolves to private > public > root within a
   * root, and writable roots win over bundled ones (bundled is searched first).
   */
  async findAll(): Promise<Task[]> {
    const taskMap = new Map<string, Task>();
    const searchRoots = getTaskRoots(this.tasksDir, this.bundledTasksDir, 'bundled-first');

    for (const root of searchRoots) {
      const [publicTasks, privateTasks, rootTasks] = await Promise.all([
        this.getTasksFromDir('public', root),
        this.getTasksFromDir('private', root),
        this.getTasksFromRoot(root)
      ]);

      rootTasks.forEach(t => taskMap.set(t.name, t));
      privateTasks.forEach(t => taskMap.set(t.name, t));
      publicTasks.forEach(t => taskMap.set(t.name, t));
    }

    return Array.from(taskMap.values());
  }

  async findByName(name: string): Promise<Task | undefined> {
    const allTasks = await this.findAll();
    return allTasks.find(t => t.name === name);
  }

  async getTasksFromDir(dirName: 'public' | 'private', tasksRoot: string = this.tasksDir): Promise<Task[]> {
    const dirPath = path.join(tasksRoot, dirName);
    const type = dirName;

    try {
      const files = await fs.readdir(dirPath);
      return files
        .filter((f): f is string => typeof f === 'string' && f.endsWith('.js'))
        .map((f): Task => ({
          name: f.replace('.js', ''),
          type,
          path: path.join(dirPath, f)
        }));
    } catch {
      return [];
    }
  }

  async getTasksFromRoot(tasksRoot: string = this.tasksDir): Promise<Task[]> {
    try {
      const files = await fs.readdir(tasksRoot);
      return files
        .filter((f): f is string => typeof f === 'string' && f.endsWith('.js'))
        .map((f): Task => ({
          name: f.replace('.js', ''),
          type: 'root',
          path: path.join(tasksRoot, f)
        }));
    } catch {
      return [];
    }
  }

  /** Returns undefined when the task is unknown or its file cannot be read. */
  async readTask(name: string): Promise<TaskWithContent | undefined> {
    const task = await this.findByName(name);

    if (!task) {
      return undefined;
    }

    try {
      const content = await fs.readFile(task.path, 'utf-8');
      return {
        ...task,
        content
      };
    } catch (error) {
      console.error(`Error reading task file ${task.path}:`, error);
      return undefined;
    }
  }

  async exists(name: string): Promise<boolean> {
    const task = await this.findByName(name);
    return task !== undefined;
  }

  async getTaskPath(name: string): Promise<string | undefined> {
    const task = await this.findByName(name);
    return task?.path;
  }

  async saveTask(name: string, type: 'public' | 'private', content: string): Promise<Task> {
    const dirPath = type === 'public' ? this.publicDir : this.privateDir;
    const taskPath = path.join(dirPath, `${name}.js`);

    await fs.mkdir(dirPath, { recursive: true });
    await fs.writeFile(taskPath, content, 'utf-8');

    return {
      name,
      type,
      path: taskPath,
    };
  }
}

export const taskRepository = new TaskRepository();
