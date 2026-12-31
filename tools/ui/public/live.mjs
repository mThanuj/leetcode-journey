// What the page does with one message from /api/stream. `boot` is the server process id remembered from the first hello (null before it).
// Returns { action: 'reload' | 'load' | 'none', boot }: reload the page, re-fetch the data, or nothing.
export function nextAction(message, boot) {
  const none = { action: 'none', boot };
  if (message === null || typeof message !== 'object') return none;
  if (message.type === 'reload') return { action: 'reload', boot };
  if (message.type === 'changed') return { action: 'load', boot };
  if (message.type === 'hello' && typeof message.boot === 'string') {
    if (boot === null) return { action: 'none', boot: message.boot };
    return message.boot === boot ? none : { action: 'reload', boot };
  }
  return none;
}
