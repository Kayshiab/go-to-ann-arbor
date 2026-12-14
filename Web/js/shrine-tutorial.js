const lessons = [
  { weapon: 'bat', move: 'swing', title: 'Bat · Quick swing', instruction: 'Tap Left click to swing the bat.', charge: 'tap' },
  { weapon: 'bat', move: 'swing', title: 'Bat · Charged swing', instruction: 'Hold Left click until the charge bar fills partway, then release for a wider swing.', charge: 'hold' },
  { weapon: 'bat', move: 'slam', title: 'Bat · Jump slam', instruction: 'Press Space to jump, then Left click in the air. Your slam hits when you land.', jump: true },
  { weapon: 'bat', move: 'block', title: 'Bat · Block', instruction: 'Hold Right click to raise your guard.' },
  { weapon: 'sword', move: 'switch', title: 'Switch to the sword', instruction: 'Press U to put the bat away and draw the sword.' },
  { weapon: 'sword', move: 'sword', title: 'Sword · Quick slash', instruction: 'Tap Left click for a fast horizontal slash.', charge: 'tap' },
  { weapon: 'sword', move: 'overhead', title: 'Sword · Charged slash', instruction: 'Hold Left click until the charge bar fills partway, then release for a downward slash.', charge: 'hold' },
  { weapon: 'sword', move: 'overhead', title: 'Sword · Jump slash', instruction: 'Press Space to jump, then Left click in the air to slash downward.', jump: true },
  { weapon: 'sword', move: 'block', title: 'Sword · Block', instruction: 'Hold Right click to raise your guard and finish practice.' }
];

export function createShrineTutorial({ completed, view, combat, onComplete }) {
  const title = view.querySelector('h2');
  const instruction = view.querySelector('.shrine-tutorial-instruction');
  const progress = view.querySelector('progress');
  const count = view.querySelector('.shrine-tutorial-count');
  const exit = view.querySelector('button');
  let step = -1, blockTime = 0;

  function showStep() {
    const lesson = lessons[step];
    progress.value = step;
    count.textContent = `${step + 1} / ${lessons.length}`;
    title.textContent = lesson.title;
    instruction.textContent = lesson.instruction;
  }

  function cancel() {
    if (step < 0) return;
    step = -1;
    view.hidden = true;
    document.body.classList.remove('shrine-tutorial-active');
    combat.setPractice(false);
    combat.setTrialWeapon(null);
  }
  exit.addEventListener('click', cancel);

  function advance() {
    blockTime = 0;
    if (++step < lessons.length) { showStep(); return; }
    completed = true;
    cancel();
    onComplete();
  }

  return {
    start() {
      if (completed || step >= 0) return false;
      step = 0;
      blockTime = 0;
      combat.setPractice(true);
      combat.setTrialWeapon('bat');
      progress.max = lessons.length;
      showStep();
      view.hidden = false;
      document.body.classList.add('shrine-tutorial-active');
      return true;
    },
    update(dt) {
      const lesson = lessons[step];
      if (!lesson || lesson.move === 'switch') return;
      const action = combat.practiceAction;
      const matched = action?.weapon === lesson.weapon && action.move === lesson.move;
      if (lesson.move === 'block') {
        blockTime = matched ? blockTime + dt : 0;
        if (blockTime >= 0.22) advance();
        return;
      }
      if (!matched || action.jumped !== !!lesson.jump) return;
      if (lesson.charge === 'tap' && action.charged) return;
      if (lesson.charge === 'hold' && action.charge < 0.35) return;
      advance();
    },
    switchWeapon() {
      if (lessons[step]?.move !== 'switch') return;
      combat.cancelInput();
      combat.setTrialWeapon('sword');
      advance();
    },
    cancel,
    get active() { return step >= 0; }
  };
}
