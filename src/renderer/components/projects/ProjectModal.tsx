import { useEffect, useState, type FormEvent } from 'react';
import { createPortal } from 'react-dom';
import {
  DEFAULT_COVER_SETTINGS,
  type CreateProjectInput,
  type ProjectCoverSettings,
  type ProjectIconType,
  type ProjectPriority,
  type ProjectRecord,
  type ProjectStatus,
  type UpdateProjectInput,
} from '../../../shared/projects';
import { CustomDropdown } from '../common/CustomDropdown';
import { DatePicker } from '../common/DatePicker';
import { ImageCropModal } from '../common/ImageCropModal';
import { useAppSettings } from '../../contexts/SettingsContext';
import { emitDataChanged } from '../../utils/data-sync';
import {
  ReminderFormFields,
  createDefaultReminderDraft,
  draftToCreateReminderInput,
  type ReminderDraft,
} from '../reminders/ReminderModal';
import { TargetRemindersCard } from '../reminders/TargetRemindersCard';
import { ProjectCoverBanner } from './ProjectCoverBanner';
import { ProjectIconBadge } from './ProjectIconBadge';
import {
  PROJECT_COVER_PRESETS,
  PROJECT_EMOJI_PRESETS,
  PROJECT_ICON_PRESETS,
  PROJECT_PRIORITY_OPTIONS,
  PROJECT_STATUS_OPTIONS,
  isCustomCoverImage,
} from './project-utils';

interface ProjectModalProps {
  open: boolean;
  editingProject?: ProjectRecord | null;
  defaultStatus?: ProjectStatus;
  initialFocusSection?: 'general' | 'banner';
  onClose: () => void;
  onCreate: (input: CreateProjectInput) => Promise<ProjectRecord | void>;
  onUpdate: (id: string, input: UpdateProjectInput) => Promise<void>;
}

type CoverTab = 'presets' | 'upload' | 'url';

