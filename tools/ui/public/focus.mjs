// Moves keyboard and screen-reader focus to the main landmark after the view changes, without scrolling the page:
// main is taller than the window, so a plain focus() would scroll its top edge to the top of the window and push the tab bar out of sight.
export function focusMain(doc = document) {
  doc.getElementById('main')?.focus({ preventScroll: true });
}
