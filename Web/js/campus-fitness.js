const sets = [
  { id: 'fitness-1', name: 'Squats', action: 'Squat' },
  { id: 'fitness-2', name: 'Calf raises', action: 'Raise heels' }
];

function openWorkout({ body, progress }) {
  function chooseSet() {
    const intro = document.createElement('p');
    intro.textContent = 'Choose a three-rep set. Each set earns one Fitness point the first time you finish it.';
    body.replaceChildren(intro);
    for (const set of sets) {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = set.name + (progress.completed(set.id) ? ' · completed' : '');
      button.addEventListener('click', () => startSet(set));
      body.append(button);
    }
    body.querySelector('button').focus();
  }

  function startSet(set) {
    let reps = 0;
    const status = document.createElement('p');
    status.setAttribute('role', 'status');
    status.textContent = set.name + ' · 0/3';
    const rep = document.createElement('button');
    rep.type = 'button';
    rep.textContent = set.action;
    rep.addEventListener('keydown', (event) => {
      if (event.repeat && (event.key === 'Enter' || event.key === ' ')) event.preventDefault();
    });
    rep.addEventListener('click', () => {
      reps++;
      status.textContent = set.name + ' · ' + reps + '/3';
      if (reps < 3) return;
      status.textContent += progress.complete(set.id) ? ' · Earned 1 Fitness point' : ' · Set complete';
      const again = document.createElement('button');
      again.type = 'button';
      again.textContent = 'Choose a set';
      again.addEventListener('click', chooseSet);
      rep.replaceWith(again);
      again.focus();
    });
    body.replaceChildren(status, rep);
    rep.focus();
  }

  chooseSet();
}

export const activities = [{
  id: 'imsb', branch: 'fitness', name: 'IMSB workout', x: 488, z: 1119, open: openWorkout
}];
