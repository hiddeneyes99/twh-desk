export type PriorityLevel = 'High' | 'Medium' | 'Low';

export type CaptureTab = 'Task' | 'Note' | 'Project';

export interface DashboardTask {
  id: string;
  title: string;
  priority: PriorityLevel;
  completed: boolean;
}

export interface DashboardProject {
  id: string;
  name: string;
  progress: number;
  barVariant: 'purple' | 'cyan' | 'emerald';
}

export interface UpcomingItem {
  id: string;
  day: string;
  month: string;
  title: string;
  priority: PriorityLevel;
}

export interface QuickNoteItem {
  id: string;
  text: string;
  timeAgo: string;
}

export const INITIAL_TASKS: DashboardTask[] = [
  { id: 't1', title: 'Review OSINT updates', priority: 'High', completed: true },
  { id: 't2', title: 'Edit release walkthrough', priority: 'High', completed: true },
  { id: 't3', title: 'Sync local SQLite schema', priority: 'Medium', completed: true },
  { id: 't4', title: 'Work on TWH 4.0', priority: 'Medium', completed: false },
  { id: 't5', title: 'Update GitHub repository', priority: 'Low', completed: false },
  { id: 't6', title: "Plan next week's sprint", priority: 'Low', completed: false },
];

export const INITIAL_PROJECTS: DashboardProject[] = [
  { id: 'p1', name: 'TWH 4.0', progress: 70, barVariant: 'purple' },
  { id: 'p2', name: 'Open Source Tools', progress: 45, barVariant: 'cyan' },
  { id: 'p3', name: 'TWH OSINT Kit', progress: 85, barVariant: 'emerald' },
];

export const INITIAL_UPCOMING: UpcomingItem[] = [
  { id: 'u1', day: '16', month: 'Dec', title: 'TWH 4.0 Draft Review', priority: 'High' },
  { id: 'u2', day: '17', month: 'Dec', title: 'Release Walkthrough', priority: 'Medium' },
  { id: 'u3', day: '20', month: 'Dec', title: 'System Backup', priority: 'Low' },
];

export const INITIAL_QUICK_NOTE: QuickNoteItem = {
  id: 'n1',
  text: 'Build something awesome — Local-First Sync Spec',
  timeAgo: '14m ago',
};
