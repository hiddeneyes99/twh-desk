import type { AppInfo, DatabaseHealthSummary } from '../../../shared/ipc';
import type { NavRouteConfig } from '../../navigation/routes';

interface ModulePlaceholderProps {
  route: NavRouteConfig;
  searchQuery: string;
  appInfo: AppInfo | null;
  dbHealth: DatabaseHealthSummary | null;
  error: string | null;
}

export function ModulePlaceholder({
  route,
  searchQuery,
  appInfo,
  dbHealth,
  error,
}: ModulePlaceholderProps) {
  return (
    <>
      <section className="col-span-12 rounded-lg border border-outline-variant bg-surface-container p-gutter-xl shadow-sm">
        <header className="flex flex-wrap items-start justify-between gap-3 mb-3">
          <div className="flex items-center gap-gutter-md">
            <span className="inline-flex h-10 w-10 items-center justify-center rounded-md bg-primary-container text-secondary">
              <span className="material-symbols-outlined text-xl" aria-hidden="true">
                {route.icon}
              </span>
            </span>
            <div>
              <h1
                data-design-text-token="headline-md"
                className="font-headline text-headline-md text-on-surface"
              >
                {route.label}
              </h1>
              <p
                data-design-text-token="body-sm"
                className="font-body text-body-sm text-on-surface-variant"
              >
                {route.summary}
              </p>
            </div>
          </div>

          <span
            data-design-text-token="label-sm"
            className="inline-flex items-center gap-1.5 rounded-full border border-success/30 bg-success/15 px-2.5 py-0.5 font-label text-label-sm text-success"
          >
            <span className="inline-block h-1.5 w-1.5 rounded-full bg-success" />
            Shell Ready · {route.shortcut}
          </span>
        </header>

        <p
          data-design-text-token="body-md"
          className="font-body text-body-md text-on-surface-variant"
        >
          Application shell active for <strong className="text-on-surface">{route.label}</strong>.
          Individual module features will be built incrementally in subsequent tasks.
        </p>

        {searchQuery.trim().length > 0 && (
          <p
            data-design-text-token="body-sm"
            className="mt-3 font-body text-body-sm text-secondary"
          >
            Active command filter:{' '}
            <code className="font-mono text-mono-sm rounded bg-surface-container-high px-1.5 py-0.5">
              {searchQuery}
            </code>
          </p>
        )}
      </section>

      {error && (
        <article className="col-span-12 rounded-lg border border-error/40 bg-error/15 p-gutter-lg text-error font-body text-body-sm">
          <strong>Runtime Notice:</strong> {error}
        </article>
      )}

      {appInfo && dbHealth && (
        <article className="col-span-12 rounded-lg border border-outline-variant bg-surface-container p-gutter-xl shadow-sm">
          <header className="mb-3 flex items-center justify-between">
            <div>
              <h2
                data-design-text-token="title-lg"
                className="font-headline text-title-lg text-on-surface"
              >
                Verified Foundation Runtime
              </h2>
              <p
                data-design-text-token="body-sm"
                className="font-body text-body-sm text-on-surface-variant"
              >
                Phase 1 Electron &amp; off-thread SQLite health check
              </p>
            </div>
          </header>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-gutter-md">
            <div className="rounded-md border border-outline-variant bg-surface-container-low p-3">
              <div className="font-label text-label-sm uppercase text-on-surface-variant">
                Application
              </div>
              <div className="mt-1 font-title text-title-md text-on-surface tabular-nums">
                {appInfo.name} v{appInfo.version}
              </div>
            </div>
            <div className="rounded-md border border-outline-variant bg-surface-container-low p-3">
              <div className="font-label text-label-sm uppercase text-on-surface-variant">
                Electron / Chromium
              </div>
              <div className="mt-1 font-title text-title-md text-on-surface tabular-nums">
                v{appInfo.electronVersion} / {appInfo.chromiumVersion}
              </div>
            </div>
            <div className="rounded-md border border-outline-variant bg-surface-container-low p-3">
              <div className="font-label text-label-sm uppercase text-on-surface-variant">
                Database Engine
              </div>
              <div className="mt-1 font-title text-title-md text-on-surface tabular-nums">
                {dbHealth.dialect.toUpperCase()} · {dbHealth.journalMode.toUpperCase()} · FK{' '}
                {dbHealth.foreignKeys ? 'ON' : 'OFF'}
              </div>
            </div>
            <div className="rounded-md border border-outline-variant bg-surface-container-low p-3">
              <div className="font-label text-label-sm uppercase text-on-surface-variant">
                Schema Version
              </div>
              <div className="mt-1 font-title text-title-md text-on-surface tabular-nums">
                v{dbHealth.schemaVersion}
              </div>
            </div>
          </div>
        </article>
      )}
    </>
  );
}
