import { useCallback, useEffect, useRef, useState } from 'react';
import type { SubtaskDetailsRecord, UpdateSubtaskInput } from '../../../shared/tasks';
import { ConfirmDialog } from '../common/ConfirmDialog';
import { DatePickerPopover } from '../common/DatePickerPopover';
import { ErrorBanner, LoadingSkeleton } from '../common/AsyncState';
import {
  formatCompletedTimestamp,
  getPriorityBadgeClasses,
  getPriorityLabel,
  getStatusBadgeClasses,
  getStatusLabel,
} from './task-utils';
import {
  applyMarkdownFormatting,
  type MarkdownFormatAction,
} from './task-view-helpers';

interface SubtaskDetailsPageProps {
  subtaskId: string;
  initialDetails?: SubtaskDetailsRecord | null;
  onBackToTask: (taskId: string) => void;
  onBackToList: () => void;
  onSubtaskChanged: () => void;
}

export function SubtaskDetailsPage({
  subtaskId,
  initialDetails = null,
  onBackToTask,
  onBackToList,
  onSubtaskChanged,
}: SubtaskDetailsPageProps) {
  const [details, setDetails] = useState<SubtaskDetailsRecord | null>(initialDetails);
  const [loading, setLoading] = useState(!initialDetails);
  const [error, setError] = useState<string | null>(null);

  const [title, setTitle] = useState(initialDetails?.subtask.title ?? '');
  const [description, setDescription] = useState(
    initialDetails?.subtask.description ?? ''
  );
  const [dueDate, setDueDate] = useState<string | null>(
    initialDetails?.subtask.dueDate ?? null
  );
  const [saving, setSaving] = useState(false);
  const [saveStatus, setSaveStatus] = useState('Saved locally');
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);

  const descRef = useRef<HTMLTextAreaElement>(null);

  const loadSubtask = useCallback(async () => {
    const api = window.twhDesk;
    if (!api) {
      setError('Subtask IPC bridge unavailable.');
      setLoading(false);
      return;
    }
    try {
      setError(null);
      const fetched = await api.getSubtask(subtaskId);
      if (!fetched) {
        setError('Subtask could not be found.');
      } else {
        setDetails(fetched);
        setTitle(fetched.subtask.title);
        setDescription(fetched.subtask.description);
        setDueDate(fetched.subtask.dueDate);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load subtask.');
    } finally {
      setLoading(false);
    }
  }, [subtaskId]);

  useEffect(() => {
    void loadSubtask();
  }, [loadSubtask]);

  const persistUpdate = useCallback(
    async (patch: UpdateSubtaskInput) => {
      const api = window.twhDesk;
      if (!api || !details) return;
      setSaving(true);
      setSaveStatus('Saving...');
      try {
        const updated = await api.updateSubtask(details.subtask.id, patch);
        setDetails((prev) => (prev ? { ...prev, subtask: updated } : prev));
        setSaveStatus('Saved just now');
        onSubtaskChanged();
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to update subtask.');
        setSaveStatus('Save failed');
      } finally {
        setSaving(false);
      }
    },
    [details, onSubtaskChanged]
  );

  const handleToggleCompleted = async () => {
    const api = window.twhDesk;
    if (!api || !details) return;
    setSaving(true);
    try {
      const updated = await api.toggleSubtask(details.subtask.id);
      setDetails((prev) => (prev ? { ...prev, subtask: updated } : prev));
      setSaveStatus('Saved just now');
      onSubtaskChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to toggle subtask.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    const api = window.twhDesk;
    if (!api || !details) return;
    const parentId = details.parentTask.id;
    await api.deleteSubtask(details.subtask.id);
    setConfirmDeleteOpen(false);
    onSubtaskChanged();
    onBackToTask(parentId);
  };

  const applyFormat = (action: MarkdownFormatAction) => {
    const el = descRef.current;
    const start = el?.selectionStart ?? description.length;
    const end = el?.selectionEnd ?? description.length;
    const { nextValue, nextStart, nextEnd } = applyMarkdownFormatting(
      description,
      start,
      end,
      action
    );
    setDescription(nextValue);
    requestAnimationFrame(() => {
      el?.focus();
      el?.setSelectionRange(nextStart, nextEnd);
    });
  };

  if (loading) {
    return (
      <div className="col-span-12">
        <LoadingSkeleton rows={4} label="Loading subtask details..." />
      </div>
    );
  }

  if (!details) {
    return (
      <div className="col-span-12 flex flex-col gap-gutter-md">
        <ErrorBanner
          message={error ?? 'Subtask not found.'}
          onRetry={() => void loadSubtask()}
        />
        <div>
          <button
            type="button"
            onClick={onBackToList}
            className="twh-btn twh-btn-secondary"
          >
            <span className="material-symbols-outlined text-base" aria-hidden="true">
              arrow_back
            </span>
            Back to My Tasks
          </button>
        </div>
      </div>
    );
  }

  const { subtask, parentTask } = details;

  return (
    <div className="col-span-12 flex flex-col gap-gutter-lg animate-page-enter">
      {/* Top Breadcrumb & Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-gutter-md border-b border-outline-variant pb-gutter-md">
        <div className="flex flex-wrap items-center gap-gutter-md">
          <button
            type="button"
            onClick={() => onBackToTask(parentTask.id)}
            className="twh-btn twh-btn-secondary"
          >
            <span
              className="material-symbols-outlined text-base text-secondary"
              aria-hidden="true"
            >
              arrow_back
            </span>
            <span>Back to Parent Task</span>
          </button>

          <nav
            aria-label="Subtask Breadcrumb"
            className="flex items-center gap-1.5 font-body text-body-sm text-on-surface-variant"
          >
            <button
              type="button"
              onClick={onBackToList}
              className="hover:text-on-surface hover:underline"
            >
              My Tasks
            </button>
            <span className="material-symbols-outlined text-sm" aria-hidden="true">
              chevron_right
            </span>
            <button
              type="button"
              onClick={() => onBackToTask(parentTask.id)}
              className="hover:text-on-surface hover:underline max-w-[220px] truncate"
            >
              {parentTask.title}
            </button>
            <span className="material-symbols-outlined text-sm" aria-hidden="true">
              chevron_right
            </span>
            <span className="rounded bg-surface-container-high px-1.5 py-0.5 font-mono text-mono-sm text-secondary">
              SUB-{subtask.id.slice(0, 4).toUpperCase()}
            </span>
          </nav>
        </div>

        <div className="flex flex-wrap items-center gap-gutter-sm">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-outline-variant bg-surface-container px-2.5 py-1 font-mono text-mono-sm text-success">
            <span className="material-symbols-outlined text-sm" aria-hidden="true">
              {saving ? 'sync' : 'cloud_done'}
            </span>
            <span>{saveStatus}</span>
          </span>

          <button
            type="button"
            onClick={() => void handleToggleCompleted()}
            className={`twh-btn ${
              subtask.isCompleted
                ? 'twh-btn-secondary border-success/50 text-success'
                : 'twh-btn-primary'
            }`}
          >
            <span className="material-symbols-outlined text-base" aria-hidden="true">
              {subtask.isCompleted ? 'replay' : 'check_circle'}
            </span>
            <span>{subtask.isCompleted ? 'Reopen Subtask' : 'Mark Completed'}</span>
          </button>

          <button
            type="button"
            onClick={() => setConfirmDeleteOpen(true)}
            className="twh-btn twh-btn-danger"
          >
            <span className="material-symbols-outlined text-base" aria-hidden="true">
              delete
            </span>
            <span>Delete</span>
          </button>
        </div>
      </div>

      {error && <ErrorBanner message={error} onRetry={() => void loadSubtask()} />}

      {/* Editable Title */}
      <input
        type="text"
        aria-label="Subtask title"
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        onBlur={() => {
          const trimmed = title.trim();
          if (trimmed && trimmed !== subtask.title) {
            void persistUpdate({ title: trimmed });
          }
        }}
        className="w-full rounded-md border border-transparent bg-transparent px-2 py-1 font-headline text-headline-lg text-on-surface hover:border-outline-variant focus:border-primary focus:bg-surface-container focus:outline-none focus:ring-1 focus:ring-primary"
      />

      <div className="grid grid-cols-12 gap-section items-start">
        <div className="col-span-12 lg:col-span-8 flex flex-col gap-gutter-lg">
          <section className="rounded-lg border border-outline-variant bg-surface-container p-gutter-xl flex flex-col gap-gutter-md">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-outline-variant pb-gutter-sm">
              <div className="flex items-center gap-2">
                <span
                  className="material-symbols-outlined text-lg text-secondary"
                  aria-hidden="true"
                >
                  subject
                </span>
                <h2 className="font-headline text-title-lg text-on-surface">
                  Subtask Notes &amp; Details
                </h2>
              </div>

              <div
                className="flex items-center gap-1 rounded-md border border-outline-variant bg-surface-container-low p-1"
                role="toolbar"
                aria-label="Subtask markdown formatting"
              >
                {(
                  [
                    { act: 'bold', icon: 'format_bold', tip: 'Bold' },
                    { act: 'italic', icon: 'format_italic', tip: 'Italic' },
                    { act: 'bullet', icon: 'format_list_bulleted', tip: 'Bullet List' },
                    { act: 'checklist', icon: 'checklist', tip: 'Checklist' },
                    { act: 'code', icon: 'code', tip: 'Inline Code' },
                    { act: 'link', icon: 'link', tip: 'Insert Link' },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.act}
                    type="button"
                    data-tooltip={item.tip}
                    onClick={() => applyFormat(item.act)}
                    className="inline-flex h-7 w-7 items-center justify-center rounded text-on-surface-variant hover:bg-surface-container-high hover:text-on-surface"
                  >
                    <span className="material-symbols-outlined text-base" aria-hidden="true">
                      {item.icon}
                    </span>
                  </button>
                ))}
              </div>
            </div>

            <textarea
              ref={descRef}
              rows={8}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Add execution steps, verification notes, or Markdown context..."
              className="w-full rounded-md border border-outline-variant bg-surface-container-low p-gutter-md font-body text-body-md text-on-surface placeholder:text-on-surface-variant focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
            />

            <div className="flex items-center justify-end gap-gutter-sm">
              <button
                type="button"
                disabled={saving}
                onClick={() => {
                  const trimmed = title.trim();
                  if (!trimmed) {
                    setError('Subtask title cannot be empty.');
                    return;
                  }
                  void persistUpdate({
                    title: trimmed,
                    description,
                    dueDate,
                  });
                }}
                className="twh-btn twh-btn-primary"
              >
                <span className="material-symbols-outlined text-base" aria-hidden="true">
                  save
                </span>
                <span>{saving ? 'Saving...' : 'Save Subtask'}</span>
              </button>
            </div>
          </section>
        </div>

        <aside className="col-span-12 lg:col-span-4 flex flex-col gap-gutter-lg">
          <section className="rounded-lg border border-outline-variant bg-surface-container p-gutter-xl flex flex-col gap-gutter-md">
            <div className="flex items-center gap-2 border-b border-outline-variant pb-gutter-sm">
              <span
                className="material-symbols-outlined text-lg text-secondary"
                aria-hidden="true"
              >
                tune
              </span>
              <h2 className="font-headline text-title-lg text-on-surface">
                Subtask Properties
              </h2>
            </div>

            <div className="flex flex-col gap-1">
              <span className="font-label text-label-sm text-on-surface-variant">
                Completion State
              </span>
              <div className="flex items-center gap-2">
                <span
                  className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 font-label text-label-sm ${
                    subtask.isCompleted ? 'status-done' : 'status-todo'
                  }`}
                >
                  {subtask.isCompleted ? 'Completed' : 'Open'}
                </span>
                {subtask.completedAt && (
                  <span className="font-mono text-mono-sm text-on-surface-variant">
                    {formatCompletedTimestamp(subtask.completedAt)}
                  </span>
                )}
              </div>
            </div>

            <div className="flex flex-col gap-1">
              <span className="font-label text-label-sm text-on-surface-variant">
                Due Date
              </span>
              <DatePickerPopover
                value={dueDate}
                fullWidth
                placeholder="No due date"
                onChange={(next) => {
                  setDueDate(next);
                  void persistUpdate({ dueDate: next });
                }}
              />
            </div>

            <div className="border-t border-outline-variant pt-gutter-md flex flex-col gap-2">
              <span className="font-label text-label-sm text-on-surface-variant">
                Parent Task
              </span>
              <button
                type="button"
                onClick={() => onBackToTask(parentTask.id)}
                className="rounded-lg border border-outline-variant bg-surface-container-low p-3 text-left hover:border-secondary/50 hover:bg-surface-container-high transition-colors"
              >
                <div className="font-title text-title-md text-on-surface truncate">
                  {parentTask.title}
                </div>
                <div className="mt-2 flex items-center gap-2">
                  <span
                    className={`rounded-full border px-2 py-0.5 font-label text-label-sm ${getStatusBadgeClasses(
                      parentTask.status
                    )}`}
                  >
                    {getStatusLabel(parentTask.status)}
                  </span>
                  <span
                    className={`rounded-full border px-2 py-0.5 font-label text-label-sm ${getPriorityBadgeClasses(
                      parentTask.priority
                    )}`}
                  >
                    {getPriorityLabel(parentTask.priority)}
                  </span>
                </div>
              </button>
            </div>
          </section>
        </aside>
      </div>

      <ConfirmDialog
        open={confirmDeleteOpen}
        title="Delete Subtask"
        message={`Delete "${subtask.title}"? This action cannot be undone.`}
        confirmLabel="Delete Subtask"
        onConfirm={() => void handleDelete()}
        onCancel={() => setConfirmDeleteOpen(false)}
      />
    </div>
  );
}
