import { MetadataRepository, NoteRepository, type DatabaseAdapter } from '../index';

const SEED_KEY = 'seed.notes.v1';

export async function seedStarterNotesIfNeeded(
  adapter: DatabaseAdapter
): Promise<boolean> {
  const metaRepo = new MetadataRepository(adapter);
  const alreadySeeded = await metaRepo.get(SEED_KEY);
  if (alreadySeeded) {
    return false;
  }

  const countRow = await adapter.queryOne<{ cnt: number }>(
    'SELECT COUNT(*) AS cnt FROM notes;'
  );
  if (Number(countRow?.cnt ?? 0) > 0) {
    await metaRepo.set(SEED_KEY, 'skipped-existing');
    return false;
  }

  const noteRepo = new NoteRepository(adapter);
  const engFolder = await noteRepo.createFolder({
    name: 'Engineering',
    icon: 'code',
  });
  const meetingFolder = await noteRepo.createFolder({
    name: 'Meetings & Logs',
    icon: 'event_note',
  });

  const osintProject = await adapter.queryOne<{ id: string }>(
    "SELECT id FROM projects WHERE LOWER(name) LIKE '%osint%' LIMIT 1;"
  );
  const deskProject = await adapter.queryOne<{ id: string }>(
    "SELECT id FROM projects WHERE LOWER(name) LIKE '%twh desk%' LIMIT 1;"
  );

  await noteRepo.create({
    title: 'Domain Lookup Architecture',
    folderId: engFolder.id,
    projectId: osintProject?.id ?? null,
    tags: ['architecture', 'osint', 'dns'],
    isPinned: true,
    isFavorite: true,
    content: `# Domain Lookup Architecture

## Pipeline Overview
- **Stage 1:** Normalize domain and strip wildcard prefixes.
- **Stage 2:** Parallel DNS (A, AAAA, MX, TXT) + WHOIS query with 24h SQLite cache.
- **Stage 3:** Rate-limit guard using token bucket.

## Sample Resolver
\`\`\`ts
export async function resolveDomain(host: string): Promise<LookupResult> {
  const clean = host.trim().toLowerCase();
  return await lookupWithRateLimit(clean);
}
\`\`\`

- [x] Define \`ReconProvider\` interface
- [ ] Add exponential backoff for HTTP 429
`,
  });

  await noteRepo.create({
    title: 'TWH Desk — Release & Performance Checklist',
    folderId: engFolder.id,
    projectId: deskProject?.id ?? null,
    tags: ['release', 'electron', 'sqlite'],
    isPinned: false,
    isFavorite: true,
    content: `# Release Checklist

> Prioritize low idle CPU, off-thread SQLite WAL mode, and user-selectable data drives.

- [x] Electron sandbox + contextIsolation enabled
- [x] SQLite WAL + foreign keys active
- [ ] Run Windows 11 clean-drive install test
`,
  });

  await noteRepo.create({
    title: 'Weekly Workspace Sync',
    folderId: meetingFolder.id,
    tags: ['standup', 'planning'],
    content: `## Decisions
- Keep Notes lightweight with lossless Markdown + copyable code blocks.
- Connect Notes directly to Projects & Tasks via Single Source of Truth IDs.
`,
  });

  await metaRepo.set(SEED_KEY, 'seeded');
  return true;
}
