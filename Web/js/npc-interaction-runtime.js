// Small runtime controller for the NPC interaction glue used by main.js. Game systems and UI stay injected so the
// target/action lifecycle can be unit-tested without booting the browser game.
export function createNpcInteractionRuntime({
  getPedestrians,
  getPlayer,
  canPlayerTalk,
  findTalkTarget,
  chooseDialogueLine,
  beginPlayerConversation,
  endPlayerConversation,
  showDialogue,
  hideDialogue,
  maxConversationDistance = 4.5
}) {
  let talkTarget = null;
  let activeConversation = null;
  let previousLine = null;

  function endConversation() {
    const session = activeConversation;
    if (!session) return false;
    activeConversation = null;
    endPlayerConversation(session.pedestrian);
    hideDialogue?.(session.notice);
    return true;
  }

  function beginConversation() {
    const pedestrian = talkTarget?.pedestrian;
    if (!pedestrian || !canPlayerTalk()) return false;
    const line = chooseDialogueLine(previousLine);
    if (!line || !beginPlayerConversation(pedestrian)) return false;
    previousLine = line;
    const notice = `Pedestrian: ${line}`;
    activeConversation = { pedestrian, line, notice };
    showDialogue?.(notice, activeConversation);
    return true;
  }

  function update() {
    const player = getPlayer();
    if (activeConversation) {
      const target = activeConversation.pedestrian;
      const x = player?.position?.x ?? player?.x;
      const z = player?.position?.z ?? player?.z;
      const distance = Math.hypot(x - target.x, z - target.z);
      if (!canPlayerTalk() || !target.placed || !target.playerConversation || target.ragdoll
        || !Number.isFinite(distance) || distance > maxConversationDistance) endConversation();
    }
    talkTarget = canPlayerTalk() ? findTalkTarget(getPedestrians(), player) : null;
    return talkTarget;
  }

  // true means main.js should stop here; false lets its existing get-in/out handling continue unchanged.
  function handleAction() {
    if (activeConversation) return endConversation();
    if (talkTarget && beginConversation()) return true;
    return false;
  }

  return {
    get talkTarget() { return talkTarget; },
    get activeConversation() { return activeConversation; },
    get actionLabel() { return activeConversation ? 'Stop talking' : talkTarget ? 'Talk' : ''; },
    update,
    handleAction,
    endConversation
  };
}
