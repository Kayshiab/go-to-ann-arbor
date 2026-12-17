import { drawEdgeArrow } from './campus-scanner.js';

function practiceMap(shuttle) {
  const canvas = document.createElement('canvas');
  canvas.width = 600;
  canvas.height = 224;
  canvas.style.cssText = 'display:block;width:100%;max-width:420px;height:auto;border-radius:8px';
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', shuttle ? 'Shuttle arrow on the right edge of the practice map' :
    'Two routes from you to the stop. Upper path 420 metres, lower path 310 metres.');
  const ctx = canvas.getContext('2d');
  ctx.scale(2, 2);
  ctx.fillStyle = '#16232e';
  ctx.fillRect(0, 0, 300, 112);
  ctx.strokeStyle = '#33424e';
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (let x = 18; x < 300; x += 36) { ctx.moveTo(x, 0); ctx.lineTo(x, 112); }
  for (let y = 20; y < 112; y += 18) { ctx.moveTo(0, y); ctx.lineTo(300, y); }
  ctx.stroke();
  const routes = [
    { color: '#78cdff', label: '420 m', labelY: 16, path: [[54,56],[54,20],[162,20],[162,38],[234,38],[234,56]] },
    { color: '#ffcb55', label: '310 m', labelY: 103, path: [[54,56],[54,74],[234,74],[234,56]] }
  ];
  ctx.font = 'bold 12px system-ui';
  for (const route of routes) {
    ctx.beginPath();
    ctx.strokeStyle = ctx.fillStyle = route.color;
    ctx.lineWidth = 3;
    route.path.forEach(([x,y], i) => { if (i) ctx.lineTo(x,y); else ctx.moveTo(x,y); });
    ctx.stroke();
    ctx.fillText(route.label, 104, route.labelY);
  }
  ctx.fillStyle = '#fff';
  for (const [x, label] of [[54, 'You'], [234, 'Stop']]) {
    ctx.beginPath(); ctx.arc(x, 56, 5, 0, Math.PI * 2); ctx.fill();
    ctx.fillText(label, x + 9, 60);
  }
  if (shuttle) drawEdgeArrow(ctx, 291, 56, 0, '#ffcb55');
  return canvas;
}

function open({ body, progress }) {
  let card = 0;
  function show() {
    const first = card === 0;
    const question = document.createElement('p');
    question.textContent = first ? 'Meet the campus shuttle. Which walking route to the stop is shorter?' :
      'The shuttle is outside this map. Which side of you is it on?';
    const feedback = document.createElement('p');
    feedback.setAttribute('role', 'status');
    feedback.textContent = first ? '' : '310 m is shorter. Measure along the streets you will walk.';
    body.replaceChildren(question, practiceMap(!first), feedback);
    const answers = first ? ['Upper · 420 m', 'Lower · 310 m'] : ['Left', 'Right'];
    for (const [i, label] of answers.entries()) {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = label;
      button.onclick = () => {
        if (i === 0) {
          feedback.textContent = first ? 'That route takes 420 m. Compare the distances along the streets.' :
            'Follow the arrowhead on the edge of the map. Which way does it point?';
        } else if (first) {
          card++;
          show();
        } else {
          const earned = progress.complete('reading-city');
          feedback.textContent = 'Class complete. The arrow points right toward the shuttle beyond the map. ' +
            (earned ? 'You earned 1 Academics point.' : 'You already earned this class point.');
          body.replaceChildren(feedback);
        }
      };
      body.append(button);
    }
    body.querySelector('button').focus();
  }
  show();
}

export const activities = [{ id: 'east-hall', branch: 'academics', name: 'East Hall · Reading the City', x: 1128, z: 433, open }];
