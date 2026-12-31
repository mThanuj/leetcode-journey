export const MAX_LEVEL = 5;

// Width of the filled part of a bar, for a level on the 0-5 scale.
export function levelWidth(level, width = 100) {
  const clamped = Math.min(Math.max(Number(level), 0), MAX_LEVEL);
  return Math.round((clamped / MAX_LEVEL) * width);
}

export function overallPercent(subskills) {
  if (subskills.length === 0) return 0;
  const sum = subskills.reduce((total, s) => total + s.level, 0);
  return Math.round((sum / (MAX_LEVEL * subskills.length)) * 100);
}

// The first subskill with the lowest level; ties keep the earlier one.
export function weakest(subskills) {
  if (subskills.length === 0) return null;
  return subskills.reduce((low, s) => (s.level < low.level ? s : low));
}

// ISO dates (YYYY-MM-DD) compare correctly as strings. A missing date is never overdue.
export function isOverdue(due, today) {
  return typeof due === 'string' && due < today;
}
