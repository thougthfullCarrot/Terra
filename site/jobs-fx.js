// jobs-fx.js: the Jobs list's motion and gestures. Cards that stay through a
// filter or sort glide from their old place to their new one; one highlight
// slides to the posting shown beside the list; a card swiped right is saved
// and swiped left is hidden; the sort is a row of buttons with a sliding pill.
//
// Motion only: every change it shows is made by app.js first, and with reduced
// motion cards jump straight to their places.
const still = () => Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
const EASE = 'cubic-bezier(0.23, 1, 0.32, 1)';

/** Where each drawn card sits now, by job id, to glide from after a redraw. */
export function snapCards(list) {
  const at = new Map();
  if (still()) return at;
  const top = list.getBoundingClientRect().top;
  for (const node of list.querySelectorAll(':scope > .card[data-id]')) {
    const r = node.getBoundingClientRect();
    if (r.bottom < -200 || r.top > innerHeight + 200) continue;
    at.set(node.dataset.id, r.top - top);
  }
  return at;
}

/**
 * After a redraw: a card that was on screen before glides from where it was.
 * It is marked so the entrance in pages-fx.js leaves it alone; cards that are
 * new to the list rise in as usual.
 */
export function markKept(list, from) {
  if (!from.size) return;
  for (const node of list.querySelectorAll(':scope > .card[data-id]')) if (from.has(node.dataset.id)) node.dataset.kept = '1';
}

export function glide(list, from) {
  if (!from.size || still()) return;
  const top = list.getBoundingClientRect().top;
  for (const node of list.querySelectorAll(':scope > .card[data-kept]')) {
    const was = from.get(node.dataset.id);
    const r = node.getBoundingClientRect();
    if (r.bottom < -200 || r.top > innerHeight + 200) continue;
    const d = was - (r.top - top);
    if (Math.abs(d) < 1) continue;
    node.animate([{ transform: `translateY(${d}px)` }, { transform: 'none' }], { duration: 560, easing: 'cubic-bezier(0.2, 0.9, 0.25, 1.04)' });
  }
}

/** One highlight under the list that slides to the selected card instead of each card lighting up on its own. */
export function startHighlight(list) {
  const hl = document.createElement('span');
  hl.className = 'sel-glide';
  hl.setAttribute('aria-hidden', 'true');
  let placed = false;
  const place = () => {
    const card = list.querySelector(':scope > .card.selected');
    if (!card || !card.offsetHeight) {
      hl.classList.remove('on');
      placed = false;
      return;
    }
    if (hl.parentNode !== list) list.prepend(hl);
    const jump = !placed || still();
    if (jump) hl.style.transition = 'none';
    hl.style.transform = `translateY(${card.offsetTop}px)`;
    hl.style.height = `${card.offsetHeight}px`;
    hl.classList.add('on');
    if (jump) {
      hl.offsetWidth;
      hl.style.transition = '';
    }
    placed = true;
  };
  let queued = false;
  const later = () => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => {
      queued = false;
      place();
    });
  };
  new MutationObserver(later).observe(list, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] });
  new ResizeObserver(later).observe(list);
}

/**
 * Swipe a card sideways (touch, pen or mouse): right past the line saves it,
 * left past the line hides it. A short drag springs back and does nothing;
 * a drag that is mostly up or down is a scroll and is left alone.
 */
export function startSwipe(list, { save, hide }) {
  const LINE = 96;
  let drag = null;
  list.addEventListener('pointerdown', (event) => {
    if (event.button !== 0) return;
    const card = event.target instanceof Element ? event.target.closest('.card[data-id]') : null;
    if (!card || card.parentNode !== list || event.target.closest('a, button:not(.open), input, select')) return;
    drag = { card, id: card.dataset.id, x0: event.clientX, y0: event.clientY, pid: event.pointerId, mode: null, tx: 0 };
  });
  list.addEventListener('pointermove', (event) => {
    const d = drag;
    if (!d || event.pointerId !== d.pid) return;
    const dx = event.clientX - d.x0;
    const dy = event.clientY - d.y0;
    if (!d.mode) {
      if (Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy) * 1.3) {
        d.mode = 'swipe';
        try {
          d.card.setPointerCapture(d.pid);
        } catch {
          // The pointer already left; the drag carries on without capture.
        }
        d.card.classList.add('swiping');
      } else if (Math.abs(dy) > 10) {
        drag = null;
        return;
      } else return;
    }
    const a = Math.abs(dx);
    d.tx = Math.sign(dx) * (a < 120 ? a : 120 + (a - 120) * 0.3);
    d.card.style.transform = `translateX(${d.tx}px)`;
    d.card.classList.toggle('swipe-r', dx > 0);
    d.card.classList.toggle('swipe-l', dx < 0);
    d.card.classList.toggle('armed', a > LINE);
  });
  const end = (event, cancel) => {
    const d = drag;
    if (!d || event.pointerId !== d.pid) return;
    drag = null;
    if (!d.mode) return;
    // The click that ends a swipe is not a click on the card.
    const swallow = (e) => {
      e.stopPropagation();
      e.preventDefault();
    };
    d.card.addEventListener('click', swallow, { capture: true, once: true });
    setTimeout(() => d.card.removeEventListener('click', swallow, { capture: true }), 0);
    const done = !cancel && Math.abs(d.tx) > LINE;
    d.card.classList.remove('swiping', 'armed');
    const from = `translateX(${d.tx}px)`;
    if (done && d.tx < 0) {
      collapse(d.card, from, () => hide(d.id));
      return;
    }
    if (done && d.tx > 0) save(d.id, d.card);
    d.card.style.transform = '';
    const back = still() ? null : d.card.animate([{ transform: from }, { transform: 'none' }], { duration: 520, easing: 'cubic-bezier(0.34, 1.4, 0.64, 1)' });
    const clear = () => d.card.classList.remove('swipe-r', 'swipe-l');
    if (back) back.onfinish = clear;
    else clear();
  };
  list.addEventListener('pointerup', (event) => end(event, false));
  list.addEventListener('pointercancel', (event) => end(event, true));
}

