// Walkable arrival paths at the Diag and Burton Tower.
export const student = { x: 845.6, z: 289 };
export const backpack = { x: 861.5, z: -0.4 };

export class BackpackQuest {
  stage = 'available';

  get studentMarked() {
    return ['available', 'choosing', 'carrying'].includes(this.stage);
  }

  get destination() {
    if (this.stage === 'searching') return backpack;
    if (this.stage === 'carrying') return student;
    return null;
  }

  actionNear(position) {
    const target = this.destination || student;
    if (Math.hypot(position.x - target.x, position.z - target.z) > 5.5) return '';
    switch (this.stage) {
      case 'available': return 'Talk to student';
      case 'searching': return 'Pick up backpack';
      case 'carrying': return 'Return backpack';
      default: return '';
    }
  }

  interact(position) {
    switch (this.actionNear(position)) {
      case 'Talk to student': this.stage = 'choosing'; break;
      case 'Pick up backpack': this.stage = 'carrying'; break;
      case 'Return backpack': this.stage = 'complete'; break;
    }
  }

  answer(accepted) {
    if (this.stage === 'choosing') this.stage = accepted ? 'searching' : 'available';
  }
}
