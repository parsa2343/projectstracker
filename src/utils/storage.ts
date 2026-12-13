import { SEED_LOGS, SEED_PARTS, SEED_PROJECTS } from '../data/seedData';
import type { BuildLogEntry, PartItem, Project } from '../types/tracker';

const STORAGE_KEY = 'craftbench_tracker_v1';

export interface TrackerState {
  projects: Project[];
  parts: PartItem[];
  logs: BuildLogEntry[];
  activeProjectId: string;
}

export function loadTrackerState(): TrackerState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return {
        projects: SEED_PROJECTS,
        parts: SEED_PARTS,
        logs: SEED_LOGS,
        activeProjectId: SEED_PROJECTS[0].id,
      };
    }
    const parsed = JSON.parse(raw) as Partial<TrackerState>;
    const projects = Array.isArray(parsed.projects) && parsed.projects.length > 0 ? parsed.projects : SEED_PROJECTS;
    return {
      projects,
      parts: Array.isArray(parsed.parts) ? parsed.parts : SEED_PARTS,
      logs: Array.isArray(parsed.logs) ? parsed.logs : SEED_LOGS,
      activeProjectId:
        parsed.activeProjectId && projects.some((p) => p.id === parsed.activeProjectId)
          ? parsed.activeProjectId
          : projects[0].id,
    };
  } catch {
    return {
      projects: SEED_PROJECTS,
      parts: SEED_PARTS,
      logs: SEED_LOGS,
      activeProjectId: SEED_PROJECTS[0].id,
    };
  }
}

export function saveTrackerState(state: TrackerState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors
  }
}

export function downloadTextFile(filename: string, content: string, mime = 'text/plain'): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function exportPartsToCsv(parts: PartItem[], projectName: string): string {
  const headers = [
    'Name',
    'Category',
    'SKU / Spec',
    'Dimensions',
    'Material',
    'Qty Needed',
    'Qty On Hand',
    'Unit',
    'Unit Cost',
    'Version',
    'Status',
    'Mod Notes',
  ];
  const escape = (val: string | number) => {
    const str = String(val ?? '');
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const rows = parts.map((p) =>
    [
      p.name,
      p.category,
      p.skuOrSpec,
      p.dimensions,
      p.material,
      p.quantityNeeded,
      p.quantityOnHand,
      p.unit,
      p.unitCost.toFixed(2),
      p.version,
      p.status,
      p.modNotes,
    ]
      .map(escape)
      .join(',')
  );
  return [`# Project: ${projectName}`, headers.join(','), ...rows].join('\n');
}
