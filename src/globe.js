const mix = (a, b, t) => a + (b - a) * t;
const smooth = t => t * t * (3 - 2 * t);
const clamp = t => Math.min(1, Math.max(0, t));
let seed = 257;
const noise = Float32Array.from({length:65536}, () => {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  return seed / 4294967296;
});
function field(u, v, repeat) {
  const x = u * repeat, y = v * 256;
  const i = Math.floor(x), j = Math.floor(y);
  const a = (i + repeat) % repeat, b = (a + 1) % repeat;
  const top = (j & 255) * 256, bottom = ((j + 1) & 255) * 256;
  const t = smooth(x - i);
  return mix(mix(noise[top+a], noise[top+b], t),
             mix(noise[bottom+a], noise[bottom+b], t), smooth(y - j));
}

// Project San Francisco through the same longitude offset as the land texture.
function drawSanFrancisco(ctx, size, center, seconds) {
  const latitude = 37.7749 * Math.PI / 180;
  const angle = -122.4194 * Math.PI / 180 - center;
  const depth = Math.cos(angle) * Math.cos(latitude);
  if (depth <= 0) return;
  const x = size/2 * (1 + Math.cos(latitude) * Math.sin(angle));
  const y = size/2 * (1 - Math.sin(latitude));
  const radius = size < 200 ? 4.5 : 5;
  const pulse = (seconds / 2.2) % 1;
  ctx.save();
  ctx.globalAlpha = clamp(depth * 6);
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, 2*Math.PI);
  ctx.fillStyle = '#e97732';
  ctx.strokeStyle = '#fff7df';
  ctx.lineWidth = 2;
  ctx.shadowColor = '#64311e';
  ctx.shadowBlur = 4;
  ctx.fill();
  ctx.stroke();
  ctx.globalAlpha *= 1 - pulse;
  ctx.beginPath();
  ctx.arc(x, y, radius * (1.4 + 3*pulse), 0, 2*Math.PI);
  ctx.stroke();
  ctx.restore();
}

// Broad, broken weather fronts painted into the surface. They move with
// the globe, with no separate scrolling layer, blur or frame-to-frame noise.
function cloudCover(u, v) {
  const bend = field(u, v * .025, 9) - .5;
  const front = field(u + .035*bend, (v + .073*bend)*.148, 14);
  const detail = field(u, v*.26, 50);
  const density = front*.78 + detail*.22;
  const wisps = smooth(clamp((density-.696)*60));
  const core = smooth(clamp((density-.78)*48));
  return (.33*wisps + .25*core) * clamp((.44-Math.abs(v-.5))*10);
}

// Voyager 2's Great Dark Spot, 1989: 13,000 × 6,600 km at 22° south.
// Normalize local distances by the two semi-axes on Neptune's sphere.
const neptuneRadius = 24622;
const stormSouth = 22*Math.PI/180;
const stormScale = 2*Math.PI*neptuneRadius*Math.cos(stormSouth)/6500;
function neptuneShade(u, y, south) {
  const wind = field(u, y*.045, 10) - .5;
  const x = (u-.45)*stormScale;
  const dy = (south-stormSouth)*neptuneRadius/3300 + wind*.11;
  const distance2 = x*x + dy*dy;
  const vortex = clamp(1 - .4*distance2);
  const latitude = y + wind*.012 - .055*x*vortex;
  const haze = field(u, latitude*.24, 8) - .5;
  const streak = field(u, latitude*.78, 24) - .5;
  const belts = .043*Math.cos(latitude*9) + .018*Math.sin(latitude*37)
              + .032*haze + .017*streak;
  const spot = smooth(clamp(.5 + (1-distance2 + .14*haze + .06*streak)*1.6));
  // Broken bright clouds hug the southern edge and trail to the east.
  const lip = clamp(1 - Math.abs(dy - 1.04 + .42*x*x + .09*streak)*7);
  const east = clamp(1 - Math.abs(dy - .44 + .26*(x-1) + .12*haze)*9);
  const companion = lip*clamp(1.4-x*x) + east*clamp(1-Math.abs(x-1.23)*2.3);
  const clouds = companion*(.93+.38*streak) + smooth(clamp((haze+.42*streak-.42)*6));
  return .49 - .105*y*y + belts - .235*spot + .38*clouds;
}

