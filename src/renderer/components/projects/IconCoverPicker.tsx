import { useState } from 'react';
import type {
  ProjectIconType,
  ProjectProgressMode,
  ProjectStatus,
} from '../../../shared/projects';
import type { TaskPriority } from '../../../shared/tasks';

export const PRESET_EMOJIS = [
  '📁',
  '🚀',
  '⚡',
  '🛡️',
  '🧠',
  '🧩',
  '🛠️',
  '📐',
  '📡',
  '🔬',
  '🎯',
  '💎',
  '🗂️',
  '🌐',
  '🔒',
  '📊',
] as const;

export const PRESET_ICONS = [
  'rocket_launch',
  'shield',
  'terminal',
  'deployed_code',
  'hub',
  'layers',
  'architecture',
  'science',
  'bolt',
  'target',
  'folder_special',
  'analytics',
  'database',
  'palette',
  'bug_report',
  'auto_awesome',
] as const;

export interface PresetCoverOption {
  id: string;
  label: string;
  gradient: string;
}

export const PRESET_COVERS: readonly PresetCoverOption[] = [
  {
    id: 'preset:cyber-violet',
    label: 'Cyber Violet',
    gradient:
      'linear-gradient(135deg, #24174D 0%, #4C28B8 48%, #36C5F0 100%)',
  },
  {
    id: 'preset:midnight-cyan',
    label: 'Midnight Cyan',
    gradient:
      'linear-gradient(135deg, #0C1224 0%, #14375C 52%, #36C5F0 100%)',
  },
  {
    id: 'preset:aurora-emerald',
    label: 'Aurora Emerald',
    gradient:
      'linear-gradient(135deg, #0D1F2D 0%, #145348 52%, #34D399 100%)',
  },
  {
    id: 'preset:amber-ember',
    label: 'Amber Ember',
    gradient:
      'linear-gradient(135deg, #1E1633 0%, #6D28D9 45%, #FBBF24 100%)',
  },
  {
    id: 'preset:crimson-pulse',
    label: 'Crimson Pulse',
    gradient:
      'linear-gradient(135deg, #1B1026 0%, #6B1D3B 55%, #F87171 100%)',
  },
  {
    id: 'preset:deep-slate',
    label: 'Deep Slate',
    gradient:
      'linear-gradient(135deg, #0C1224 0%, #1E2C4A 55%, #2C3957 100%)',
  },
] as const;

export function resolveLocalAssetUrl(relPath: string | null | undefined): string | null {
  if (!relPath || relPath.startsWith('preset:')) return null;
  const encoded = relPath
    .replace(/\\/g, '/')
    .split('/')
    .filter(Boolean)
    .map((seg) => encodeURIComponent(seg))
    .join('/');
  return encoded ? `twh-asset://local/${encoded}` : null;
}

export function getProjectStatusMeta(status: ProjectStatus): {
  label: string;
  badgeClass: string;
  dotClass: string;
} {
  switch (status) {
    case 'planned':
      return {
        label: 'Planned',
        badgeClass: 'status-todo',
        dotClass: 'bg-on-surface-variant',
      };
    case 'active':
      return {
        label: 'Active',
        badgeClass: 'status-progress',
        dotClass: 'bg-tertiary',
      };
    case 'on_hold':
      return {
        label: 'On Hold',
        badgeClass: 'status-review',
        dotClass: 'bg-warning',
      };
    case 'completed':
      return {
        label: 'Completed',
        badgeClass: 'status-done',
        dotClass: 'bg-success',
      };
    case 'archived':
      return {
        label: 'Archived',
        badgeClass: 'prio-none',
        dotClass: 'bg-on-surface-variant/60',
      };
  }
}

export function getProjectPriorityMeta(priority: TaskPriority): {
  label: string;
  badgeClass: string;
} {
  switch (priority) {
    case 'urgent':
      return { label: 'Urgent', badgeClass: 'prio-urgent' };
    case 'high':
      return { label: 'High', badgeClass: 'prio-high' };
    case 'medium':
      return { label: 'Medium', badgeClass: 'prio-medium' };
    case 'low':
      return { label: 'Low', badgeClass: 'prio-low' };
    case 'none':
      return { label: 'None', badgeClass: 'prio-none' };
  }
}

