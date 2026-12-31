import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

// A throwaway journey folder. put() writes a file (objects become pretty JSON) and returns its path.
export function makeJourney() {
  const root = mkdtempSync(join(tmpdir(), 'lcj-ui-'));
  const put = (rel, content) => {
    const full = join(root, rel);
    mkdirSync(dirname(full), { recursive: true });
    writeFileSync(full, typeof content === 'string' ? content : JSON.stringify(content, null, 2));
    return full;
  };
  return { root, put };
}
