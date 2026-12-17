import { perks } from './campus-progress.js';

export function createCampusUI({ progress, activities, hour, soundOn, setModal, route, visit, syncPins }) {
  const dialog = document.querySelector('#campus-dialog');
  const title = dialog.querySelector('h2');
  const body = dialog.querySelector('.campus-body');
  const closeButton = dialog.querySelector('.campus-close');
  let attempt;
  const visible = () => activities.filter(stop => !stop.requires || progress.has(stop.requires));
  function button(parent, label, click) {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = label;
    b.addEventListener('click', click);
    parent.append(b);
    return b;
  }
  function open(name) {
    attempt?.abort();
    attempt = new AbortController();
    body.replaceChildren();
    title.textContent = name;
    if (!dialog.open) {
      dialog.showModal();
      setModal(true);
    }
  }
  function close() {
    if (!dialog.open) return;
    attempt.abort();
    dialog.close();
    setModal(false);
    document.activeElement?.blur();
  }
  function tree() {
    open('Campus Skills');
    for (const [branch, label] of Object.entries({ fitness: 'Fitness', academics: 'Academics', social: 'Social' })) {
      const section = document.createElement('section');
      const heading = document.createElement('h3');
      const balance = progress.points(branch);
      heading.textContent = label + ' · ' + balance + (balance === 1 ? ' point' : ' points');
      section.append(heading);
      for (const perk of perks.filter(item => item.branch === branch)) {
        const description = document.createElement('p');
        description.textContent = perk.name + ' — ' + perk.effect;
        section.append(description);
        const owned = progress.has(perk.id);
        const purchase = button(section, owned ? 'Purchased · ' + perk.name : (balance ? 'Buy ' : 'Locked · ') + perk.name + ' · 1 point', () => {
          if (progress.buy(perk.id)) { syncPins(visible()); tree(); }
        });
        purchase.disabled = owned || balance < 1;
      }
      for (const stop of visible().filter(item => item.branch === branch)) {
        const row = document.createElement('div');
        row.className = 'campus-stop';
        const name = document.createElement('strong');
        name.textContent = stop.name;
        row.append(name);
        button(row, 'Route', () => { close(); route(stop); });
        button(row, 'Visit', () => { close(); visit(stop); });
        section.append(row);
      }
      if (branch === 'social' && progress.has('connections')) {
        const score = document.createElement('p');
        score.textContent = 'DJ best · ' + progress.best + '/6 rounds';
        section.append(score);
      }
      body.append(section);
    }
    body.querySelector('button:not(:disabled)')?.focus();
  }
  function activity(stop) {
    open(stop.name);
    stop.open({ body, progress, hour, soundOn, signal: attempt.signal });
    if (!body.contains(document.activeElement)) (body.querySelector('button:not(:disabled)') || closeButton).focus();
  }
  function move(step) {
    const buttons = [...dialog.querySelectorAll('button:not(:disabled)')].filter(b => b.getClientRects().length);
    buttons[(buttons.indexOf(document.activeElement) + step + buttons.length) % buttons.length]?.focus();
  }
  function confirm() {
    const target = dialog.contains(document.activeElement) && document.activeElement.matches('button') ?
      document.activeElement : body.querySelector('button:not(:disabled)');
    target?.click();
  }
  closeButton.onclick = close;
  dialog.addEventListener('cancel', e => { e.preventDefault(); close(); });
  window.addEventListener('keydown', e => {
    if (!dialog.open) return;
    e.stopImmediatePropagation();
    if (e.key === 'Tab') return;
    e.preventDefault();
    if (e.repeat) return;
    if (['Escape', 'k', 'K'].includes(e.key)) close();
    else if (['Enter', ' '].includes(e.key)) confirm();
    else if (['ArrowUp', 'ArrowLeft'].includes(e.key)) move(-1);
    else if (['ArrowDown', 'ArrowRight'].includes(e.key)) move(1);
    else if (/^[123]$/.test(e.key)) body.querySelector('[data-pad="' + e.key + '"]')?.click();
  }, true);
  syncPins(visible());
  return { tree, activity, visible, pad(edges) {
    if (!dialog.open) return false;
    if (edges[1]) close();
    else if (edges[0]) confirm();
    else if (edges[12] || edges[14]) move(-1);
    else if (edges[13] || edges[15]) move(1);
    return true;
  } };
}
