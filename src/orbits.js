const canvas = document.querySelector('canvas');
const ctx = canvas.getContext('2d');
const planets = [...document.querySelectorAll('nav a[href^="#"]:not(.sun)')];
const dialog = document.querySelector('dialog');
const portrait = document.querySelector('#portrait');
const motion = document.querySelector('#motion');
const clock = document.querySelector('time');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
let paused = reduced.matches;
// A shared period keeps the three navigation targets separated.
const orbitSeconds = 8 * 60;
const targets = planets.map(planet => planet.closest('.earth-group') || planet);
let width, height, stars, elapsed = 0, orbitTime = 0, last = 0, frame;
let mouseX = 0, mouseY = 0, x = 0, y = 0;

function resize() {
  width = innerWidth;
  height = innerHeight;
  const ratio = Math.min(devicePixelRatio, 2);
  canvas.width = width * ratio;
  canvas.height = height * ratio;
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  stars = Array.from({length: Math.min(1400, 180 + width * height / 1400)}, () => ({
    x: Math.random() * width, y: Math.random() * height,
    radius: .35 + Math.random() ** 4 * 1.12,
    phase: Math.random() * 6.28, speed: .35 + Math.random()
  }));
  draw();
}

function draw() {
  ctx.clearRect(0, 0, width, height);
  ctx.save();
  for (const star of stars) {
    const r = star.radius;
    const sx = star.x + x * r, sy = star.y + y * r;
    ctx.globalAlpha = .56 + .36 * Math.sin(elapsed * star.speed + star.phase);
    ctx.fillStyle = star.speed > 1.1 ? '#ffdfb2' : '#c4dbff';
    ctx.beginPath();
    ctx.arc(sx, sy, r, 0, 2 * Math.PI);
    ctx.fill();
    if (r > 1.41) {
      ctx.fillRect(sx - 4, sy - .35, 8, .7);
      ctx.fillRect(sx - .35, sy - 4, .7, 8);
    }
  }
  ctx.restore();

  const narrow = width < height * .95;
  const tilt = narrow ? 0 : -.14;
  const span = Math.min(width, height * 2.15);
  const margin = height <= 500 ? 42 : 66;
  const vertical = Math.min(height, width * 1.94, (height / 2 - margin) / .402);
  const angles = narrow ? [1.05, 4.08, -.89] : [.89, 3.97, -.54];
  ctx.save();
  ctx.translate(width / 2, height / 2);
  ctx.rotate(tilt);
  targets.forEach((target, i) => {
    const a = Math.min(span * [.205, .335, .434][i], width / 2 - 46);
    const b = vertical * [.212, .31, .402][i];
    ctx.beginPath();
    ctx.ellipse(0, 0, a, b, 0, 0, Math.PI * 2);
    ctx.strokeStyle = '#bdc9ec38';
    ctx.lineWidth = .8;
    ctx.stroke();
    ctx.setLineDash([1, 14]);
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#dfe5ff50';
    ctx.stroke();
    ctx.setLineDash([]);
    const angle = angles[i] + 2 * Math.PI * orbitTime / orbitSeconds;
    const u = a * Math.cos(angle), v = b * Math.sin(angle);
    const dy = v * Math.cos(tilt) + u * Math.sin(tilt);
    // Keep Earth's links clear of the Sun and outer labels clear of the footer.
    target.classList.toggle('label-above', i === 0 ? dy < -vertical * .1 : dy > height * .4 - 80);
    target.style.left = width / 2 + u * Math.cos(tilt) - v * Math.sin(tilt) + 'px';
    target.style.top = height / 2 + dy + 'px';
  });
  ctx.restore();
}

function tick(now) {
  const dt = Math.min(now - last, 60) / 1000;
  elapsed += dt;
  if (!document.querySelector('nav a:hover, nav a:focus-visible, .earth-group:hover')) {
    orbitTime = (orbitTime + dt) % orbitSeconds;
  }
  last = now;
  x += (mouseX - x) * .045;
  y += (mouseY - y) * .045;
  draw();
  frame = requestAnimationFrame(tick);
}

function syncMotion() {
  cancelAnimationFrame(frame);
  document.body.classList.toggle('paused', paused);
  const action = paused ? 'Play' : 'Pause';
  motion.querySelector('span').textContent = action;
  motion.setAttribute('aria-label', action + ' motion');
  if (!paused && !dialog.open && !document.hidden) frame = requestAnimationFrame(tick);
}

function navigate() {
  const destination = planets.find(planet => planet.hash === location.hash);
  if (destination) {
    for (const section of dialog.querySelectorAll('section')) {
      section.hidden = '#' + section.id !== location.hash;
      if (!section.hidden) {
        const heading = section.querySelector('h1');
        heading.id = section.id + '-title';
        dialog.setAttribute('aria-labelledby', heading.id);
        document.title = destination.textContent + ' · Aru Verma';
      }
    }
    portrait.className = destination.className;
    if (!dialog.open) dialog.showModal();
  } else {
    dialog.close();
    document.title = 'Aru Verma · Solar system';
  }
  syncMotion();
}

motion.onclick = () => { paused = !paused; syncMotion(); };
reduced.onchange = () => { paused = reduced.matches; syncMotion(); };
dialog.oncancel = event => { event.preventDefault(); location.hash = 'home'; };
dialog.onclick = event => {
  if (event.target !== dialog) return;
  const box = dialog.getBoundingClientRect();
  if (event.clientX < box.left || event.clientX > box.right ||
      event.clientY < box.top || event.clientY > box.bottom) location.hash = 'home';
};
addEventListener('hashchange', navigate);
addEventListener('resize', resize);
addEventListener('pointermove', event => {
  mouseX = 12 * (event.clientX / width - .5);
  mouseY = 12 * (event.clientY / height - .5);
});
document.addEventListener('visibilitychange', syncMotion);
function updateClock() {
  clock.textContent = new Date().toISOString().slice(11, 19) + ' UTC';
}
updateClock();
setInterval(updateClock, 1000);
resize();
navigate();