export function getProgressModeLabel(mode: ProjectProgressMode): string {
  switch (mode) {
    case 'tasks':
      return 'Auto (Tasks)';
    case 'milestones':
      return 'Auto (Milestones)';
    case 'manual':
      return 'Manual';
  }
}

export function formatProjectDate(isoDate: string | null): string {
  if (!isoDate) return '—';
  const parsed = new Date(`${isoDate.slice(0, 10)}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return isoDate;
  return parsed.toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export function ProjectIconAvatar({
  iconType,
  iconValue,
  size = 'md',
}: {
  iconType: ProjectIconType;
  iconValue: string;
  size?: 'sm' | 'md' | 'lg';
}) {
  const sizeClass =
    size === 'sm'
      ? 'h-8 w-8 text-base rounded-md'
      : size === 'lg'
      ? 'h-14 w-14 text-2xl rounded-xl'
      : 'h-10 w-10 text-lg rounded-lg';

  const iconFontClass =
    size === 'sm' ? 'text-[18px]' : size === 'lg' ? 'text-[28px]' : 'text-[21px]';

  const customUrl = iconType === 'custom' ? resolveLocalAssetUrl(iconValue) : null;

  return (
    <div
      className={`${sizeClass} shrink-0 border border-outline-variant bg-surface-container-low flex items-center justify-center overflow-hidden shadow-sm`}
    >
      {customUrl ? (
        <img
          src={customUrl}
          alt="Project icon"
          className="h-full w-full object-cover"
        />
      ) : iconType === 'preset' ? (
        <span
          className={`material-symbols-outlined ${iconFontClass} text-secondary`}
          aria-hidden="true"
        >
          {iconValue || 'folder_special'}
        </span>
      ) : (
        <span className="leading-none select-none" aria-hidden="true">
          {iconValue || '📁'}
        </span>
      )}
    </div>
  );
}

export function ProjectCoverBanner({
  coverImagePath,
  heightClass = 'h-20',
  children,
}: {
  coverImagePath: string | null;
  heightClass?: string;
  children?: React.ReactNode;
}) {
  const preset = PRESET_COVERS.find((c) => c.id === coverImagePath);
  const customUrl = !preset ? resolveLocalAssetUrl(coverImagePath) : null;

  return (
    <div
      className={`relative w-full ${heightClass} overflow-hidden bg-surface-container-low`}
      style={
        preset
          ? { background: preset.gradient }
          : !customUrl
          ? {
              background:
                'linear-gradient(135deg, rgba(117, 69, 245, 0.24) 0%, rgba(54, 197, 240, 0.16) 100%)',
            }
          : undefined
      }
    >
      {customUrl && (
        <img
          src={customUrl}
          alt="Project cover"
          className="h-full w-full object-cover"
        />
      )}
      <div
        className="absolute inset-0 bg-gradient-to-t from-surface/65 via-transparent to-transparent pointer-events-none"
        aria-hidden="true"
      />
      {children}
    </div>
  );
}

interface IconCoverPickerProps {
  projectId?: string;
  iconType: ProjectIconType;
  iconValue: string;
  coverImagePath: string | null;
  onChangeIcon: (iconType: ProjectIconType, iconValue: string) => void;
  onChangeCover: (coverImagePath: string | null) => void;
  onUploadAsset?: (kind: 'icon' | 'cover') => Promise<void>;
  uploadingKind?: 'icon' | 'cover' | null;
}

export function IconCoverPicker({
  projectId,
  iconType,
  iconValue,
  coverImagePath,
  onChangeIcon,
  onChangeCover,
  onUploadAsset,
  uploadingKind = null,
}: IconCoverPickerProps) {
  const [activeTab, setActiveTab] = useState<'emoji' | 'preset' | 'upload' | 'cover'>(
    iconType === 'preset' ? 'preset' : iconType === 'custom' ? 'upload' : 'emoji'
  );

  return (
    <div className="rounded-md border border-outline-variant bg-surface-container-low p-3 flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <ProjectIconAvatar
            iconType={iconType}
            iconValue={iconValue}
            size="md"
          />
          <div>
            <div className="font-label text-label-sm text-on-surface">
              Project Appearance
            </div>
            <div className="font-body text-body-sm text-on-surface-variant">
              Emoji, Stitch icon, custom image, or cover banner
            </div>
          </div>
        </div>

        <div className="inline-flex rounded-md border border-outline-variant bg-surface-container p-0.5">
          {(
            [
              { id: 'emoji', label: 'Emoji' },
              { id: 'preset', label: 'Icons' },
              { id: 'upload', label: 'Upload Icon' },
              { id: 'cover', label: 'Cover' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`rounded px-2.5 py-1 font-label text-label-sm transition-colors ${
                activeTab === tab.id
                  ? 'bg-primary text-on-primary'
                  : 'text-on-surface-variant hover:text-on-surface'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {activeTab === 'emoji' && (
        <div className="grid grid-cols-8 gap-1.5">
          {PRESET_EMOJIS.map((emoji) => {
            const active = iconType === 'emoji' && iconValue === emoji;
            return (
              <button
                key={emoji}
                type="button"
                onClick={() => onChangeIcon('emoji', emoji)}
                className={`h-9 rounded-md border text-lg flex items-center justify-center transition-colors ${
                  active
                    ? 'border-primary bg-primary-container text-on-primary-container'
                    : 'border-outline-variant bg-surface-container hover:border-outline hover:bg-surface-container-high'
                }`}
              >
                {emoji}
              </button>
            );
          })}
        </div>
      )}

      {activeTab === 'preset' && (
        <div className="grid grid-cols-8 gap-1.5">
          {PRESET_ICONS.map((iconName) => {
            const active = iconType === 'preset' && iconValue === iconName;
            return (
              <button
                key={iconName}
                type="button"
                title={iconName}
                onClick={() => onChangeIcon('preset', iconName)}
                className={`h-9 rounded-md border flex items-center justify-center transition-colors ${
                  active
                    ? 'border-primary bg-primary-container text-on-primary-container'
                    : 'border-outline-variant bg-surface-container text-secondary hover:border-outline hover:bg-surface-container-high'
                }`}
              >
                <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                  {iconName}
                </span>
              </button>
            );
          })}
        </div>
      )}

      {activeTab === 'upload' && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-dashed border-outline p-3 bg-surface-container">
          <div className="font-body text-body-sm text-on-surface-variant">
            {projectId
              ? 'Upload a local PNG, SVG, JPG, or WebP icon (stored in Project Files).'
              : 'Create the project first, then upload a custom icon image in Edit or Project Details.'}
          </div>
          {projectId && onUploadAsset && (
            <button
              type="button"
              disabled={uploadingKind === 'icon'}
              onClick={() => void onUploadAsset('icon')}
              className="twh-btn twh-btn-secondary h-8"
            >
              <span className="material-symbols-outlined text-base" aria-hidden="true">
                upload
              </span>
              <span>{uploadingKind === 'icon' ? 'Uploading...' : 'Choose Icon File'}</span>
            </button>
          )}
        </div>
      )}

      {activeTab === 'cover' && (
        <div className="flex flex-col gap-2.5">
          <div className="grid grid-cols-3 gap-2">
            {PRESET_COVERS.map((preset) => {
              const active = coverImagePath === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => onChangeCover(preset.id)}
                  className={`relative h-12 rounded-md border overflow-hidden text-left transition-all ${
                    active
                      ? 'border-primary ring-2 ring-primary/40'
                      : 'border-outline-variant hover:border-outline'
                  }`}
                  style={{ background: preset.gradient }}
                >
                  <span className="absolute bottom-1 left-2 font-label text-label-sm text-white drop-shadow">
                    {preset.label}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            {projectId && onUploadAsset ? (
              <button
                type="button"
                disabled={uploadingKind === 'cover'}
                onClick={() => void onUploadAsset('cover')}
                className="twh-btn twh-btn-secondary h-8"
              >
                <span className="material-symbols-outlined text-base" aria-hidden="true">
                  image
                </span>
                <span>
                  {uploadingKind === 'cover' ? 'Uploading...' : 'Upload Custom Cover'}
                </span>
              </button>
            ) : (
              <span className="font-body text-body-sm text-on-surface-variant">
                Custom cover upload available after creating project.
              </span>
            )}

            {coverImagePath && (
              <button
                type="button"
                onClick={() => onChangeCover(null)}
                className="twh-btn twh-btn-ghost h-8 text-error"
              >
                Clear Cover
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
