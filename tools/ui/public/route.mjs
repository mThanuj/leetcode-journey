const SLUG = /^[a-z0-9-]+$/;
const ID = /^\d+$/;

// null means "this hash is not a route" (the skip link, an in-page anchor): the caller keeps the current view.
export function parseRoute(hash) {
  const text = String(hash ?? '');
  if (text !== '' && text !== '#' && !text.startsWith('#/')) return null;
  const parts = text.replace(/^#\/?/, '').split('/').filter(Boolean);
  if (parts[0] === 'problems') {
    if (parts.length === 1) return { view: 'problems' };
    if (SLUG.test(parts[1])) return { view: 'problem', slug: parts[1], attempt: ID.test(parts[2] ?? '') ? parts[2] : null };
  }
  if (parts[0] === 'brain') return { view: 'brain', pattern: SLUG.test(parts[1] ?? '') ? parts[1] : null };
  return { view: 'progress' };
}

export const routeKey = (route) => (route.view === 'problem' ? `problem:${route.slug}` : route.view);

export const problemHref = (slug, attempt = null) => (attempt ? `#/problems/${slug}/${attempt}` : `#/problems/${slug}`);

export const brainHref = (pattern = null) => (pattern ? `#/brain/${pattern}` : '#/brain');
