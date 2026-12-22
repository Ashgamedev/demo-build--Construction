/**
 * Phone cards from tables (index.css "TIDY ON A PHONE", 19 Dec 2026). Every cell of a
 * `table.stack-table` is given its column's header text as `data-label`, so on a phone
 * each row reads "Column name ...... value". Runs once at start and again whenever the
 * page changes, so every screen - and every future screen - only has to add the class.
 * A cell that already says its own `data-label` keeps it.
 */
/** The header's words with a space between its parts ("Still Owed" + "all time"). */
function words(el: Element): string {
  const parts: string[] = [];
  const walk = (n: Node) => {
    if (n.nodeType === Node.TEXT_NODE) parts.push(n.textContent || '');
    else if (n instanceof HTMLElement && !n.classList.contains('sr-only')) n.childNodes.forEach(walk);
    else if (n instanceof SVGElement) return;
  };
  el.childNodes.forEach(walk);
  return parts.join(' ');
}

function labelTable(table: HTMLTableElement) {
  const head = table.tHead?.rows[table.tHead.rows.length - 1];
  if (!head) return;
  const names: string[] = [];
  for (const th of Array.from(head.cells)) {
    const text = (th.getAttribute('data-label') ?? words(th)).replace(/\s+/g, ' ').trim();
    for (let i = 0; i < th.colSpan; i++) names.push(text);
  }
  const rows = [...Array.from(table.tBodies).flatMap((b) => Array.from(b.rows)), ...(table.tFoot ? Array.from(table.tFoot.rows) : [])];
  for (const tr of rows) {
    let col = 0;
    for (const cell of Array.from(tr.cells)) {
      if (!cell.hasAttribute('data-label') || cell.hasAttribute('data-auto-label')) {
        const name = names[col] ?? '';
        if (cell.getAttribute('data-label') !== name) cell.setAttribute('data-label', name);
        cell.setAttribute('data-auto-label', '');
      }
      col += cell.colSpan || 1;
    }
  }
}

export function startStackTables() {
  if (typeof document === 'undefined') return;
  let queued = false;
  const run = () => {
    queued = false;
    document.querySelectorAll<HTMLTableElement>('table.stack-table').forEach(labelTable);
  };
  const schedule = () => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(run);
  };
  new MutationObserver(schedule).observe(document.body, { childList: true, subtree: true, characterData: true });
  schedule();
}