/** A hidden card slides off to the left and the cards under it close the gap. */
function collapse(card, from, after) {
  if (still()) {
    after();
    return;
  }
  const h = card.offsetHeight;
  card.animate([{ transform: from }, { transform: 'translateX(-110%)', opacity: 0 }], { duration: 240, easing: 'ease-in', fill: 'forwards' });
  const shut = card.animate([{ height: `${h}px`, marginBottom: getComputedStyle(card).marginBottom }, { height: '0px', marginBottom: '0px', paddingTop: '0px', paddingBottom: '0px', borderWidth: '0px' }], {
    duration: 300,
    delay: 180,
    easing: 'cubic-bezier(0.45, 0, 0.2, 1)',
    fill: 'forwards'
  });
  shut.onfinish = after;
}

/**
 * A row of buttons with one pill that slides under the chosen one.
 * options: [{ value, label }]. Redrawn whole on each call; the pill starts
 * from the button chosen last time and slides over.
 */
export function segmented(box, options, value, pick) {
  const before = box.querySelector('button[aria-pressed="true"]');
  const fromLeft = before ? before.offsetLeft : null;
  const fromWidth = before ? before.offsetWidth : null;
  const pill = document.createElement('span');
  pill.className = 'seg-pill';
  pill.setAttribute('aria-hidden', 'true');
  const buttons = options.map((option) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = option.label;
    button.dataset.value = option.value;
    button.setAttribute('aria-pressed', String(option.value === value));
    button.addEventListener('click', () => option.value !== value && pick(option.value));
    return button;
  });
  box.replaceChildren(pill, ...buttons);
  const on = buttons.find((b) => b.getAttribute('aria-pressed') === 'true');
  if (!on) {
    pill.hidden = true;
    return;
  }
  const to = () => {
    pill.style.width = `${on.offsetWidth}px`;
    pill.style.transform = `translateX(${on.offsetLeft}px)`;
  };
  if (fromLeft != null && !still() && box.offsetWidth) {
    pill.style.transition = 'none';
    pill.style.width = `${fromWidth}px`;
    pill.style.transform = `translateX(${fromLeft}px)`;
    pill.offsetWidth;
    pill.style.transition = '';
    requestAnimationFrame(to);
  } else {
    to();
  }
  // Fonts and the rail's width settle after the first draw; keep the pill under its button.
  if (!box.dataset.watched) {
    box.dataset.watched = '1';
    new ResizeObserver(() => {
      const b = box.querySelector('button[aria-pressed="true"]');
      const p = box.querySelector('.seg-pill');
      if (!b || !p) return;
      p.style.transition = 'none';
      p.style.width = `${b.offsetWidth}px`;
      p.style.transform = `translateX(${b.offsetLeft}px)`;
      p.offsetWidth;
      p.style.transition = '';
    }).observe(box);
  }
}

/**
 * A ring that empties as a deadline nears: full a month out, a sliver on the
 * day. Sits before the deadline's words; the stroke sweeps in as it appears.
 */
export function deadlineRing(days) {
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('class', `dl-ring${days <= 7 ? ' soon' : ''}`);
  svg.setAttribute('viewBox', '0 0 36 36');
  svg.setAttribute('aria-hidden', 'true');
  const track = document.createElementNS(NS, 'circle');
  track.setAttribute('class', 'dl-track');
  const arc = document.createElementNS(NS, 'circle');
  arc.setAttribute('class', 'dl-arc');
  for (const c of [track, arc]) {
    c.setAttribute('cx', '18');
    c.setAttribute('cy', '18');
    c.setAttribute('r', '15');
    c.setAttribute('pathLength', '100');
  }
  const left = Math.max(0.04, Math.min(1, days / 30));
  arc.style.setProperty('--left', String(Math.round(left * 100)));
  svg.append(track, arc);
  return svg;
}