// A seamless painted texture, wrapped around a rotating sphere.
function makeGlobe(canvas, world, size = 640) {
  const ctx = canvas.getContext('2d');
  const cols = 1536, rows = earthLand.length;
  canvas.width = canvas.height = size;
  const image = ctx.createImageData(size, size);
  const pixels = new Uint32Array(image.data.buffer);
  const texture = new Uint32Array(cols * size);
  const longitude = new Int16Array(size * size);
  const edge = new Int16Array(size);
  const visited = world === 'earth' ? travelMask(cols, size) : null;
  // Build a palette once. The night side and atmospheric rim are lit in CSS.
  const colors = {
    earth: ['#063157','#0b6394','#1aa6bc','#71d7c9','#649f79','#a1c58a','#d6c695','#f5ffff'],
    saturn: ['#743942','#b96148','#d98c5f','#efb678','#ffe4b2','#f5c68d','#bf714c','#ffe6bf'],
    ice: ['#0c2048','#163975','#23569c','#3478bf','#559bd7','#8cc4eb','#d7efff','#f4fcff']
  }[world].map(hex => parseInt(hex.slice(1), 16));
  const palette = Uint32Array.from({length:256}, (_, i) => {
    const t = i / 255 * 6.999, k = Math.floor(t);
    const channel = shift => Math.round(mix(colors[k] >> shift & 255, colors[k+1] >> shift & 255, t-k));
    return 0xff000000 | channel(0) << 16 | channel(8) << 8 | channel(16);
  });

  for (let row = 0; row < size; row++) {
    const y = (row + .5) / size * 2 - 1;
    const radius = Math.sqrt(1 - y*y);
    edge[row] = Math.ceil((1 - radius) * size / 2 - .5);
    for (let x = edge[row]; x < size - edge[row]; x++) {
      const nx = ((x + .5) / size * 2 - 1) / radius;
      longitude[row*size+x] = Math.round(cols * (.5 + Math.asin(nx) / (2*Math.PI)));
    }
    const south = Math.asin(y);
    const v = south / Math.PI + .5;
    const spans = earthLand[Math.floor((row + .5) * rows / size)];
    let coast = 0;
    for (let col = 0; col < cols; col++) {
      const u = col / cols;
      let shade;
      if (world === 'earth') {
        while (coast < spans.length && col >= spans[coast]) coast++;
        const land = coast % 2 === 1;
        const latitude = 90 - v * 180;
        const desert = Math.exp(-(((latitude-24)/10)**2)) * (u > .45 && u < .72 ? 1 : .22);
        const tropics = 1 - Math.abs(y);
        const shore = Math.min(col - (spans[coast-1] ?? -100), (spans[coast] ?? cols+100) - col);
        shade = land ? .67 - .07*tropics + .14*desert
                     : .13 + .065*tropics + .13*Math.exp(-shore/5);
        if (land && (latitude < -60 || latitude > 70)) shade = .97;
      } else if (world === 'ice') {
        shade = neptuneShade(u, y, south);
      } else {
        const fine = field(u, v * .19, 96);
        const flow = field(u, v * .08, 12);
        const latitude = y + (flow-.5)*.024 + (fine-.5)*.004;
        const bands = .18*Math.sin(latitude*17) + .08*Math.sin(latitude*59)
                    + .025*Math.sin(latitude*213);
        shade = .52 + bands + .06*flow + .04*fine;
      }
      let color = palette[Math.round(clamp(shade)*255)];
      if (world === 'earth') {
        // Amber land echoes the San Francisco beacon.
        if (visited && visited[4*(row*cols+col)+3] > 127) color = 0xff82c1ff;
        const cover = cloudCover(u, v);
        if (cover > 0) {
          const red = Math.round(mix(color & 255, 249, cover));
          const green = Math.round(mix(color >> 8 & 255, 253, cover));
          const blue = Math.round(mix(color >> 16 & 255, 255, cover));
          color = 0xff000000 | blue << 16 | green << 8 | red;
        }
      }
      texture[row*cols+col] = color;
    }
  }
  let lastFrame = -1, lastTurn = 0;
  function render(seconds, turn = 0) {
    const frame = Math.floor(seconds * 24);
    if (frame === lastFrame && turn === lastTurn) return;
    lastTurn = turn;
    lastFrame = frame;
    // Start over North America so the marker is visible on arrival.
    const earthShift = Math.floor(-100/360 * cols - seconds*16 - turn*cols);
    const iceShift = Math.floor(-seconds*12.8 - turn*cols);
    for (let row = 0; row < size; row++) {
      const offset = world === 'earth' ? earthShift : world === 'ice' ? iceShift
        : Math.floor(seconds * 16 * (1.3 + .15*Math.sin((row+.5)/size * 24.32)) - turn * cols);
      const shift = (offset % cols + cols) % cols;
      const end = (row+1)*size - edge[row];
      for (let i = row*size + edge[row]; i < end; i++) {
        pixels[i] = texture[row*cols + (longitude[i]+shift)%cols];
      }
    }
    ctx.putImageData(image, 0, 0);
    if (world === 'earth') drawSanFrancisco(ctx, size, earthShift / cols * 2*Math.PI, seconds);
  }
  return render;
}

