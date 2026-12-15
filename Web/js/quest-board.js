import * as THREE from 'three/webgpu';

const STORAGE_KEY = 'go-to-ann-arbor:quests:v1';
const QUESTS = [
  ['visit-burton', 'visit', 'burton'],
  ['visit-gallup', 'visit', 'gallup'],
  ['visit-stadium', 'visit', 'stadium'],
  ['visit-diag', 'visit', 'diag'],
  ['visit-arb', 'visit', 'arb'],
  ['photo-burton', 'photo', 'burton'],
  ['photo-hill', 'photo', 'hill'],
  ['photo-stadium', 'photo', 'stadium'],
  ['photo-union', 'photo', 'union'],
  ['photo-yost', 'photo', 'yost']
].map(([id, kind, landmarkId]) => ({ id, kind, landmarkId }));

let memoryOnly = false;
let memoryState = null;
let storageWarningAnnounced = false;

const emptyState = (questScore = 0) => ({ currentQuestId: null, status: 'empty', usedQuestIds: [], questScore, activeStartedAt: null });
const copyState = (state) => ({ ...state, usedQuestIds: [...state.usedQuestIds] });

function eligibleTargets(landmarks, groundHeight) {
  const counts = new Map();
  for (const landmark of landmarks || []) counts.set(landmark?.id, (counts.get(landmark?.id) || 0) + 1);
  const byId = new Map();
  for (const landmark of landmarks || []) {
    if (typeof landmark?.id === 'string' && counts.get(landmark.id) === 1) byId.set(landmark.id, landmark);
  }
  return new Map(QUESTS.flatMap((quest) => {
    const landmark = byId.get(quest.landmarkId);
    if (!landmark || typeof landmark.name !== 'string' || !landmark.name.trim()
      || !Number.isFinite(landmark.x) || !Number.isFinite(landmark.z)) return [];
    let y;
    try { y = groundHeight(landmark.x, landmark.z); } catch { return []; }
    if (!Number.isFinite(y)) return [];
    return [[quest.id, { ...quest, name: landmark.name, x: landmark.x, z: landmark.z, groundY: y }]];
  }));
}

function createNoopManager() {
  return {
    update() {}, takePhoto() { return Promise.resolve(false); }, captureRenderedFrame() {},
    invalidatePhoto() {}, close() {}, destroy() {}
  };
}