export function ProjectModal({
  open,
  editingProject = null,
  defaultStatus = 'active',
  initialFocusSection = 'general',
  onClose,
  onCreate,
  onUpdate,
}: ProjectModalProps) {
  const { settings } = useAppSettings();
  const defaultProjectPriority: ProjectPriority =
    settings.projects.defaultPriority === 'critical'
      ? 'urgent'
      : settings.projects.defaultPriority;

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [brief, setBrief] = useState('');
  const [tagsText, setTagsText] = useState('');
  const [status, setStatus] = useState<ProjectStatus>(defaultStatus);
  const [priority, setPriority] = useState<ProjectPriority>(defaultProjectPriority);
  const [startDate, setStartDate] = useState('');
  const [targetDate, setTargetDate] = useState('');
  const [iconType, setIconType] = useState<ProjectIconType>('icon');
  const [iconValue, setIconValue] = useState('folder_special');
  const [coverImage, setCoverImage] = useState('preset:cyber-indigo');
  const [coverSettings, setCoverSettings] = useState<ProjectCoverSettings>(
    DEFAULT_COVER_SETTINGS
  );
  const [coverTab, setCoverTab] = useState<CoverTab>('presets');
  const [coverUrlInput, setCoverUrlInput] = useState('');
  const [cropTarget, setCropTarget] = useState<'banner' | 'icon' | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reminderDraft, setReminderDraft] = useState<ReminderDraft>(() =>
    createDefaultReminderDraft(30)
  );

  useEffect(() => {
    if (!open) return;
    if (editingProject) {
      setName(editingProject.name);
      setDescription(editingProject.description);
      setBrief(editingProject.brief);
      setTagsText(editingProject.tags.join(', '));
      setStatus(editingProject.status);
      setPriority(editingProject.priority);
      setStartDate(editingProject.startDate ?? '');
      setTargetDate(editingProject.targetDate ?? '');
      setIconType(editingProject.iconType);
      setIconValue(editingProject.iconValue);
      setCoverImage(editingProject.coverImage);
      setCoverSettings(editingProject.coverSettings ?? DEFAULT_COVER_SETTINGS);
      if (editingProject.coverImage.startsWith('http')) {
        setCoverTab('url');
        setCoverUrlInput(editingProject.coverImage);
      } else if (editingProject.coverImage.startsWith('twh-media://')) {
        setCoverTab('upload');
        setCoverUrlInput('');
      } else {
        setCoverTab('presets');
        setCoverUrlInput('');
      }
    } else {
      setName('');
      setDescription('');
      setBrief('');
      setTagsText('');
      setStatus(defaultStatus);
      setPriority(defaultProjectPriority);
      setStartDate('');
      setTargetDate('');
      setIconType('icon');
      setIconValue('folder_special');
      setCoverImage('preset:cyber-indigo');
      setCoverSettings(DEFAULT_COVER_SETTINGS);
      setCoverTab('presets');
      setCoverUrlInput('');
    }
    setError(null);
  }, [open, editingProject, defaultStatus, defaultProjectPriority]);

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
      setCoverTab('upload');
    }
  };

  const handleApplyCoverUrl = () => {
    const trimmed = coverUrlInput.trim();
    if (!trimmed) return;
    if (!/^https?:\/\//i.test(trimmed)) {
      setError('Banner URL must start with http:// or https://');
      return;
    }
    setError(null);
    setCoverImage(trimmed);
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
      const tags = tagsText
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean);

      let effectiveCoverImage = coverImage;
      if (coverTab === 'url' && coverUrlInput.trim()) {
        const urlTrimmed = coverUrlInput.trim();
        if (!/^https?:\/\//i.test(urlTrimmed)) {
          setError('Banner URL must start with http:// or https://');
          setSubmitting(false);
          return;
        }
        effectiveCoverImage = urlTrimmed;
      }

      const payload = {
        name: name.trim(),
        description: description.trim(),
        brief: brief.trim(),
        tags,
        status,
        priority,
        startDate: startDate || null,
        targetDate: targetDate || null,
        iconType,
        iconValue,
        coverImage: effectiveCoverImage,
        coverSettings,
      };
      if (editingProject) {
        await onUpdate(editingProject.id, payload);
      } else {
        const created = await onCreate(payload);
        if (reminderDraft.enabled && created?.id) {
          await window.twhDesk?.createReminder(
            draftToCreateReminderInput(reminderDraft, {
              targetType: 'project',
              targetId: created.id,
              title: created.name,
            })
          );
          emitDataChanged();
        }
        setReminderDraft(createDefaultReminderDraft(30));
      }
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save project.');
    } finally {
      setSubmitting(false);
    }
  };

  const bannerFirst = initialFocusSection === 'banner';

  const bannerSection = (
    <div className="rounded-lg border border-outline-variant bg-surface-container-low p-3 flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-col">
          <span className="font-label text-label-sm text-on-surface">
            Cover Banner
          </span>
          <span className="font-mono text-[11px] text-on-surface-variant">
            Recommended: 1600 × 400 px (4:1 wide · PNG, JPG, WebP, SVG)
          </span>
        </div>

        <div className="flex items-center gap-1">
          {(
            [
              { id: 'presets', label: 'Presets' },
              { id: 'upload', label: 'Upload PC' },
              { id: 'url', label: 'Image URL' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setCoverTab(t.id)}
              className={`twh-btn h-7 px-2.5 text-xs ${
                coverTab === t.id ? 'twh-btn-primary' : 'twh-btn-secondary'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {coverTab === 'presets' && (
        <div className="flex flex-wrap gap-2">
          {PROJECT_COVER_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              title={preset.label}
              onClick={() => setCoverImage(preset.id)}
              className={`h-8 w-20 rounded-md border transition-all ${
                coverImage === preset.id
                  ? 'border-secondary ring-2 ring-secondary/50 scale-105'
                  : 'border-outline-variant opacity-80 hover:opacity-100'
              }`}
              style={{ backgroundImage: preset.gradient }}
            />
          ))}
        </div>
      )}

      {coverTab === 'upload' && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="truncate font-mono text-mono-sm text-on-surface-variant flex-1 min-w-0">
            {coverImage.startsWith('twh-media://')
              ? coverImage
              : 'Choose a banner image from your PC'}
          </span>
          <div className="flex items-center gap-1.5 shrink-0">
            {isCustomCoverImage(coverImage) && (
              <button
                type="button"
                onClick={() => setCropTarget('banner')}
                className="twh-btn twh-btn-secondary h-8 px-2.5"
              >
                <span className="material-symbols-outlined text-sm" aria-hidden="true">
                  crop
                </span>
                <span>Crop</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => void handlePickCoverImage()}
              className="twh-btn twh-btn-secondary h-8 px-3"
            >
              <span className="material-symbols-outlined text-sm" aria-hidden="true">
                upload
              </span>
              <span>Browse Image</span>
            </button>
          </div>
        </div>
      )}

      {coverTab === 'url' && (
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="url"
            value={coverUrlInput}
            onChange={(e) => setCoverUrlInput(e.target.value)}
            placeholder="https://images.unsplash.com/..."
            className="h-8 flex-1 min-w-[180px] rounded-lg border border-outline-variant bg-surface-container px-2.5 font-mono text-mono-sm text-on-surface placeholder:text-on-surface-variant focus:border-primary focus:outline-none"
          />
          <button
            type="button"
            onClick={handleApplyCoverUrl}
            className="twh-btn twh-btn-primary h-8 px-3 shrink-0"
          >
            Apply URL
          </button>
          {isCustomCoverImage(coverImage) && (
            <button
              type="button"
              onClick={() => setCropTarget('banner')}
              className="twh-btn twh-btn-secondary h-8 px-2.5 shrink-0"
            >
              <span className="material-symbols-outlined text-sm" aria-hidden="true">
                crop
              </span>
              <span>Crop</span>
            </button>
          )}
        </div>
      )}

      {!bannerFirst && (
        <div className="relative rounded-md border border-outline-variant overflow-hidden">
          <ProjectCoverBanner
            coverImage={coverImage}
            coverSettings={coverSettings}
            className="h-20"
          />
          <span className="absolute bottom-1.5 left-2.5 rounded bg-black/55 px-1.5 py-0.5 font-mono text-[10px] text-white backdrop-blur-sm">
            Live Banner Preview
          </span>
        </div>
      )}

      {/* Crop / Framing & Scrim Controls */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 border-t border-outline-variant pt-2.5">
        {isCustomCoverImage(coverImage) && (
          <>
            <label className="flex flex-col gap-1">
              <div className="flex items-center justify-between font-mono text-[11px] text-on-surface-variant">
                <span>Crop Vertical</span>
                <span>{coverSettings.posY}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                value={coverSettings.posY}
                onChange={(e) =>
                  setCoverSettings((s) => ({ ...s, posY: Number(e.target.value) }))
                }
                className="accent-primary cursor-pointer"
              />
            </label>

            <label className="flex flex-col gap-1">
              <div className="flex items-center justify-between font-mono text-[11px] text-on-surface-variant">
                <span>Zoom</span>
                <span>{coverSettings.zoom}%</span>
              </div>
              <input
                type="range"
                min={100}
                max={160}
                value={coverSettings.zoom}
                onChange={(e) =>
                  setCoverSettings((s) => ({ ...s, zoom: Number(e.target.value) }))
                }
                className="accent-primary cursor-pointer"
              />
            </label>
          </>
        )}

        <label className="flex flex-col gap-1">
          <div className="flex items-center justify-between font-mono text-[11px] text-on-surface-variant">
            <span>Dark Overlay</span>
            <span>{coverSettings.overlay}%</span>
          </div>
          <input
            type="range"
            min={0}
            max={80}
            value={coverSettings.overlay}
            onChange={(e) =>
              setCoverSettings((s) => ({ ...s, overlay: Number(e.target.value) }))
            }
            className="accent-primary cursor-pointer"
          />
        </label>
      </div>
    </div>
  );

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="project-modal-title"
      className="fixed inset-0 z-50 overflow-y-auto flex bg-black/65 backdrop-blur-sm p-3 sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="animate-modal-enter m-auto w-full max-w-2xl max-h-[calc(100vh-2rem)] rounded-xl border border-outline bg-surface-container shadow-2xl shadow-primary/25 flex flex-col overflow-hidden">
        <header className="shrink-0 flex items-center justify-between border-b border-outline-variant px-6 py-4">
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
              {bannerFirst
                ? 'Customize Project Banner & Look'
                : editingProject
                ? 'Edit Project'
                : 'Create New Project'}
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

        <form onSubmit={handleSubmit} className="flex-1 min-h-0 flex flex-col overflow-hidden">
          <div className="flex-1 min-h-0 overflow-y-auto px-6 py-4 flex flex-col gap-gutter-md">
            {/* Live Cover + Icon Preview */}
            <div className="relative shrink-0 rounded-lg border border-outline-variant overflow-hidden">
              <ProjectCoverBanner
                coverImage={coverImage}
                coverSettings={coverSettings}
                className="h-28"
              />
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

            {error && (
              <div className="rounded-md border border-error/40 bg-error/15 px-3 py-2 font-body text-body-sm text-error">
                {error}
              </div>
            )}

            {bannerFirst && bannerSection}

          <label className="flex flex-col gap-1">
            <span className="font-label text-label-sm text-on-surface-variant">
              Project Name
            </span>
            <input
              type="text"
              autoFocus={!bannerFirst}
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. TWH OSINT V2"
              className="h-9 rounded-lg border border-outline-variant bg-surface-container-low px-3 font-body text-body-sm text-on-surface placeholder:text-on-surface-variant focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
            />
          </label>

          <label className="flex flex-col gap-1">
            <span className="font-label text-label-sm text-on-surface-variant">
              Short Summary
            </span>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="One-line summary shown on project cards..."
              className="rounded-lg border border-outline-variant bg-surface-container-low px-3 py-2 font-body text-body-sm text-on-surface placeholder:text-on-surface-variant focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
            />
          </label>

          <label className="flex flex-col gap-1">
            <span className="font-label text-label-sm text-on-surface-variant">
              Project Brief / Documentation (Markdown)
            </span>
            <textarea
              rows={4}
              value={brief}
              onChange={(e) => setBrief(e.target.value)}
              placeholder="## Goals&#10;- Key objective 1&#10;- Architecture notes..."
              className="rounded-lg border border-outline-variant bg-surface-container-low px-3 py-2 font-mono text-mono-sm text-on-surface placeholder:text-on-surface-variant focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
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

          <label className="flex flex-col gap-1">
            <span className="font-label text-label-sm text-on-surface-variant">
              Tags (comma separated)
            </span>
            <input
              type="text"
              value={tagsText}
              onChange={(e) => setTagsText(e.target.value)}
              placeholder="osint, desktop, release"
              className="h-9 rounded-lg border border-outline-variant bg-surface-container-low px-3 font-body text-body-sm text-on-surface placeholder:text-on-surface-variant focus:border-primary focus:outline-none"
            />
          </label>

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
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-on-surface-variant">
                <div className="flex items-center gap-2.5 min-w-0 flex-1">
                  <ProjectIconBadge
                    iconType="image"
                    iconValue={iconValue}
                    name={name || 'Icon'}
                    size="sm"
                  />
                  <span className="truncate font-mono">
                    {iconValue || 'Custom uploaded icon'}
                  </span>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  {iconValue && (
                    <button
                      type="button"
                      onClick={() => setCropTarget('icon')}
                      className="twh-btn twh-btn-secondary h-7 px-2.5 text-xs"
                    >
                      <span className="material-symbols-outlined text-sm" aria-hidden="true">
                        crop
                      </span>
                      <span>Crop</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => void handlePickIconImage()}
                    className="twh-btn twh-btn-secondary h-7 px-2.5 text-xs"
                  >
                    Change Image
                  </button>
                </div>
              </div>
            )}
          </div>

            {!bannerFirst && bannerSection}

            {editingProject ? (
              <TargetRemindersCard
                targetType="project"
                targetId={editingProject.id}
                targetTitle={name.trim() || editingProject.name}
                compact
              />
            ) : (
              <div className="rounded-lg border border-outline-variant bg-surface-container-low p-3 flex flex-col gap-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="material-symbols-outlined text-base text-secondary" aria-hidden="true">
                      notifications_active
                    </span>
                    <span className="font-label text-label-sm text-on-surface">
                      Notification Timing
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setReminderDraft((d) => ({ ...d, enabled: !d.enabled }))
                    }
                    className={`twh-btn h-7 px-2.5 text-xs ${
                      reminderDraft.enabled ? 'twh-btn-primary' : 'twh-btn-secondary'
                    }`}
                  >
                    {reminderDraft.enabled ? 'Enabled' : '+ Set Timing'}
                  </button>
                </div>
                {reminderDraft.enabled && (
                  <ReminderFormFields
                    frequency={reminderDraft.frequency}
                    onFrequencyChange={(v) =>
                      setReminderDraft((d) => ({ ...d, frequency: v }))
                    }
                    remindDate={reminderDraft.remindDate}
                    onRemindDateChange={(v) =>
                      setReminderDraft((d) => ({ ...d, remindDate: v }))
                    }
                    remindTime={reminderDraft.remindTime}
                    onRemindTimeChange={(v) =>
                      setReminderDraft((d) => ({ ...d, remindTime: v }))
                    }
                    stopRule={reminderDraft.stopRule}
                    onStopRuleChange={(v) =>
                      setReminderDraft((d) => ({ ...d, stopRule: v }))
                    }
                    maxCount={reminderDraft.maxCount}
                    onMaxCountChange={(v) =>
                      setReminderDraft((d) => ({ ...d, maxCount: v }))
                    }
                    repeatIntervalMinutes={reminderDraft.repeatIntervalMinutes}
                    onRepeatIntervalMinutesChange={(v) =>
                      setReminderDraft((d) => ({ ...d, repeatIntervalMinutes: v }))
                    }
                    note={reminderDraft.note}
                    onNoteChange={(v) =>
                      setReminderDraft((d) => ({ ...d, note: v }))
                    }
                    targetType="project"
                  />
                )}
              </div>
            )}
          </div>

          <footer className="shrink-0 flex items-center justify-end gap-gutter-sm border-t border-outline-variant bg-surface-container px-6 py-4">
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

      <ImageCropModal
        open={cropTarget !== null}
        imageSrc={cropTarget === 'icon' ? iconValue : coverImage}
        aspectRatio={cropTarget === 'icon' ? 1 : 4}
        outputWidth={cropTarget === 'icon' ? 256 : 1600}
        outputHeight={cropTarget === 'icon' ? 256 : 400}
        title={
          cropTarget === 'icon'
            ? 'Crop Project Icon (1:1 Square)'
            : 'Crop Project Banner (1600 × 400)'
        }
        previewLabel={name.trim() || 'Untitled Project'}
        onCancel={() => setCropTarget(null)}
        onApply={(croppedUrl) => {
          if (cropTarget === 'icon') {
            setIconType('image');
            setIconValue(croppedUrl);
          } else {
            setCoverImage(croppedUrl);
            setCoverTab('upload');
            setCoverSettings((s) => ({ ...s, posY: 50, zoom: 100 }));
          }
          setCropTarget(null);
        }}
      />
    </div>,
    document.body
  );
}