// Paint one gibbous Moon for both scales. Dark plains sit beneath a layer
// of small impact bowls with a sunlit rim and an opposing interior shadow.
function lunarSurface(size) {
  const data = new Uint8ClampedArray(size*size*4);
  const plains = [
    [.29,.30,.16,.14], [.17,.46,.12,.21], [.33,.56,.11,.085],
    [.54,.35,.10,.095], [.63,.46,.12,.09], [.79,.36,.06,.06],
    [.73,.57,.07,.10], [.45,.46,.07,.045]
  ];
  for (let j = 0; j < size; j++) {
    for (let i = 0; i < size; i++) {
      const u = (i+.5)/size, v = (j+.5)/size;
      const x = 2*u-1, y = 2*v-1, z = Math.sqrt(1-x*x-y*y);
      if (!z) continue;
      const grit = field(u,v*.5,128) - .5;
      const relief = field(u,v*.08,20) - .5;
      let basin = 0;
      for (const [cx,cy,w,h] of plains) {
        const d = ((u-cx)/w)**2 + ((v-cy)/h)**2;
        basin = Math.max(basin, clamp((1-d + relief*.8 + grit*.35)*2));
      }
      const light = clamp(.72*z - .54*x - .43*y);
      const rock = 220 + 48*relief + 52*grit - 74*basin;
      const value = rock * Math.sqrt(light);
      data.set([14+value,18+value*.98,32+value*.89,255], 4*(j*size+i));
    }
  }
  for (let n = 0; n < 165; n++) {
    const cx = size*noise[3*n], cy = size*noise[3*n+1];
    const r = size*(.006+.034*noise[3*n+2]**5);
    for (let j = Math.max(0,Math.floor(cy-r)); j < Math.min(size,cy+r); j++) {
      for (let i = Math.max(0,Math.floor(cx-r)); i < Math.min(size,cx+r); i++) {
        const x = (i-cx)/r, y = (j-cy)/r, d = x*x+y*y;
        if (d > 1) continue;
        const k = 4*(j*size+i);
        const shade = d > .65 ? .08-.2*(x+y) : -.18+.23*(x+y);
        for (let c = 0; c < 3; c++) data[k+c] *= 1+shade;
      }
    }
  }
  return data;
}
