import { useEffect, useState, type FormEvent } from 'react';
import type {
  CreateProjectInput,
  ProjectIconType,
  ProjectPriority,
  ProjectRecord,
  ProjectStatus,
  UpdateProjectInput,
} from '../../../shared/projects';
import { CustomDropdown } from '../common/CustomDropdown';
import { DatePicker } from '../common/DatePicker';
import { ProjectIconBadge } from './ProjectIconBadge';
import {
  PROJECT_COVER_PRESETS,
  PROJECT_EMOJI_PRESETS,
  PROJECT_ICON_PRESETS,
  PROJECT_PRIORITY_OPTIONS,
  PROJECT_STATUS_OPTIONS,
  getProjectCoverStyle,
} from './project-utils';

interface ProjectModalProps {
  open: boolean;
  editingProject?: ProjectRecord | null;
  defaultStatus?: ProjectStatus;
  onClose: () => void;
  onCreate: (input: CreateProjectInput) => Promise<void>;
  onUpdate: (id: string, input: UpdateProjectInput) => Promise<void>;
}

export function ProjectModal({
  open,
  editingProject = null,
  defaultStatus = 'active',
  onClose,
  onCreate,
  onUpdate,
}: ProjectModalProps) {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [status, setStatus] = useState<ProjectStatus>(defaultStatus);
  const [priority, setPriority] = useState<ProjectPriority>('medium');
  const [startDate, setStartDate] = useState('');
  const [targetDate, setTargetDate] = useState('');
  const [iconType, setIconType] = useState<ProjectIconType>('icon');
  const [iconValue, setIconValue] = useState('folder_special');
  const [coverImage, setCoverImage] = useState('preset:cyber-indigo');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    if (editingProject) {
      setName(editingProject.name);
      setDescription(editingProject.description);
      setStatus(editingProject.status);
      setPriority(editingProject.priority);
      setStartDate(editingProject.startDate ?? '');
      setTargetDate(editingProject.targetDate ?? '');
      setIconType(editingProject.iconType);
      setIconValue(editingProject.iconValue);
      setCoverImage(editingProject.coverImage);
    } else {
      setName('');
      setDescription('');
      setStatus(defaultStatus);
      setPriority('medium');
      setStartDate('');
      setTargetDate('');
      setIconType('icon');
      setIconValue('folder_special');
      setCoverImage('preset:cyber-indigo');
    }
    setError(null);
  }, [open, editingProject, defaultStatus]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const handlePickIconImage = async () => {
    const picked = await window.twhDesk?.pickProjectImage();
    if (picked) {
      setIconType('image');
      setIconValue(picked);
    }
  };

  const handlePickCoverImage = async () => {
    const picked = await window.twhDesk?.pickProjectImage();
    if (picked) {
      setCoverImage(picked);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError('Project name is required.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const payload = {
        name: name.trim(),
        description: description.trim(),
        status,
        priority,
        startDate: startDate || null,
        targetDate: targetDate || null,
        iconType,
        iconValue,
        coverImage,
      };
      if (editingProject) {
        await onUpdate(editingProject.id, payload);
      } else {
        await onCreate(payload);
      }
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save project.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="project-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-sm p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="animate-modal-enter w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-xl border border-outline bg-surface-container p-gutter-xl shadow-2xl shadow-primary/25 flex flex-col gap-gutter-md">
        <header className="flex items-center justify-between border-b border-outline-variant pb-gutter-md">
          <div className="flex items-center gap-2">
            <span
              className="material-symbols-outlined text-xl text-tertiary"
              aria-hidden="true"
            >
              {editingProject ? 'edit_square' : 'create_new_folder'}
            </span>
            <h2
              id="project-modal-title"
              className="font-headline text-headline-md text-on-surface"
            >
              {editingProject ? 'Edit Project' : 'Create New Project'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="twh-btn-icon h-8 w-8"
          >
            <span className="material-symbols-outlined text-lg" aria-hidden="true">
              close
            </span>
          </button>
        </header>

        {/* Live Cover + Icon Preview */}
        <div className="relative h-24 rounded-lg border border-outline-variant overflow-hidden">
          <div
            className="h-full w-full"
            style={getProjectCoverStyle(coverImage)}
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/55 via-transparent to-transparent" />
          <div className="absolute bottom-2.5 left-3 flex items-center gap-3">
            <ProjectIconBadge
              iconType={iconType}
              iconValue={iconValue}
              name={name || 'New Project'}
              size="md"
            />
            <span className="font-headline text-title-lg text-white drop-shadow">
              {name.trim() || 'Untitled Project'}
            </span>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col gap-gutter-md">
          {error && (
            <div className="rounded-md border border-error/40 bg-error/15 px-3 py-2 font-body text-body-sm text-error">
              {error}
            </div>
          )}

          <label className="flex flex-col gap-1">
            <span className="font-label text-label-sm text-on-surface-variant">
              Project Name
            </span>
            <input
              type="text"
              autoFocus
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. TWH OSINT V2"
              className="h-9 rounded-lg border border-outline-variant bg-surface-container-low px-3 font-body text-body-sm text-on-surface placeholder:text-on-surface-variant focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
            />
          </label>

          <label className="flex flex-col gap-1">
            <span className="font-label text-label-sm text-on-surface-variant">
              Description
            </span>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Scope, goals, and key deliverables..."
              className="rounded-lg border border-outline-variant bg-surface-container-low px-3 py-2 font-body text-body-sm text-on-surface placeholder:text-on-surface-variant focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
            />
          </label>

          <div className="grid grid-cols-2 gap-gutter-md">
            <div className="flex flex-col gap-1">
              <span className="font-label text-label-sm text-on-surface-variant">
                Status
              </span>
              <CustomDropdown
                value={status}
                options={PROJECT_STATUS_OPTIONS}
                fullWidth
                ariaLabel="Project Status"
                onChange={setStatus}
              />
            </div>

            <div className="flex flex-col gap-1">
              <span className="font-label text-label-sm text-on-surface-variant">
                Priority
              </span>
              <CustomDropdown
                value={priority}
                options={PROJECT_PRIORITY_OPTIONS}
                fullWidth
                ariaLabel="Project Priority"
                onChange={setPriority}
              />
            </div>

            <div className="flex flex-col gap-1">
              <span className="font-label text-label-sm text-on-surface-variant">
                Start Date
              </span>
              <DatePicker
                value={startDate}
                onChange={setStartDate}
                ariaLabel="Project Start Date"
              />
            </div>

            <div className="flex flex-col gap-1">
              <span className="font-label text-label-sm text-on-surface-variant">
                Target Date
              </span>
              <DatePicker
                value={targetDate}
                onChange={setTargetDate}
                ariaLabel="Project Target Date"
              />
            </div>
          </div>

          {/* Icon Customization */}
          <div className="rounded-lg border border-outline-variant bg-surface-container-low p-3 flex flex-col gap-2.5">
            <div className="flex items-center justify-between">
              <span className="font-label text-label-sm text-on-surface-variant">
                Project Icon / Emoji
              </span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => {
                    setIconType('icon');
                    if (!PROJECT_ICON_PRESETS.includes(iconValue)) {
                      setIconValue('folder_special');
                    }
                  }}
                  className={`twh-btn h-7 px-2.5 text-xs ${
                    iconType === 'icon' ? 'twh-btn-primary' : 'twh-btn-secondary'
                  }`}
                >
                  Icons
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIconType('emoji');
                    if (!PROJECT_EMOJI_PRESETS.includes(iconValue)) {
                      setIconValue('🚀');
                    }
                  }}
                  className={`twh-btn h-7 px-2.5 text-xs ${
                    iconType === 'emoji' ? 'twh-btn-primary' : 'twh-btn-secondary'
                  }`}
                >
                  Emoji
                </button>
                <button
                  type="button"
                  onClick={() => void handlePickIconImage()}
                  className={`twh-btn h-7 px-2.5 text-xs ${
                    iconType === 'image' ? 'twh-btn-primary' : 'twh-btn-secondary'
                  }`}
                >
                  Upload Image
                </button>
              </div>
            </div>

            {iconType === 'icon' ? (
              <div className="flex flex-wrap gap-1.5">
                {PROJECT_ICON_PRESETS.map((ic) => (
                  <button
                    key={ic}
                    type="button"
                    onClick={() => setIconValue(ic)}
                    className={`inline-flex h-8 w-8 items-center justify-center rounded-md border transition-colors ${
                      iconValue === ic
                        ? 'border-primary bg-primary/20 text-tertiary'
                        : 'border-outline-variant bg-surface-container text-on-surface-variant hover:bg-surface-container-high'
                    }`}
                  >
                    <span className="material-symbols-outlined text-base" aria-hidden="true">
                      {ic}
                    </span>
                  </button>
                ))}
              </div>
            ) : iconType === 'emoji' ? (
              <div className="flex flex-wrap items-center gap-1.5">
                {PROJECT_EMOJI_PRESETS.map((em) => (
                  <button
                    key={em}
                    type="button"
                    onClick={() => setIconValue(em)}
                    className={`inline-flex h-8 w-8 items-center justify-center rounded-md border text-base transition-colors ${
                      iconValue === em
                        ? 'border-primary bg-primary/20'
                        : 'border-outline-variant bg-surface-container hover:bg-surface-container-high'
                    }`}
                  >
                    {em}
                  </button>
                ))}
              </div>
            ) : (
              <div className="flex items-center justify-between gap-2 text-xs text-on-surface-variant">
                <span className="truncate font-mono">
                  {iconValue || 'Custom uploaded icon'}
                </span>
                <button
                  type="button"
                  onClick={() => void handlePickIconImage()}
                  className="twh-btn twh-btn-secondary h-7 px-2.5 text-xs"
                >
                  Change Image
                </button>
              </div>
            )}
          </div>

          {/* Cover Image Picker */}
          <div className="rounded-lg border border-outline-variant bg-surface-container-low p-3 flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <span className="font-label text-label-sm text-on-surface-variant">
                Cover Banner
              </span>
              <button
                type="button"
                onClick={() => void handlePickCoverImage()}
                className="twh-btn twh-btn-secondary h-7 px-2.5 text-xs"
              >
                <span className="material-symbols-outlined text-sm" aria-hidden="true">
                  upload
                </span>
                <span>Upload Cover</span>
              </button>
            </div>
            <div className="flex flex-wrap gap-2">
              {PROJECT_COVER_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  title={preset.label}
                  onClick={() => setCoverImage(preset.id)}
                  className={`h-8 w-16 rounded-md border transition-all ${
                    coverImage === preset.id
                      ? 'border-secondary ring-2 ring-secondary/50 scale-105'
                      : 'border-outline-variant opacity-80 hover:opacity-100'
                  }`}
                  style={{ backgroundImage: preset.gradient }}
                />
              ))}
            </div>
          </div>

          <footer className="flex items-center justify-end gap-gutter-sm border-t border-outline-variant pt-gutter-md">
            <button
              type="button"
              onClick={onClose}
              className="twh-btn twh-btn-secondary"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="twh-btn twh-btn-primary"
            >
              {submitting
                ? 'Saving...'
                : editingProject
                ? 'Save Changes'
                : 'Create Project'}
            </button>
          </footer>
        </form>
      </div>
    </div>
  );
}
