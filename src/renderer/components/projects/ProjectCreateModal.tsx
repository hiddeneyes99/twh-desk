import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import type {
  CreateProjectInput,
  ProjectIconType,
  ProjectProgressMode,
  ProjectRecord,
  ProjectStatus,
  UpdateProjectInput,
} from '../../../shared/projects';
import type { TaskPriority } from '../../../shared/tasks';
import { CustomDropdown, type DropdownOption } from '../common/CustomDropdown';
import { DatePickerPopover } from '../common/DatePickerPopover';
import { IconCoverPicker } from './IconCoverPicker';

interface ProjectCreateModalProps {
  open: boolean;
  initialProject?: ProjectRecord | null;
  onClose: () => void;
  onCreate: (input: CreateProjectInput) => Promise<ProjectRecord | void>;
  onUpdate?: (
    id: string,
    input: UpdateProjectInput
  ) => Promise<ProjectRecord | void>;
  onUploadAsset?: (
    projectId: string,
    kind: 'icon' | 'cover'
  ) => Promise<ProjectRecord | null>;
}

const STATUS_OPTIONS: readonly DropdownOption<ProjectStatus>[] = [
  { value: 'planned', label: 'Planned', dotColor: '#929BB0' },
  { value: 'active', label: 'Active', dotColor: '#36C5F0' },
  { value: 'on_hold', label: 'On Hold', dotColor: '#FBBF24' },
  { value: 'completed', label: 'Completed', dotColor: '#34D399' },
  { value: 'archived', label: 'Archived', dotColor: '#64748B' },
];

const PRIORITY_OPTIONS: readonly DropdownOption<TaskPriority>[] = [
  { value: 'urgent', label: 'Urgent', dotColor: '#F87171' },
  { value: 'high', label: 'High', dotColor: '#FB923C' },
  { value: 'medium', label: 'Medium', dotColor: '#FBBF24' },
  { value: 'low', label: 'Low', dotColor: '#34D399' },
  { value: 'none', label: 'None', dotColor: '#929BB0' },
];

const PROGRESS_MODE_OPTIONS: readonly DropdownOption<ProjectProgressMode>[] = [
  { value: 'tasks', label: 'Auto (Linked Tasks)', icon: 'check_circle' },
  { value: 'milestones', label: 'Auto (Milestones)', icon: 'flag' },
  { value: 'manual', label: 'Manual Percentage', icon: 'tune' },
];

