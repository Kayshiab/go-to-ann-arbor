// Lamp: the "Help wanted" card at a shop's door (jobs.js, DESIGN.md): the job, its pay and what it asks for, the
// player's résumé (resume.js), Apply and the answer a moment later. Hired, it offers to start a shift at once. The
// city's keys wait while it's up (controllers.js keysSuspended, as under the full map); Enter applies, Escape closes.
// (Safe DOM only: textContent and classList.)

const REVIEW_SECS = 1.2;

function createJobApplication({ cm }) {
  let card = null, keyFn = null, timer = 0;

  function close() {
    clearTimeout(timer);
    if (keyFn) window.removeEventListener('keydown', keyFn, true);
    keyFn = null;
    card?.remove();
    card = null;
    cm.keysSuspended = false;
    cm.resetInput?.();
  }

  const el = (tag, cls, text) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  };

  // `job` { title, name, pay, needs }, `lines` the résumé's, `decide()` -> { hired, reason }, `onStart` to work now
  function open({ job, lines, decide, onHired, onStart }) {
    close();
    card = el('div', 'job-card panel');
    card.setAttribute('role', 'dialog');
    card.setAttribute('aria-label', `Apply: ${job.title} at ${job.name}`);
    card.append(el('div', 'jc-kicker', 'Help wanted'), el('h2', 'jc-title', job.title), el('div', 'jc-where', job.name));
    const facts = el('div', 'jc-facts');
    facts.append(el('span', null, job.pay), el('span', null, job.needs));
    card.append(facts, el('h3', 'jc-head', 'Your résumé'));
    const list = el('ul', 'jc-resume');
    for (const l of lines) list.append(el('li', null, l));
    const result = el('div', 'jc-result');
    const buttons = el('div', 'jc-buttons');
    const primary = el('button', 'jc-btn primary', 'Apply');
    const secondary = el('button', 'jc-btn', 'Not now');
    primary.type = secondary.type = 'button';
    buttons.append(primary, secondary);
    card.append(list, result, buttons);
    document.body.appendChild(card);
    cm.keysSuspended = true;
    cm.resetInput?.();

    let state = 'ask';
    function apply() {
      if (state !== 'ask') return;
      state = 'review';
      primary.disabled = secondary.disabled = true;
      result.className = 'jc-result review';
      result.textContent = 'Reviewing your application…';
      timer = setTimeout(() => {
        const { hired, reason } = decide();
        result.className = `jc-result ${hired ? 'yes' : 'no'}`;
        result.textContent = `${hired ? 'You got the job!' : 'Not this time.'} ${reason}`;
        primary.disabled = secondary.disabled = false;
        if (hired) {
          onHired?.();
          state = 'hired';
          primary.textContent = 'Start shift';
          secondary.textContent = 'Later';
        } else {
          state = 'done';
          primary.hidden = true;
          secondary.textContent = 'Close';
        }
      }, REVIEW_SECS * 1000);
    }
    primary.addEventListener('click', () => {
      if (state === 'ask') apply();
      else if (state === 'hired') { close(); onStart?.(); }
    });
    secondary.addEventListener('click', close);
    // (first, before the city's own keys: Enter and Escape are the card's while it's up)
    keyFn = (e) => {
      if (e.code === 'Escape') { e.stopPropagation(); e.preventDefault(); if (state !== 'review') close(); }
      else if (e.code === 'Enter' || e.code === 'KeyE') {
        e.stopPropagation(); e.preventDefault();
        if (!e.repeat) primary.hidden ? close() : primary.click();
      }
    };
    window.addEventListener('keydown', keyFn, true);
    primary.focus();
  }

  return { open, close, get isOpen() { return !!card; } };
}

export { createJobApplication };
