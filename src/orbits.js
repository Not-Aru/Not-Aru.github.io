const canvas = document.querySelector('canvas');
const ctx = canvas.getContext('2d');
const planets = [...document.querySelectorAll('nav a[href^="#"]')];
const ship = document.querySelector('.ship');
const saturn = planets.find(planet => planet.hash === '#projects');
const satellite = document.querySelector('.satellite');
let shipAngle = 2.6;
let shipRadius;
let satelliteRadius = 1;
const hull = document.querySelector('.hull');
const article = document.querySelector('article');
const earth = planets.find(planet => planet.hash === '#about');
const atlas = document.querySelector('#atlas');
let resetAtlas;
const nav = document.querySelector('nav');
const back = document.querySelector('.back');
let active, panel, renderGlobe, approaching, arrived;
let progress = 0, focusX = 0, focusY = 0;
const portrait = document.querySelector('#portrait');
const motion = document.querySelector('#motion');
const clock = document.querySelector('#clock');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
let paused = reduced.matches;
// A shared period keeps the three navigation targets separated.
const orbitSeconds = 8 * 60;
const flightSeconds = .85;
const targets = planets.map(planet => planet.closest('.earth-group') || planet);
let width, height, stars, elapsed = 0, orbitTime = 0, last = 0, frame;
let mouseX = 0, mouseY = 0, x = 0, y = 0;

const moonImage = new ImageData(lunarSurface(192), 192, 192);
for (const moon of document.querySelectorAll('.lunar')) {
  moon.width = moon.height = moonImage.width;
  moon.getContext('2d').putImageData(moonImage, 0, 0);
}

// Use the same surface renderer and clock at both ends of each flight.
const mapGlobes = planets.map(planet => planet === ship ? null :
  makeGlobe(planet.querySelector('canvas'), planet.className.split(' ')[0], 192));

function drawMapGlobes() {
  mapGlobes.forEach((render, index) => render?.(elapsed, offsets[index].turn));
}
const offsets = [...targets, portrait].map(node => ({node, x:0, y:0, turn:0}));
const closeup = offsets[targets.length];
let drag = null;

function resetOffset(offset) {
  offset.x = offset.y = offset.turn = 0;
  offset.node.style.translate = '';
}

function paintOffset(offset) {
  offset.node.style.translate = offset.x + 'px ' + offset.y + 'px';
  if (paused) {
    if (offset.node === saturn) placeShip();
    if (active) renderGlobe(elapsed, closeup.turn);
    else drawMapGlobes();
  }
}

function releasePlanet() {
  if (!drag) return;
  const {handle, offset, id} = drag;
  drag = null;
  handle.classList.remove('dragging');
  if (handle.hasPointerCapture(id)) handle.releasePointerCapture(id);
  // Take the shorter way around the sphere when settling back into rotation.
  offset.turn -= Math.round(offset.turn);
  if (paused || reduced.matches) {
    resetOffset(offset);
    paintOffset(offset);
  }
}