export function createQuestManager({ button, panel, landmarks, groundHeight, announce } = {}) {
  const actionElements = panel ? [...panel.querySelectorAll('[data-quest-action]')] : [];
  const actions = Object.fromEntries(actionElements
    .map((element) => [element.dataset.questAction, element]));
  const prompt = panel?.querySelector('[data-quest-prompt]');
  const scoreDisplay = panel?.querySelector('[data-quest-score]');
  const statusEl = panel?.querySelector('[data-quest-status]');
  const heading = panel?.querySelector('#quest-heading');
  const targets = eligibleTargets(landmarks, groundHeight || (() => NaN));
  const eligibleIds = [...targets.keys()];
  const canOpen = () => !document.body.classList.contains('hud-minimized')
    && document.getElementById('fullmap-modal')?.classList.contains('hidden') !== false;
  if (!button || !panel || !prompt || !scoreDisplay || !statusEl || !heading
    || !['get', 'photo', 'done', 'skip', 'next', 'close'].every((key) => actions[key])) {
    if (button) button.disabled = true;
    announce?.('Quests are unavailable');
    return createNoopManager();
  }

  let state = emptyState();
  let instanceToken = 0;
  let captureNonce = 0;
  let pendingCapture = null;
  let destroyed = false;
  let photoUnavailable = typeof document.createElement('canvas').toBlob !== 'function';
  let lastMessage = '';

  const validId = (id) => targets.has(id);
  const warnStorage = () => {
    if (storageWarningAnnounced) return;
    storageWarningAnnounced = true;
    announceMessage('Quest state is temporary for this tab');
  };
  function normalize(raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return emptyState();
    const questScore = Number.isSafeInteger(raw.questScore) && raw.questScore >= 0 ? raw.questScore : 0;
    const allowedStatuses = new Set(['empty', 'active', 'verified', 'self-reported']);
    if (!allowedStatuses.has(raw.status) || !Array.isArray(raw.usedQuestIds)) return emptyState(questScore);
    const used = [...new Set(raw.usedQuestIds.filter((id) => typeof id === 'string' && validId(id)))];
    const id = typeof raw.currentQuestId === 'string' ? raw.currentQuestId : null;
    if (raw.status === 'empty') return id === null
      ? { currentQuestId: null, status: 'empty', usedQuestIds: used, questScore, activeStartedAt: null }
      : emptyState(questScore);
    if (!validId(id)) return emptyState(questScore);
    if (raw.status === 'active' && used.includes(id)) return emptyState(questScore);
    if ((raw.status === 'verified' || raw.status === 'self-reported') && !used.includes(id)) return emptyState(questScore);
    if (raw.status !== 'active' && raw.activeStartedAt != null) return emptyState(questScore);
    const activeStartedAt = raw.status === 'active'
      ? (Number.isFinite(raw.activeStartedAt) && raw.activeStartedAt > 0 ? raw.activeStartedAt : Date.now())
      : null;
    return { currentQuestId: id, status: raw.status, usedQuestIds: used, questScore, activeStartedAt };
  }
  function loadState() {
    if (memoryOnly) return normalize(memoryState || emptyState());
    let raw;
    try {
      raw = localStorage.getItem(STORAGE_KEY);
    } catch {
      memoryOnly = true;
      memoryState = emptyState();
      warnStorage();
      return emptyState();
    }
    if (raw == null) return emptyState();
    let restored;
    try { restored = normalize(JSON.parse(raw)); }
    catch { restored = emptyState(); }
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(restored)); }
    catch {
      memoryOnly = true;
      memoryState = copyState(restored);
      warnStorage();
    }
    return restored;
  }
  function saveState() {
    memoryState = copyState(state);
    if (memoryOnly) return;
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); }
    catch {
      memoryOnly = true;
      warnStorage();
    }
  }
  function announceMessage(message) {
    lastMessage = message;
    if (statusEl) statusEl.textContent = message;
    announce?.(message);
  }
  function activeQuest() { return targets.get(state.currentQuestId) || null; }
  function questText(quest) {
    return quest.kind === 'visit' ? `Visit ${quest.name}` : `Frame ${quest.name} in a photo`;
  }
  function showAction(name, visible) {
    const element = actions[name];
    if (element) element.hidden = !visible;
  }
  function refreshUI() {
    const quest = activeQuest();
    button.disabled = eligibleIds.length === 0;
    button.setAttribute('aria-expanded', String(!panel.hidden));
    scoreDisplay.textContent = `Quest Score: ${state.questScore.toLocaleString('en-US')}`;
    if (state.status === 'empty') prompt.textContent = eligibleIds.length ? 'Choose a quest to explore the city.' : 'No quests available.';
    else if (quest && state.status === 'active') prompt.textContent = questText(quest);
    else if (quest && state.status === 'verified') prompt.textContent = `Completed: ${questText(quest)}`;
    else if (quest && state.status === 'self-reported') prompt.textContent = `Marked done: ${questText(quest)}`;
    showAction('get', state.status === 'empty' && eligibleIds.length > 0);
    showAction('photo', state.status === 'active' && quest?.kind === 'photo');
    actions.photo.disabled = photoUnavailable || !!pendingCapture;
    if (photoUnavailable && state.status === 'active' && quest?.kind === 'photo') actions.photo.title = 'Photo capture is unavailable in this browser';
    else actions.photo.removeAttribute('title');
    showAction('done', state.status === 'active');
    showAction('skip', state.status === 'active');
    showAction('next', state.status === 'verified' || state.status === 'self-reported');
    if (statusEl.textContent !== lastMessage) statusEl.textContent = lastMessage;
  }
  function saveAndRender() { saveState(); refreshUI(); }
  function cancelCapture() {
    const capture = pendingCapture;
    if (!capture) return;
    pendingCapture = null;
    captureNonce++;
    clearTimeout(capture.timer);
    actions.photo.disabled = photoUnavailable;
    capture.resolve(false);
  }
  function invalidateInstance() {
    instanceToken++;
    cancelCapture();
  }
  function markCompleted(status) {
    const id = state.currentQuestId;
    if (!validId(id) || state.status !== 'active') return;
    invalidateInstance();
    if (!state.usedQuestIds.includes(id)) state.usedQuestIds.push(id);
    const elapsedSeconds = Math.max(0, Math.floor((Date.now() - state.activeStartedAt) / 1000));
    const speedBonus = Math.max(0, 60 - elapsedSeconds);
    state.questScore = Math.min(Number.MAX_SAFE_INTEGER, state.questScore + 100 + speedBonus);
    state.activeStartedAt = null;
    state.status = status;
    saveAndRender();
    announceMessage(status === 'verified' ? 'Quest verified' : 'Marked done by you');
  }
  function drawNext(lastId = null) {
    let available = eligibleIds.filter((id) => !state.usedQuestIds.includes(id));
    if (!available.length) {
      state.usedQuestIds = lastId ? [lastId] : [];
      available = eligibleIds.filter((id) => !state.usedQuestIds.includes(id));
      if (!available.length) {
        state.usedQuestIds = [];
        available = [...eligibleIds];
      }
    }
    if (!available.length) {
      invalidateInstance();
      state = emptyState();
      saveAndRender();
      announceMessage('No quests available');
      return;
    }
    invalidateInstance();
    const selected = available[Math.floor(Math.random() * available.length)];
    state.currentQuestId = selected;
    state.status = 'active';
    state.activeStartedAt = Date.now();
    saveAndRender();
  }
  function startQuest() {
    if (state.status !== 'empty' || !eligibleIds.length) return;
    drawNext();
  }
  function skipQuest() {
    if (state.status !== 'active') return;
    const skippedId = state.currentQuestId;
    if (!state.usedQuestIds.includes(skippedId)) state.usedQuestIds.push(skippedId);
    state.currentQuestId = skippedId;
    drawNext(skippedId);
  }
  function close(returnFocus = true) {
    invalidateInstance();
    panel.hidden = true;
    panel.inert = true;
    button.setAttribute('aria-expanded', 'false');
    if (returnFocus && button.isConnected && !button.disabled && !document.body.classList.contains('hud-minimized')) button.focus();
    refreshUI();
  }
  function open() {
    if (destroyed || !eligibleIds.length || (canOpen && !canOpen())) return;
    panel.hidden = false;
    panel.inert = false;
    button.setAttribute('aria-expanded', 'true');
    heading.focus();
  }
  function onToggle() {
    if (panel.hidden) open(); else close();
  }
  function onAction(event) {
    const action = event.currentTarget.dataset.questAction;
    if (action === 'get') startQuest();
    else if (action === 'photo') takePhoto();
    else if (action === 'done') markCompleted('self-reported');
    else if (action === 'skip') skipQuest();
    else if (action === 'next' && (state.status === 'verified' || state.status === 'self-reported')) drawNext(state.currentQuestId);
    else if (action === 'close') close();
  }
  function onKeydown(event) {
    if (event.key !== 'Escape' || panel.hidden || !panel.contains(document.activeElement) || (canOpen && !canOpen())) return;
    event.preventDefault();
    event.stopPropagation();
    close();
  }
  button.addEventListener('click', onToggle);
  for (const action of Object.values(actions)) action.addEventListener('click', onAction);
  window.addEventListener('keydown', onKeydown, true);

  state = loadState();
  instanceToken++;
  if (!eligibleIds.length) announceMessage('No quests available');
  else if (photoUnavailable) announceMessage('Photo capture failed');
  refreshUI();
  if (photoUnavailable) actions.photo.title = 'Photo capture is unavailable in this browser';

  function update(playerPosition, _camera) {
    if (destroyed || state.status !== 'active') return;
    const quest = activeQuest();
    if (!quest || quest.kind !== 'visit' || !Number.isFinite(playerPosition?.x) || !Number.isFinite(playerPosition?.z)) return;
    if (Math.hypot(playerPosition.x - quest.x, playerPosition.z - quest.z) <= 30) markCompleted('verified');
  }
  function takePhoto() {
    const quest = activeQuest();
    if (destroyed || state.status !== 'active' || quest?.kind !== 'photo' || pendingCapture) return Promise.resolve(false);
    if (typeof document.createElement('canvas').toBlob !== 'function') {
      photoUnavailable = true;
      refreshUI();
      announceMessage('Photo capture failed');
      return Promise.resolve(false);
    }
    const nonce = ++captureNonce;
    return new Promise((resolve) => {
      const capture = { nonce, token: instanceToken, resolve, timer: null };
      capture.timer = setTimeout(() => {
        if (pendingCapture !== capture) return;
        pendingCapture = null;
        captureNonce++;
        actions.photo.disabled = photoUnavailable;
        announceMessage('Photo capture failed');
        capture.resolve(false);
      }, 5000);
      pendingCapture = capture;
      actions.photo.disabled = true;
    });
  }
  function captureRenderedFrame(canvas, camera) {
    const capture = pendingCapture;
    if (!capture || destroyed) return;
    if (capture.token !== instanceToken || capture.nonce !== captureNonce || state.status !== 'active') {
      cancelCapture();
      return;
    }
    const quest = activeQuest();
    if (!quest || quest.kind !== 'photo' || !canvas || typeof canvas.toBlob !== 'function' || !camera) {
      pendingCapture = null;
      clearTimeout(capture.timer);
      photoUnavailable = true;
      refreshUI();
      announceMessage('Photo capture failed');
      capture.resolve(false);
      return;
    }
    camera.updateMatrixWorld(true);
    camera.updateProjectionMatrix();
    const generation = capture.token;
    const projectionScreen = new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    const frustum = new THREE.Frustum().setFromProjectionMatrix(projectionScreen, camera.coordinateSystem, camera.reversedDepth);
    const anchor = new THREE.Vector3(quest.x, quest.groundY + 10, quest.z);
    const framed = frustum.containsPoint(anchor);
    const cameraSnapshot = camera.matrixWorldInverse.clone();
    const projectionSnapshot = camera.projectionMatrix.clone();
    const width = canvas.width, height = canvas.height;
    if (!(width > 0 && height > 0) || !cameraSnapshot.elements.every(Number.isFinite) || !projectionSnapshot.elements.every(Number.isFinite)) {
      pendingCapture = null;
      clearTimeout(capture.timer);
      actions.photo.disabled = photoUnavailable;
      announceMessage('Photo capture failed');
      capture.resolve(false);
      return;
    }
    try {
      canvas.toBlob((blob) => {
        if (pendingCapture !== capture || capture.nonce !== captureNonce || capture.token !== instanceToken || destroyed) return;
        pendingCapture = null;
        clearTimeout(capture.timer);
        actions.photo.disabled = photoUnavailable;
        if (!blob) {
          announceMessage('Photo capture failed');
          capture.resolve(false);
          return;
        }
        // The blob is evidence of a successful transient capture only; it is never stored or inspected.
        if (!framed) {
          announceMessage('Move the target into view');
          capture.resolve(false);
          return;
        }
        markCompleted('verified');
        capture.resolve(true);
      }, 'image/png');
    } catch {
      if (pendingCapture === capture) {
        pendingCapture = null;
        clearTimeout(capture.timer);
        actions.photo.disabled = photoUnavailable;
        announceMessage('Photo capture failed');
        capture.resolve(false);
      }
    }
  }
  function destroy() {
    if (destroyed) return;
    close(false);
    destroyed = true;
    button.removeEventListener('click', onToggle);
    for (const action of Object.values(actions)) action.removeEventListener('click', onAction);
    window.removeEventListener('keydown', onKeydown, true);
  }

  function invalidatePhoto() { cancelCapture(); }

  return { update, takePhoto, captureRenderedFrame, invalidatePhoto, close, destroy };
}
