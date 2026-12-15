// The simulation gives each local player a separate balance and reserves one
// bank attempt for the first eligible player until that attempt resolves.
export const BANK_ROBBERY_RULES = Object.freeze({
  openSeconds: 1.65,
  warningSeconds: 6,
  escapeSeconds: 5,
  cooldownSeconds: 24,
  escapeRadius: 38,
  reward: 500
});

export function createBankRobbery(rules = BANK_ROBBERY_RULES) {
  const balances = [0, 0];
  const cooldowns = new Map();
  let attempt = null;
  let events = [];

  function guardState(state) {
    if (state.alerted) return 'alert';
    return state.warning > 0 ? 'warning' : 'idle';
  }

  function close(outcome) {
    const { owner, branchId, credit } = attempt;
    const deducted = outcome === 'captured' || outcome === 'abandoned' ? credit : 0;
    balances[owner] -= deducted;
    cooldowns.set(branchId, rules.cooldownSeconds);
    events.push({ type: 'outcome', player: owner, branchId, outcome, amount: deducted });
    attempt = null;
  }

  function reserve(players) {
    // Array order intentionally gives player one the simultaneous-start tie.
    const owner = players.findIndex(player => player?.pressed && player.branchId &&
      player.inReach && !player.abandoned && !player.exitRequested && !cooldowns.has(player.branchId));
    if (owner < 0) return;
    attempt = {
      owner, branchId: players[owner].branchId, phase: 'opening',
      opening: 0, warning: 0, escape: 0, credit: 0,
      alerted: false, openingHold: true, needsRelease: false
    };
  }

  function updateLobby(state, player, dt) {
    const { owner, branchId } = state;
    if (!state.alerted) {
      state.warning = player.inWarningZone ? state.warning + dt : 0;
      if (state.warning >= rules.warningSeconds) {
        state.alerted = true;
        events.push({ type: 'alert', player: owner, branchId });
      }
    }

    if (state.phase === 'opening') {
      if (!player.held || !player.inReach) {
        state.opening = 0;
        state.openingHold = false;
      } else {
        if (player.pressed) state.openingHold = true;
        if (state.openingHold) state.opening += dt;
        if (state.opening >= rules.openSeconds) {
          state.phase = 'open';
          state.needsRelease = true;
        }
      }
    } else if (state.phase === 'open') {
      // An opening hold cannot turn into a pickup. Only a new action can take cash.
      if (player.pressed && player.inReach && !state.needsRelease) {
        state.phase = 'collected';
        state.credit = rules.reward;
        balances[owner] += state.credit;
        events.push({ type: 'cash', player: owner, branchId, amount: state.credit });
      } else if (!player.held) {
        state.needsRelease = false;
      }
    }
  }

  function update(dt, players) {
    for (const [branchId, remaining] of cooldowns) {
      if (remaining > dt) cooldowns.set(branchId, remaining - dt);
      else cooldowns.delete(branchId);
    }
    if (!attempt) reserve(players);
    if (!attempt) return;
    const state = attempt;
    const player = players[state.owner];
    if (!player || player.abandoned) {
      close('abandoned');
      return;
    }
    if (state.phase !== 'getaway') {
      const inLobby = player.branchId === state.branchId;
      if (inLobby) updateLobby(state, player, dt);
      if (inLobby && !player.exitRequested) return;
      if (!state.credit && !state.alerted) {
        close('left-empty');
        return;
      }
      state.phase = 'getaway';
      // On a doorway update, convert to getaway only after processing the
      // pre-exit guard and cash state. The next update has an outdoor position.
      return;
    }
    if (player.captured && state.alerted) {
      close('captured');
      return;
    }
    if (player.branchId || !player.outsideBoundary || (state.alerted && player.responderInRange)) {
      state.escape = 0;
      return;
    }
    state.escape += dt;
    if (!state.alerted || state.escape >= rules.escapeSeconds) {
      close(state.credit ? 'escaped' : 'escaped-empty');
    }
  }

  function abandon(player) {
    if (attempt?.owner === player) close('abandoned');
  }

  function reset() {
    attempt = null;
    balances.fill(0);
    cooldowns.clear();
    events = [];
  }

  return {
    update,
    abandon,
    reset,
    cancelOpening() {
      if (attempt?.phase === 'opening') {
        attempt.opening = 0;
        attempt.openingHold = false;
      }
      if (attempt?.phase === 'open') attempt.needsRelease = false;
    },
    depart(player) {
      abandon(player);
      balances[player] = 0;
    },
    balance(player) { return balances[player]; },
    getAttempt() {
      if (!attempt) return null;
      const { owner, branchId, phase, opening, warning, escape, credit, alerted } = attempt;
      return { owner, branchId, phase, credit, alerted, guardState: guardState(attempt),
        openProgress: Math.min(1, opening / rules.openSeconds),
        warningProgress: Math.min(1, warning / rules.warningSeconds),
        escapeProgress: Math.min(1, escape / rules.escapeSeconds) };
    },
    getBranch(branchId) {
      const state = attempt?.branchId === branchId ? attempt : null;
      return {
        safe: state?.credit ? 'empty' : state?.phase === 'open' ? 'open' : 'closed',
        guardState: state ? guardState(state) : 'idle',
        cooldownRemaining: cooldowns.get(branchId) ?? 0
      };
    },
    takeEvents() {
      const queued = events;
      events = [];
      return queued;
    },
    snapshot() {
      // Lamp restores visitors to the street. Keep rewards from completed
      // getaways and settle any in-flight attempt as abandonment in the copy.
      const settled = [...balances];
      const remaining = new Map(cooldowns);
      if (attempt) {
        settled[attempt.owner] -= attempt.credit;
        remaining.set(attempt.branchId, rules.cooldownSeconds);
      }
      return { balances: settled, cooldowns: [...remaining] };
    },
    restore(state) {
      reset();
      for (let player = 0; player < balances.length; player++) {
        const balance = state?.balances?.[player];
        if (Number.isFinite(balance) && balance >= 0) balances[player] = balance;
      }
      if (!Array.isArray(state?.cooldowns)) return;
      for (const entry of state.cooldowns) {
        if (!Array.isArray(entry)) continue;
        const [branchId, remaining] = entry;
        if (typeof branchId === 'string' && Number.isFinite(remaining) && remaining > 0) {
          cooldowns.set(branchId, Math.min(remaining, rules.cooldownSeconds));
        }
      }
    }
  };
}