function enableDrag(handle, index) {
  const offset = offsets[index];
  let suppressClick = false;
  handle.draggable = false;
  handle.addEventListener('pointerdown', event => {
    if (satellite.contains(event.target)) return;
    if (drag || !event.isPrimary || event.button !== 0 || (active && !arrived)) return;
    suppressClick = false;
    const box = offset.node.getBoundingClientRect();
    drag = {handle, offset, id:event.pointerId, moved:false, box,
      startX:event.clientX, startY:event.clientY,
      x:offset.x, y:offset.y, turn:offset.turn};
    handle.setPointerCapture(event.pointerId);
  });
  handle.addEventListener('pointermove', event => {
    if (!drag || drag.handle !== handle || drag.id !== event.pointerId) return;
    const dx = event.clientX - drag.startX, dy = event.clientY - drag.startY;
    if (!drag.moved && Math.hypot(dx, dy) < 6) return;
    drag.moved = suppressClick = true;
    handle.classList.add('dragging');
    const {box} = drag;
    const limit = (value, low, high) => Math.max(low, Math.min(high, value));
    if (offset === closeup) {
      offset.x = limit(drag.x + dx*.22, -box.width*.22, box.width*.22);
      offset.y = limit(drag.y + dy*.35, -box.height*.22, box.height*.22);
    } else {
      offset.x = drag.x + limit(dx, -box.left, width-box.right);
      offset.y = drag.y + limit(dy, -box.top, height-box.bottom);
    }
    if (offset === closeup || mapGlobes[index]) offset.turn = drag.turn + dx / (box.width * 1.8);
    paintOffset(offset);
  });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    handle.addEventListener(type, event => {
      if (drag?.handle === handle && drag.id === event.pointerId) releasePlanet();
    });
  }
  handle.addEventListener('click', event => {
    if (suppressClick && event.detail !== 0) event.preventDefault();
    suppressClick = false;
  });
}

function settlePlanets(dt) {
  const decay = paused || reduced.matches ? 0 : Math.exp(-8 * dt);
  for (const offset of offsets) {
    if (offset === drag?.offset || !(offset.x || offset.y || offset.turn)) continue;
    offset.x *= decay;
    offset.y *= decay;
    offset.turn *= decay;
    if (Math.hypot(offset.x, offset.y, offset.turn*640) < .1) resetOffset(offset);
    else paintOffset(offset);
  }
}

[...planets, portrait].forEach(enableDrag);
addEventListener('blur', releasePlanet);

function resize() {
  landing?.();
  releasePlanet();
  const diameter = saturn.querySelector('i').offsetWidth;
  shipRadius = Math.max(Math.min(66, innerWidth * .17, innerHeight * .17), diameter * 1.22);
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
  draw(true);
  positionCamera();
  if (active) draw();
}

// Project the same orbital phase in both views, tilted to match Saturn's rings.
function placeShip() {
  const tilt = -24 * Math.PI / 180;
  const u = 1.24 * Math.cos(shipAngle), v = 1.02 * Math.sin(shipAngle);
  const dx = u * Math.cos(tilt) - v * Math.sin(tilt);
  const dy = u * Math.sin(tilt) + v * Math.cos(tilt);
  const anchor = offsets[targets.indexOf(saturn)];
  ship.style.left = parseFloat(saturn.style.left) + anchor.x + dx*shipRadius + 'px';
  ship.style.top = parseFloat(saturn.style.top) + anchor.y + dy*shipRadius + 'px';
  satellite.style.left = 50 + 100*dx*satelliteRadius + '%';
  satellite.style.top = 50 + 100*dy*satelliteRadius + '%';
  for (const link of [ship, satellite]) link.querySelector('i').style.rotate = elapsed * 4 + 'deg';
}


function renderShip(seconds, turn = 0) {
  const tilt = smooth(transfer ? transfer.time : progress);
  const pitch = tilt * (17 + 9 * Math.sin(seconds * .17));
  const yaw = tilt * (-18 + 11 * Math.cos(seconds * .11));
  const roll = seconds * 4 + turn * 360;
  hull.style.transform = `rotateX(${pitch}deg) rotateY(${yaw}deg) rotateZ(${roll}deg)`;
}

