/* ------------------------------------------------------------------ */
/* Project schedule (demo-only: Schedule tab, Gantt, critical path)    */
/* ------------------------------------------------------------------ */
// DEMO-OWNED. Deliberately NOT in types/index.ts: `npm run sync:demo` in Deepthi
// overwrites that file with the client's copy, which has no schedule. This file
// is on the sync script's PROTECTED list.

/** FS = start after it finishes · SS = start after it starts ·
 *  FF = finish after it finishes · SF = finish after it starts. */
export type DependencyType = 'FS' | 'SS' | 'FF' | 'SF';

export interface ActivityLink {
  predecessorId: string;
  type: DependencyType;
  /** Working days to wait after the link is satisfied (negative = overlap). */
  lagDays?: number;
}

/** One line of the programme. Dates are NOT stored - lib/cpm.ts works them out
 *  from durations and links; only the baseline and actuals are kept. */
export interface ScheduleActivity {
  id: string;
  projectId: string;
  stageId?: string;
  name: string;
  order: number;
  /** Working days; 0 = a milestone. */
  durationDays: number;
  percentComplete: number;
  predecessors: ActivityLink[];
  budgetedCost?: number;
  delayReason?: string;
  actualStart?: number;
  actualFinish?: number;
  baselineStart?: number;
  baselineFinish?: number;
  createdAt?: any;
  createdBy?: string;
  updatedAt?: any;
}
