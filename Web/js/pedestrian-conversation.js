// Dependency-free state and facing helpers used by pedestrian-system.js. Keeping these small makes the walking
// conversation behavior testable without constructing the game's WebGL crowd and terrain systems.

export function canBeginPedestrianConversation(pedestrian, { activePedestrian, mode, player, clock, diveDuration }) {
  return !!pedestrian
    && !(activePedestrian && activePedestrian !== pedestrian)
    && pedestrian.placed
    && !pedestrian.ragdoll
    && !pedestrian.seat
    && !pedestrian.node
    && !pedestrian.conversation
    && !pedestrian.playerConversation
    && mode === 'person'
    && player?.active
    && player.mode === 'person'
    && !player.entity?.fallen
    && !(clock < pedestrian.avoidUntil)
    && !pedestrian.dodgeTarget
    && !(clock - pedestrian.diveStart < diveDuration);
}

export function beginPedestrianConversation(pedestrian, clock) {
  pedestrian.playerConversation = true;
  pedestrian.v = 0;
  pedestrian.pause = 0;
  pedestrian.socialTime = Math.max(pedestrian.socialTime, clock + 8);
}

export function holdPedestrianConversation(pedestrian) {
  if (!pedestrian?.playerConversation) return false;
  pedestrian.v = 0;
  return true;
}

export function endPedestrianConversation(pedestrian, clock) {
  if (!pedestrian?.playerConversation) return false;
  pedestrian.playerConversation = false;
  pedestrian.v = 0;
  pedestrian.pause = 0;
  pedestrian.socialTime = Math.max(pedestrian.socialTime, clock + 8);
  return true;
}

// This angle is passed to PersonRig.update by renderPed, which applies the visible body orientation.
export function pedestrianConversationHeading(pedestrian, player) {
  if (!pedestrian?.playerConversation || !player?.active || player.mode !== 'person') return null;
  return Math.atan2(player.x - pedestrian.x, player.z - pedestrian.z);
}

// Public begin/end API used by pedestrian-system.js. The context stays live because player mode, position and the
// pedestrian clock change every frame; a single active slot prevents accidentally freezing multiple crowd agents.
export function createPedestrianConversationApi(getContext) {
  let activePedestrian = null;
  return {
    begin(pedestrian) {
      const context = getContext();
      if (!canBeginPedestrianConversation(pedestrian, { ...context, activePedestrian })) return false;
      activePedestrian = pedestrian;
      beginPedestrianConversation(pedestrian, context.clock);
      return true;
    },
    end(pedestrian) {
      if (!endPedestrianConversation(pedestrian, getContext().clock)) return false;
      if (activePedestrian === pedestrian) activePedestrian = null;
      return true;
    }
  };
}