function draw(resizing = false) {
  ctx.clearRect(0, 0, width, height);
  ctx.save();
  const speed = transfer ? .24 * Math.sin(transfer.time*Math.PI)**2 : Math.sin(progress*Math.PI)**2;
  const depth = progress * progress * (3 - 2 * progress);
  for (const star of stars) {
    const r = star.radius;
    const sx = star.x + x*r + (star.x-focusX)*depth*r*.42;
    const sy = star.y + y*r + (star.y-focusY)*depth*r*.42;
    ctx.globalAlpha = .56 + .36 * Math.sin(elapsed * star.speed + star.phase);
    ctx.fillStyle = star.speed > 1.1 ? '#ffdfb2' : '#c4dbff';
    if (speed > .01) {
      const length = speed * .13 * r;
      ctx.strokeStyle = ctx.fillStyle;
      ctx.lineWidth = r * .7;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx + (sx-focusX)*length, sy + (sy-focusY)*length);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.arc(sx, sy, r, 0, 2 * Math.PI);
    ctx.fill();
    if (r > 1.41) {
      ctx.fillRect(sx - 4, sy - .35, 8, .7);
      ctx.fillRect(sx - .35, sy - 4, .7, 8);
    }
  }
  ctx.restore();

  if (progress === 1 && !resizing) {
    if (active === saturn) placeShip();
    return;
  }
  const narrow = width < height * .95;
  const tilt = narrow ? 0 : -.14;
  const span = Math.min(width, height * 2.15);
  const margin = height <= 500 ? 42 : 66;
  const vertical = Math.min(height, width * 1.94, (height / 2 - margin) / .402);
  const angles = narrow ? [1.05, 4.08, -.89] : [.89, 3.97, -.54];
  ctx.save();
  ctx.globalAlpha = Math.max(0, 1-progress*2);
  ctx.translate(width / 2, height / 2);
  ctx.rotate(tilt);
  targets.forEach((target, i) => {
    if (target === ship) return;
    // Reserve room for the satellite at the outer limits of Saturn's path.
    const clearance = target === saturn ? shipRadius * 1.24 + 17 : 46;
    const a = Math.min(span * [.205, .335, .434][i], Math.max(1, width / 2 - clearance));
    const b = Math.min(vertical * [.212, .31, .402][i], Math.max(1, height / 2 - clearance));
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
  placeShip();
}

// Keep Saturn in place while the ship leaves its orbit. The old planet is
// a short-lived backdrop, independent of the incoming Film log layout.
let transfer = null;
function launchFromSaturn() {
  const icon = satellite.querySelector('i');
  const origin = satellite.getBoundingClientRect();
  const box = portrait.getBoundingClientRect();
  const planet = portrait.cloneNode(true);
  planet.removeAttribute('id');
  planet.querySelector('.satellite').remove();
  planet.querySelector('.craft').remove();
  planet.querySelector('canvas').getContext('2d').drawImage(portrait.querySelector('canvas'), 0, 0);
  planet.className = 'departing';
  planet.setAttribute('aria-hidden', 'true');
  const x = origin.left + origin.width / 2;
  const y = origin.top + origin.height / 2;
  planet.style.cssText = `left:${box.left}px; top:${box.top}px; width:${box.width}px;
    height:${box.height}px; transform-origin:${x-box.left}px ${y-box.top}px`;
  article.before(planet);
  transfer = {planet, x, y, size:icon.offsetWidth, time:0, startX:focusX, startY:focusY};
}

function endTransfer() {
  if (!transfer) return;
  transfer.planet.remove();
  transfer = null;
}

function revealPanel(t) {
  const reveal = clamp((t-.75)*4);
  panel.style.opacity = reveal;
  panel.style.transform = `translateY(${(1-reveal)*22}px)`;
  panel.style.visibility = reveal ? 'visible' : 'hidden';
}

function flyToShip() {
  const {planet, x, y, size, time, startX, startY} = transfer;
  const t = smooth(time);
  const endX = portrait.offsetLeft + portrait.offsetWidth/2;
  const endY = portrait.offsetTop + portrait.offsetHeight/2;
  const dx = endX-x, dy = endY-y;
  const scale = Math.pow(size / portrait.offsetWidth, 1-t);
  portrait.style.transform = `translate(${dx*(t-1)}px,${dy*(t-1)}px) scale(${scale})`;
  planet.style.transform = `translate(${dx*t}px,${dy*t}px) scale(${1+1.6*t})`;
  planet.style.opacity = 1 - smooth(Math.min(1, time*1.6));
  focusX = mix(startX, endX, t);
  focusY = mix(startY, endY, t);
  revealPanel(t);
  if (time === 1) endTransfer();
}

// Flight progress is reversible, including halfway through an approach.
function positionCamera() {
  if (!atlas.hidden || !active) return;
  if (transfer) return flyToShip();
  const target = targets[planets.indexOf(active)];
  const fromX = parseFloat(target.style.left), fromY = parseFloat(target.style.top);
  const toX = portrait.offsetLeft + portrait.offsetWidth / 2;
  const toY = portrait.offsetTop + portrait.offsetHeight / 2;
  const startSize = active.querySelector('i').offsetWidth;
  const ratio = startSize / portrait.offsetWidth;
  const t = progress * progress * (3 - 2 * progress);
  const scale = Math.pow(ratio, 1-t);
  const dx = (fromX-toX)*(1-t), dy = (fromY-toY)*(1-t);
  portrait.style.transform = `translate(${dx}px,${dy}px) scale(${scale})`;
  if (active === earth) portrait.style.setProperty('--approach', t);
  if (active === saturn) {
    // Undo the portrait zoom so the orbit and sprite start at their map sizes.
    const diameter = portrait.offsetWidth;
    const mapSize = ship.querySelector('i').offsetWidth;
    const nearSize = satellite.querySelector('i').offsetWidth;
    satelliteRadius = mix(shipRadius, diameter, t) / (diameter * scale);
    satellite.style.transform = `translate(-50%,-50%) scale(${mix(mapSize, nearSize, t) / (nearSize * scale)})`;
    satellite.inert = progress !== 1;
  }
  nav.style.transformOrigin = `${fromX}px ${fromY}px`;
  nav.style.transform = `translate(${toX-fromX+dx}px,${toY-fromY+dy}px) scale(${1+2*t})`;
  nav.style.opacity = Math.max(0,1-t*2);
  revealPanel(t);
  focusX = toX + dx;
  focusY = toY + dy;
}

function returnHome() {
  const previous = active;
  active = null;
  satelliteRadius = 1;
  ship.style.visibility = '';
  article.hidden = true;
  nav.inert = false;
  nav.style.cssText = '';
  previous.querySelector('i').style.visibility = '';
  document.querySelector('footer').hidden = false;
  document.querySelector('.brand').hidden = false;
  back.hidden = true;
  previous.focus({preventScroll:true});
}

function tick(now) {
  const dt = Math.min(now - last, 60) / 1000;
  last = now;
  if (!paused) {
    elapsed += dt;
    if (!landing && (!active || (active === saturn && arrived)) &&
        !document.querySelector('.ship:hover, .ship:focus-visible, .satellite:hover, .satellite:focus-visible')) {
      shipAngle += 2 * Math.PI * dt / 96;
    }
    if (!active && (drag?.moved || !document.querySelector('nav a:hover, nav a:focus-visible, .earth-group:hover'))) {
      orbitTime = (orbitTime + dt) % orbitSeconds;
    }
    x += (mouseX - x) * .045;
    y += (mouseY - y) * .045;
  }
  settlePlanets(dt);
  if (active && atlas.hidden) {
    const step = paused || reduced.matches ? 1 : dt / flightSeconds;
    if (transfer) transfer.time = Math.min(1, transfer.time + step);
    progress = Math.min(1, Math.max(0, progress + (approaching ? step : -step)));
    if (!progress && !approaching) returnHome();
    else {
      if (progress !== 1 || !arrived) positionCamera();
      arrived = progress === 1 && !transfer;
      renderGlobe(elapsed, closeup.turn);
    }
  }
  portrait.classList.toggle('hint-ready', active === earth && arrived && atlas.hidden);
  if (!active || progress < .5) drawMapGlobes();
  draw();
  if (!paused && !document.hidden) frame = requestAnimationFrame(tick);
}

function syncMotion() {
  if (paused || reduced.matches) landing?.();
  cancelAnimationFrame(frame);
  document.body.classList.toggle('paused', paused);
  const action = paused ? 'play' : 'pause';
  motion.querySelector('span').textContent = action;
  motion.setAttribute('aria-label', action + ' motion');
  last = performance.now();
  tick(last);
}

// Fly the visible hull back to its current orbital position on Saturn.
let landing;
function landAtSaturn(origin) {
  const icon = satellite.querySelector('i');
  const target = satellite.getBoundingClientRect();
  const dx = target.left + target.width/2 - origin.left - origin.width/2;
  const dy = target.top + target.height/2 - origin.top - origin.height/2;
  const craft = hull.parentElement.cloneNode(true);
  craft.className = 'returning';
  craft.style.cssText = `left:${origin.left}px;top:${origin.top}px;width:${origin.width}px;height:${origin.height}px`;
  article.after(craft);
  const timing = {duration:flightSeconds*1000, easing:'cubic-bezier(.42,0,.25,1)'};
  const animations = [
    craft.animate([{transform:'none'}, {
      transform:`translate(${dx}px,${dy}px) scale(${icon.offsetWidth/origin.width})`, opacity:.76
    }], timing),
    craft.firstElementChild.animate([
      {transform:hull.style.transform},
      {transform:`rotateX(0deg) rotateY(0deg) rotateZ(${(elapsed+flightSeconds)*4}deg)`}
    ], timing),
    portrait.animate([{opacity:0,scale:1.45}, {opacity:1,scale:1}], timing),
    panel.animate([{opacity:0}, {opacity:0,offset:.55}, {opacity:1}], timing)
  ];
  satellite.hidden = true;
  landing = () => {
    animations.forEach(animation => animation.cancel());
    craft.remove();
    satellite.hidden = false;
    landing = null;
  };
  animations[0].onfinish = landing;
}

function navigate() {
  landing?.();
  releasePlanet();
  const travel = location.hash === '#travel';
  const destination = travel ? earth : planets.find(planet => planet.hash === location.hash);
  const leavingAtlas = !atlas.hidden;
  const switching = active === earth && destination === earth && arrived && travel !== leavingAtlas;
  const fade = switching && !paused && !reduced.matches;
  if (fade && document.startViewTransition) {
    const hash = location.hash;
    document.startViewTransition(() => {
      if (location.hash === hash) showDestination(destination, travel, switching);
    });
  } else {
    showDestination(destination, travel, switching);
    if (fade) article.animate([{opacity:0}, {opacity:1}], {duration:200, easing:'ease-out'});
  }
}

function showDestination(destination, travel, switching) {
  const leavingAtlas = !atlas.hidden;
  atlas.hidden = !travel;
  portrait.hidden = travel;
  article.classList.toggle('travel', travel);
  const origin = active === ship && destination === saturn && !paused && !reduced.matches
    ? portrait.getBoundingClientRect() : null;
  endTransfer();
  if (active === saturn && arrived && destination === ship && !paused && !reduced.matches) {
    launchFromSaturn();
  }
  offsets.forEach(resetOffset);
  approaching = Boolean(destination);
  if (destination) {
    if (active) active.querySelector('i').style.visibility = '';
    active = destination;
    // Only the close-up ship is visible throughout the Saturn flight.
    ship.style.visibility = active === saturn ? 'hidden' : '';
    const world = active.className.split(' ')[0];
    portrait.dataset.world = world;
    article.hidden = false;
    article.scrollTop = 0;
    panel = article.querySelector(`[data-page="${location.hash.slice(1)}"]`);
    for (const section of article.querySelectorAll('section')) section.hidden = section !== panel;
    panel.style.setProperty('--accent', getComputedStyle(portrait).getPropertyValue('--accent'));
    const title = travel ? 'travel log' : destination === ship ? 'film log' : destination.textContent;
    document.title = title + ' · aru verma';
    back.hash = travel ? earth.hash : active === ship ? saturn.hash : '#home';
    back.querySelector('span').textContent = travel ? 'earth' : active === ship ? 'saturn' : 'solar system';
    back.hidden = false;
    back.focus({preventScroll:true});
    document.querySelector('.brand').hidden = true;
    document.querySelector('footer').hidden = true;
    nav.inert = true;
    active.querySelector('i').style.visibility = 'hidden';
    if (travel) {
      resetAtlas ??= makeAtlas();
      resetAtlas();
      progress = 1;
      arrived = true;
      nav.style.opacity = 0;
      if (!switching) {
        focusX = width/4;
        focusY = height/2;
      }
    } else {
      if (!(leavingAtlas && destination === earth && renderGlobe)) {
        renderGlobe = destination === ship ? renderShip : makeGlobe(portrait.querySelector('canvas'), world);
      }
      arrived = false;
    }
  } else {
    document.title = 'aru verma · solar system';
    article.scrollTop = 0;
  }
  if (leavingAtlas && !destination) renderGlobe ??= makeGlobe(portrait.querySelector('canvas'), 'earth');
  if (origin) progress = 1;
  syncMotion();
  if (origin) landAtSaturn(origin);
}

// Include the parent destination even for a ship opened from the map.
function openFilmLog() {
  if (location.hash !== saturn.hash) history.pushState(null, '', saturn.hash);
  history.pushState({fromSaturn:true}, '', ship.hash);
  navigate();
}
function plainClick(event) {
  return !event.defaultPrevented && !event.metaKey && !event.ctrlKey &&
    !event.shiftKey && !event.altKey && event.button === 0;
}
for (const link of [ship, satellite]) {
  link.addEventListener('click', event => {
    if (!plainClick(event)) return;
    event.preventDefault();
    openFilmLog();
  });
}
function openAtlas(event) {
  if (!plainClick(event) || active !== earth || !arrived || !atlas.hidden) return;
  event.preventDefault();
  history.pushState({fromEarth:true}, '', '#travel');
  navigate();
}
portrait.addEventListener('click', openAtlas);
back.addEventListener('click', event => {
  if (!atlas.hidden && plainClick(event)) {
    event.preventDefault();
    if (history.state?.fromEarth) history.back();
    else location.replace(earth.hash);
    return;
  }
  if (active !== ship || !plainClick(event)) return;
  event.preventDefault();
  if (history.state?.fromSaturn) history.back();
  else location.replace(saturn.hash);
});

motion.onclick = () => { paused = !paused; syncMotion(); };
reduced.onchange = () => { paused = reduced.matches; syncMotion(); };
addEventListener('keydown', event => {
  if (active && !event.repeat && event.key === 'Escape') back.click();
});
addEventListener('hashchange', navigate);
addEventListener('resize', resize);
addEventListener('pointermove', event => {
  mouseX = 12 * (event.clientX / width - .5);
  mouseY = 12 * (event.clientY / height - .5);
});
document.addEventListener('visibilitychange', syncMotion);
const zones = [
  {label:'utc', hours:0},
  {label:'est', hours:-5},
  {label:'pst', hours:-8}
];
let zoneIndex = 0;
function updateClock() {
  const {label, hours} = zones[zoneIndex];
  const time = new Date(Date.now() + hours * 3600000);
  clock.textContent = time.toISOString().slice(11, 19) + ' ' + label;
}
clock.onclick = () => {
  zoneIndex = (zoneIndex + 1) % zones.length;
  updateClock();
};
updateClock();
setInterval(updateClock, 1000);
resize();
if (location.hash === ship.hash && !history.state?.fromSaturn) {
  history.replaceState(null, '', saturn.hash);
  openFilmLog();
} else navigate();
