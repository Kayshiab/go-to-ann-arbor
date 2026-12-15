export const RUN_SPEED = 12 * 0.44704; // 12 mph in metres per second
export const SPRINT_SPEED = RUN_SPEED * 2;
const SPRINT_SECONDS = 3;
const RECOVERY_SECONDS = 4;

export function resetSprint(person) {
  person.sprintStamina = 1;
  person.sprintExhausted = false;
  person.sprinting = false;
}

export function updateSprint(person, dt, requested, eligible = true) {
  if (!requested || person.sprintStamina === 1) person.sprintExhausted = false;
  person.sprinting = requested && eligible && !person.sprintExhausted && person.sprintStamina > 0;
  if (person.sprinting) {
    person.sprintStamina = Math.max(0, person.sprintStamina - dt / SPRINT_SECONDS);
    if (person.sprintStamina <= 1e-6) {
      person.sprintStamina = 0;
      person.sprintExhausted = true;
    }
  } else {
    person.sprintStamina = Math.min(1, person.sprintStamina + dt / RECOVERY_SECONDS);
  }
}
