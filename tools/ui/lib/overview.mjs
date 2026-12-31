import { readAlerts } from './alerts.mjs';
import { readJourney } from './journey.mjs';
import { readProgress } from './progress.mjs';
import { readRecentSubmissions } from './recent.mjs';
import { readStatus } from './status.mjs';

export function localDate(now) {
  const d = new Date(now);
  const two = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
}

// Every part reports { ok, ... } on its own, so one unreadable file only affects its panel.
export function readOverview(journeyRoot, now = Date.now()) {
  return {
    generatedAt: new Date(now).toISOString(),
    today: localDate(now),
    status: readStatus(journeyRoot, now),
    alerts: readAlerts(journeyRoot, now),
    progress: readProgress(journeyRoot),
    journey: readJourney(journeyRoot),
    recent: readRecentSubmissions(journeyRoot, 10),
  };
}