export function ProjectCreateModal({
  open,
  initialProject = null,
  onClose,
  onCreate,
  onUpdate,
  onUploadAsset,
}: ProjectCreateModalProps) {
  const isEdit = Boolean(initialProject);

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [status, setStatus] = useState<ProjectStatus>('active');
  const [priority, setPriority] = useState<TaskPriority>('medium');
  const [progressMode, setProgressMode] = useState<ProjectProgressMode>('tasks');
  const [manualProgress, setManualProgress] = useState(0);
  const [startDate, setStartDate] = useState<string | null>(null);
  const [targetDate, setTargetDate] = useState<string | null>(null);
  const [iconType, setIconType] = useState<ProjectIconType>('emoji');
  const [iconValue, setIconValue] = useState('📁');
  const [coverImagePath, setCoverImagePath] = useState<string | null>(
    'preset:cyber-violet'
  );
  const [submitting, setSubmitting] = useState(false);
  const [uploadingKind, setUploadingKind] = useState<'icon' | 'cover' | null>(
    null
  );
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    if (initialProject) {
      setName(initialProject.name);
      setDescription(initialProject.description);
      setStatus(initialProject.status);
      setPriority(initialProject.priority);
      setProgressMode(initialProject.progressMode);
      setManualProgress(initialProject.manualProgress);
      setStartDate(initialProject.startDate);
      setTargetDate(initialProject.targetDate);
      setIconType(initialProject.iconType);
      setIconValue(initialProject.iconValue);
      setCoverImagePath(initialProject.coverImagePath);
    } else {
      setName('');
      setDescription('');
      setStatus('active');
      setPriority('medium');
      setProgressMode('tasks');
      setManualProgress(0);
      setStartDate(null);
      setTargetDate(null);
      setIconType('emoji');
      setIconValue('📁');
      setCoverImagePath('preset:cyber-violet');
    }
    setError(null);
  }, [initialProject, open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !submitting) {
        event.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose, open, submitting]);

  if (!open) return null;

  const handleUploadAsset = async (kind: 'icon' | 'cover') => {
    if (!initialProject || !onUploadAsset) return;
    setError(null);
    setUploadingKind(kind);
    try {
      const updated = await onUploadAsset(initialProject.id, kind);
      if (updated) {
        setIconType(updated.iconType);
        setIconValue(updated.iconValue);
        setCoverImagePath(updated.coverImagePath);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to upload image.');
    } finally {
      setUploadingKind(null);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      setError('Project name is required.');
      return;
    }

    setError(null);
    setSubmitting(true);
    try {
      const payload = {
        name: trimmed,
        description: description.trim(),
        status,
        priority,
        iconType,
        iconValue,
        coverImagePath,
        progressMode,
        manualProgress: Math.max(0, Math.min(100, Math.round(manualProgress))),
        startDate,
        targetDate,
      };

      if (isEdit && initialProject && onUpdate) {
        await onUpdate(initialProject.id, payload);
      } else {
        await onCreate(payload);
      }
      onClose();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : `Failed to ${isEdit ? 'update' : 'create'} project.`
      );
    } finally {
      setSubmitting(false);
    }
  };

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="project-modal-title"
      className="fixed inset-0 z-[65] flex items-center justify-center bg-surface/80 backdrop-blur-sm p-4 overflow-y-auto"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !submitting) {
          onClose();
        }
      }}
    >
      <div className="animate-modal-enter w-full max-w-2xl rounded-lg border border-outline bg-surface-container p-gutter-xl shadow-2xl my-auto">
        <header className="flex items-center justify-between gap-3 mb-4">
          <div className="flex items-center gap-2">
            <span
              className="material-symbols-outlined text-xl text-secondary"
              aria-hidden="true"
            >
              {isEdit ? 'edit_square' : 'create_new_folder'}
            </span>
            <h2
              id="project-modal-title"
              className="font-headline text-headline-md text-on-surface"
            >
              {isEdit ? 'Edit Project' : 'New Project'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="twh-btn-icon h-8 w-8"
          >
            <span className="material-symbols-outlined text-base" aria-hidden="true">
              close
            </span>
          </button>
        </header>

        <form onSubmit={handleSubmit} className="flex flex-col gap-gutter-md">
          {error && (
            <div
              role="alert"
              className="rounded-md border border-error/40 bg-error/15 px-3 py-2 font-body text-body-sm text-error"
            >
              {error}
            </div>
          )}

          <label className="flex flex-col gap-1.5">
            <span className="font-label text-label-lg text-on-surface">
              Project Name *
            </span>
            <input
              type="text"
              autoFocus
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. TWH Desk 4.0 Release"
              className="w-full rounded-md border border-outline-variant bg-surface-container-low px-3 py-2 font-body text-body-md text-on-surface placeholder:text-on-surface-variant focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
            />
          </label>

          <label className="flex flex-col gap-1.5">
            <span className="font-label text-label-lg text-on-surface">
              Description
            </span>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Goals, scope, or key deliverables..."
              className="w-full rounded-md border border-outline-variant bg-surface-container-low px-3 py-2 font-body text-body-sm text-on-surface placeholder:text-on-surface-variant focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
            />
          </label>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-gutter-md">
            <div className="flex flex-col gap-1.5">
              <span className="font-label text-label-sm text-on-surface-variant">
                Status
              </span>
              <CustomDropdown
                value={status}
                options={STATUS_OPTIONS}
                onChange={setStatus}
                ariaLabel="Project status"
                fullWidth
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <span className="font-label text-label-sm text-on-surface-variant">
                Priority
              </span>
              <CustomDropdown
                value={priority}
                options={PRIORITY_OPTIONS}
                onChange={setPriority}
                ariaLabel="Project priority"
                fullWidth
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <span className="font-label text-label-sm text-on-surface-variant">
                Progress Mode
              </span>
              <CustomDropdown
                value={progressMode}
                options={PROGRESS_MODE_OPTIONS}
                onChange={setProgressMode}
                ariaLabel="Progress calculation mode"
                fullWidth
              />
            </div>
          </div>

          {progressMode === 'manual' && (
            <div className="flex items-center gap-4 rounded-md border border-outline-variant bg-surface-container-low px-3 py-2.5">
              <span className="font-label text-label-sm text-on-surface-variant shrink-0">
                Manual Progress
              </span>
              <input
                type="range"
                min={0}
                max={100}
                value={manualProgress}
                onChange={(e) => setManualProgress(Number(e.target.value))}
                className="flex-1 accent-primary cursor-pointer"
              />
              <span className="font-mono text-mono-sm text-tertiary tabular-nums w-10 text-right">
                {manualProgress}%
              </span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
            <div className="flex flex-col gap-1.5">
              <span className="font-label text-label-sm text-on-surface-variant">
                Start Date
              </span>
              <DatePickerPopover
                value={startDate}
                onChange={setStartDate}
                placeholder="No start date"
                ariaLabel="Project start date"
                fullWidth
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <span className="font-label text-label-sm text-on-surface-variant">
                Target Date
              </span>
              <DatePickerPopover
                value={targetDate}
                onChange={setTargetDate}
                placeholder="No target date"
                ariaLabel="Project target date"
                fullWidth
              />
            </div>
          </div>

          <IconCoverPicker
            projectId={initialProject?.id}
            iconType={iconType}
            iconValue={iconValue}
            coverImagePath={coverImagePath}
            onChangeIcon={(nextType, nextValue) => {
              setIconType(nextType);
              setIconValue(nextValue);
            }}
            onChangeCover={setCoverImagePath}
            onUploadAsset={initialProject && onUploadAsset ? handleUploadAsset : undefined}
            uploadingKind={uploadingKind}
          />

          <footer className="mt-2 flex items-center justify-end gap-gutter-sm">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="twh-btn twh-btn-secondary"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="twh-btn twh-btn-primary"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                {isEdit ? 'save' : 'add'}
              </span>
              <span>
                {submitting
                  ? isEdit
                    ? 'Saving...'
                    : 'Creating...'
                  : isEdit
                  ? 'Save Changes'
                  : 'Create Project'}
              </span>
            </button>
          </footer>
        </form>
      </div>
    </div>,
    document.body
  );
}
