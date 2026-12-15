const objectives = [
  { id: 'burton', instruction: 'Visit the east side of Burton Tower',
    clue: 'The clocks have four faces, but only one has a doorway below it. Stand outside that door.',
    answer: { x: 797.3, z: 13.5, radius: 3 } }, // north door, campus-landmarks.js
  { id: 'diag', instruction: 'Visit the Diag campus walk',
    clue: 'Where the campus paths meet, a bronze letter lies underfoot. Stand beside the Block M.',
    answer: { x: 839.5, z: 300.5, radius: 4 } }, // granite inlay, diag-m.js
  { id: 'graffiti', instruction: 'Visit Graffiti Alley on Liberty',
    clue: 'Even the trash can wears graffiti here. Find it halfway down the alley.',
    answer: { x: 485.5, z: 9, radius: 2.5 } } // beside the painted can, graffiti-alley.js
];

export class LandmarkWalk {
  constructor(landmarks, viewpoints) {
    this.stops = objectives.map(({ id, instruction, clue, answer }) => {
      const { x, z } = viewpoints[id];
      const { name } = landmarks.find((place) => place.id === id);
      return { x, z, name, instruction, clue, answer };
    });
    this.completed = 0;
    this.active = false;
  }

  start(mode = 'walk') {
    const previous = this.stops;
    const remaining = [...previous];
    const route = [];
    while (remaining.length) {
      // On replay the player may still be at the last stop. Leave it out of the first draw.
      const choices = this.completed && !route.length ? remaining.length - 1 : remaining.length;
      const index = Math.floor(Math.random() * choices);
      route.push(remaining.splice(index, 1)[0]);
    }
    if (this.completed && route.every((stop, i) => stop === previous[i])) {
      [route[1], route[2]] = [route[2], route[1]];
    }
    this.stops = route;
    this.completed = 0;
    this.active = true;
    this.mode = mode;
    this.searching = false;
  }

  get target() {
    return this.active ? this.stops[this.completed] : null;
  }

  update(position, onFoot) {
    const stop = this.target;
    if (!stop || this.searching || !onFoot || Math.hypot(position.x - stop.x, position.z - stop.z) > 25) return null;
    if (this.mode === 'hunt') {
      this.searching = true;
      return `Clue unlocked\n${stop.name}`;
    }
    return this.advance();
  }

  checkClue(position, onFoot) {
    if (!this.searching || !onFoot) return null;
    const { x, z, radius } = this.target.answer;
    if (Math.hypot(position.x - x, position.z - z) > radius) return null;
    return this.advance();
  }

  advance() {
    const stop = this.target;
    this.completed++;
    this.active = this.completed < this.stops.length;
    this.searching = false;
    const heading = !this.active ? 'Mission complete' : this.mode === 'hunt' ? 'Clue solved' : 'Objective complete';
    return `${heading} · ${this.completed}/${this.stops.length}\n${stop.name}`;
  }
}
