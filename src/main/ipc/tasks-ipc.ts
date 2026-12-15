import type { IpcMain } from 'electron';
import { IPC_CHANNELS } from '../../shared/ipc';
import type {
  BulkUpdateTasksPatch,
  CreateSubtaskInput,
  CreateTaskInput,
  UpdateSubtaskInput,
  UpdateTaskInput,
} from '../../shared/tasks';
import type { TaskRepository } from '../db/repositories/task-repository';
import type { EntityBus } from '../events/entity-bus';

export interface TasksIpcDeps {
  ipcMain: IpcMain;
  getTaskRepo: () => TaskRepository;
  entityBus: EntityBus;
}

export function registerTasksIpc({
  ipcMain,
  getTaskRepo,
  entityBus,
}: TasksIpcDeps): void {
  ipcMain.handle(IPC_CHANNELS.TASKS_LIST, () => getTaskRepo().list());

  ipcMain.handle(IPC_CHANNELS.TASKS_GET, (_e, id: string) =>
    getTaskRepo().getById(id)
  );

  ipcMain.handle(IPC_CHANNELS.TASKS_CREATE, async (_e, input: CreateTaskInput) => {
    const created = await getTaskRepo().create(input);
    entityBus.emitChange('tasks', 'created', created.id);
    if (created.projectId) {
      entityBus.emitChange('projects', 'updated', created.projectId);
    }
    return created;
  });

  ipcMain.handle(
    IPC_CHANNELS.TASKS_UPDATE,
    async (_e, id: string, input: UpdateTaskInput) => {
      const updated = await getTaskRepo().update(id, input);
      entityBus.emitChange('tasks', 'updated', updated.id);
      if (updated.projectId) {
        entityBus.emitChange('projects', 'updated', updated.projectId);
      }
      return updated;
    }
  );

  ipcMain.handle(IPC_CHANNELS.TASKS_COMPLETE, async (_e, id: string) => {
    const result = await getTaskRepo().completeTask(id);
    entityBus.emitChange('tasks', 'completed', result.completedTask.id);
    if (result.completedTask.projectId) {
      entityBus.emitChange('projects', 'updated', result.completedTask.projectId);
    }
    return result;
  });

  ipcMain.handle(IPC_CHANNELS.TASKS_REOPEN, async (_e, id: string) => {
    const reopened = await getTaskRepo().reopenTask(id);
    entityBus.emitChange('tasks', 'reopened', reopened.id);
    if (reopened.projectId) {
      entityBus.emitChange('projects', 'updated', reopened.projectId);
    }
    return reopened;
  });

  ipcMain.handle(IPC_CHANNELS.TASKS_DELETE, async (_e, id: string) => {
    const existing = await getTaskRepo().getById(id);
    const deleted = await getTaskRepo().delete(id);
    if (deleted) {
      entityBus.emitChange('tasks', 'deleted', id);
      if (existing?.projectId) {
        entityBus.emitChange('projects', 'updated', existing.projectId);
      }
    }
    return deleted;
  });

  ipcMain.handle(
    IPC_CHANNELS.TASKS_REORDER,
    async (_e, orderedIds: readonly string[]) => {
      await getTaskRepo().reorderTasks(orderedIds);
      entityBus.emitChange('tasks', 'updated');
    }
  );

  ipcMain.handle(
    IPC_CHANNELS.TASKS_BULK_UPDATE,
    async (_e, ids: readonly string[], patch: BulkUpdateTasksPatch) => {
      const updated = await getTaskRepo().bulkUpdate(ids, patch);
      entityBus.emitChange('tasks', 'updated');
      const projectIds = new Set(
        updated.map((t) => t.projectId).filter((pid): pid is string => Boolean(pid))
      );
      for (const pid of projectIds) {
        entityBus.emitChange('projects', 'updated', pid);
      }
      return updated;
    }
  );

  ipcMain.handle(
    IPC_CHANNELS.TASKS_BULK_DELETE,
    async (_e, ids: readonly string[]) => {
      const count = await getTaskRepo().bulkDelete(ids);
      if (count > 0) {
        entityBus.emitChange('tasks', 'deleted');
        entityBus.emitChange('projects', 'synced');
      }
      return count;
    }
  );

  ipcMain.handle(IPC_CHANNELS.SUBTASKS_GET, (_e, id: string) =>
    getTaskRepo().getSubtask(id)
  );

  ipcMain.handle(
    IPC_CHANNELS.SUBTASKS_CREATE,
    async (_e, input: CreateSubtaskInput) => {
      const sub = await getTaskRepo().addSubtask(input);
      entityBus.emitChange('tasks', 'updated', sub.taskId);
      return sub;
    }
  );

  ipcMain.handle(IPC_CHANNELS.SUBTASKS_TOGGLE, async (_e, id: string) => {
    const sub = await getTaskRepo().toggleSubtask(id);
    entityBus.emitChange('tasks', 'updated', sub.taskId);
    return sub;
  });

  ipcMain.handle(
    IPC_CHANNELS.SUBTASKS_UPDATE,
    async (_e, id: string, input: UpdateSubtaskInput) => {
      const sub = await getTaskRepo().updateSubtask(id, input);
      entityBus.emitChange('tasks', 'updated', sub.taskId);
      return sub;
    }
  );

  ipcMain.handle(IPC_CHANNELS.SUBTASKS_DELETE, async (_e, id: string) => {
    const details = await getTaskRepo().getSubtask(id);
    const deleted = await getTaskRepo().deleteSubtask(id);
    if (deleted) {
      entityBus.emitChange('tasks', 'updated', details?.parentTask.id);
    }
    return deleted;
  });
}
