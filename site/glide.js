// glide.js: one pill that slides under the picked tab or chip in a row that
// a view redraws whole (Markets city topics, News and Events filters). The
// row is rebuilt on each pick, so the pill remembers where it last stood (by
// name) and slides from there. Decoration only; nothing without the pill
// changes, and with reduced motion it simply sits under the pick.
const still = () => Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
const last = new Map();

/**
 * @param {HTMLElement} row     the row of buttons (made position: relative by the .has-pill class)
 * @param {string} picked       a selector for the picked button inside it
 * @param {string} name         where this row's pill stood last time, across redraws
 */
export function glidePill(row, picked, name) {
  row.querySelector(':scope > .glide-pill')?.remove();
  const pill = document.createElement('span');
  pill.className = 'glide-pill';
  pill.setAttribute('aria-hidden', 'true');
  row.classList.add('has-pill');
  row.prepend(pill);
  const place = (at) => {
    pill.style.transform = `translate(${at.x}px, ${at.y}px)`;
    pill.style.width = `${at.w}px`;
    pill.style.height = `${at.h}px`;
  };
  const measure = () => {
    const on = row.querySelector(picked);
    if (!on || !on.offsetWidth) return null;
    return { x: on.offsetLeft, y: on.offsetTop, w: on.offsetWidth, h: on.offsetHeight };
  };
  requestAnimationFrame(() => {
    const to = measure();
    if (!to) {
      pill.hidden = true;
      return;
    }
    const from = last.get(name);
    if (from && !still()) {
      pill.style.transition = 'none';
      place(from);
      pill.offsetWidth;
      pill.style.transition = '';
      requestAnimationFrame(() => place(to));
    } else {
      place(to);
    }
    last.set(name, to);
  });
  // A row that wraps differently after a resize keeps its pill under the pick.
  new ResizeObserver(() => {
    const to = measure();
    if (!to || !pill.isConnected) return;
    pill.style.transition = 'none';
    place(to);
    pill.offsetWidth;
    pill.style.transition = '';
    last.set(name, to);
  }).observe(row);
}
