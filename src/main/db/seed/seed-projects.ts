import { MetadataRepository, ProjectRepository, type DatabaseAdapter } from '../index';

const SEED_KEY = 'seed.projects.v1';

function offsetIsoDate(daysOffset: number): string {
  const d = new Date();
  d.setDate(d.getDate() + daysOffset);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export async function seedStarterProjectsIfNeeded(
  adapter: DatabaseAdapter
): Promise<boolean> {
  const metaRepo = new MetadataRepository(adapter);
  const alreadySeeded = await metaRepo.get(SEED_KEY);
  if (alreadySeeded) {
    return false;
  }

  const countRow = await adapter.queryOne<{ cnt: number }>(
    'SELECT COUNT(*) AS cnt FROM projects;'
  );
  if (Number(countRow?.cnt ?? 0) > 0) {
    await metaRepo.set(SEED_KEY, 'skipped-existing');
    return false;
  }

  const projectRepo = new ProjectRepository(adapter);

  const osint = await projectRepo.create({
    name: 'TWH OSINT V2',
    description:
      'Next-generation domain reconnaissance, API rate-limit orchestration, and automated intelligence reporting pipeline.',
    brief:
      '## Objectives\n- Unify DNS, WHOIS, and passive subdomain lookups into a single async pipeline.\n- Enforce strict per-provider token-bucket rate limits.\n\n## Architecture Notes\n- All lookup adapters implement a common `ReconProvider` interface.\n- Cache responses locally for 24h to prevent redundant API calls.',
    tags: ['osint', 'security', 'api'],
    status: 'active',
    priority: 'high',
    startDate: offsetIsoDate(-14),
    targetDate: offsetIsoDate(18),
    iconType: 'icon',
    iconValue: 'security',
    coverImage: 'preset:cyber-indigo',
    isPinned: true,
    accentColor: '#7545F5',
  });

  await projectRepo.addNote({
    projectId: osint.id,
    title: 'API Rate-Limit Strategy',
    content:
      'Use a sliding window of 60 req/min for primary WHOIS endpoints and exponential backoff on HTTP 429.',
    isPinned: true,
  });

  await projectRepo.addMilestone({
    projectId: osint.id,
    title: 'Domain Lookup Engine v2',
    description: 'Async DNS + WHOIS resolver with response caching.',
    targetDate: offsetIsoDate(4),
  });
  await projectRepo.addMilestone({
    projectId: osint.id,
    title: 'API Rate-Limit & Retry Guard',
    description: 'Token bucket throttling for external lookup providers.',
    targetDate: offsetIsoDate(12),
  });
  await projectRepo.addResource({
    projectId: osint.id,
    title: 'OSINT V2 Architecture Spec',
    resourceType: 'url',
    pathOrUrl: 'https://github.com/twh-desk/osint-v2-spec',
  });

  const twhDesk = await projectRepo.create({
    name: 'TWH Desk 4.0',
    description:
      'Local-first Windows 11 productivity desktop workspace built with Electron, React, TypeScript, and off-thread SQLite.',
    status: 'active',
    priority: 'urgent',
    startDate: offsetIsoDate(-21),
    targetDate: offsetIsoDate(30),
    iconType: 'emoji',
    iconValue: '🚀',
    coverImage: 'preset:ocean-pulse',
    accentColor: '#36C5F0',
  });

  const m1 = await projectRepo.addMilestone({
    projectId: twhDesk.id,
    title: 'Phase 3: Tasks & Details Engine',
    description: 'SQLite task persistence, subtasks, and Stitch-aligned UI.',
    targetDate: offsetIsoDate(-1),
  });
  await projectRepo.toggleMilestone(m1.id);
  await projectRepo.addMilestone({
    projectId: twhDesk.id,
    title: 'Phase 4: Projects & Workspaces',
    description: 'Grid/List/Board views, milestones, and linked task progress.',
    targetDate: offsetIsoDate(7),
  });
  await projectRepo.addMilestone({
    projectId: twhDesk.id,
    title: 'Phase 9: Windows Desktop Widgets',
    description: 'Shared widget host with live desktop overlays.',
    targetDate: offsetIsoDate(25),
  });

  await projectRepo.create({
    name: 'Design System & Themes',
    description:
      'Unified Stitch tokens, Dark/Light glassmorphic components, and keyboard-first accessibility audit.',
    status: 'planned',
    priority: 'medium',
    startDate: offsetIsoDate(2),
    targetDate: offsetIsoDate(20),
    iconType: 'icon',
    iconValue: 'palette',
    coverImage: 'preset:emerald-grid',
    accentColor: '#34D399',
  });

  // Link any existing unlinked starter tasks matching these projects
  await adapter.runInTransaction([
    {
      sql: `UPDATE tasks
            SET project_id = ?
            WHERE project_id IS NULL
              AND (LOWER(title) LIKE '%osint%' OR LOWER(category) LIKE '%osint%');`,
      params: [osint.id],
    },
    {
      sql: `UPDATE tasks
            SET project_id = ?
            WHERE project_id IS NULL
              AND (LOWER(title) LIKE '%twh 4.0%' OR LOWER(title) LIKE '%twh desk%' OR LOWER(category) = 'engineering');`,
      params: [twhDesk.id],
    },
  ]);

  await metaRepo.set(SEED_KEY, 'seeded');
  return true;
}
