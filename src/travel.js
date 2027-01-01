// ISO numeric code, display name, longitude, latitude and map zoom.
// These are country-level view centers, not individual stops.
const visits = [
  ['040', 'austria', 14, 47.6, 14],
  ['124', 'canada', -101, 61, 2.6],
  ['191', 'croatia', 16.3, 45, 15],
  ['203', 'czechia', 15.4, 49.8, 16],
  ['246', 'finland', 26, 65, 8],
  ['250', 'france', 2, 46.5, 9],
  ['300', 'greece', 23, 38.4, 12],
  ['352', 'iceland', -19, 65, 12],
  ['356', 'india', 79, 22, 4.2],
  ['380', 'italy', 12.5, 42, 9],
  ['724', 'spain', -3.6, 40, 11],
  ['756', 'switzerland', 8, 46.8, 19],
  ['792', 'turkey', 35.2, 39, 8],
  ['826', 'united kingdom', -3, 54.8, 10],
  ['840', 'united states', -98, 39, 4]
];

document.querySelector('#visit-count').textContent = visits.length;

function decodeCountries({transform, arcs, countries}) {
  const lines = arcs.map(arc => {
    let x = 0, y = 0;
    return arc.map(([dx,dy]) => {
      x += dx;
      y += dy;
      return [x*transform.scale[0]+transform.translate[0], y*transform.scale[1]+transform.translate[1]];
    });
  });
  return countries.map(({id, polygons}) => {
    const rings = polygons.flat().flatMap(indices => {
      const ring = indices.flatMap(i => i < 0 ? lines[~i].slice().reverse() : lines[i]);
      // Keep antimeridian vertices on their polygon's side of the map.
      if (id === '010' && ring[0][0] < -179.999) {
        ring.splice(-1, 1, [180,ring[0][1]], [180,-90], [-180,-90]);
      } else if (ring.some(([x],i) => i && Math.abs(x-ring[i-1][0]) > 180)) {
        // TopoJSON joins both halves along ±180°. Split at the shared
        // vertices so the path never draws a straight line across the world.
        const seam = ([x]) => Math.abs(x) > 179.999;
        return [-1, 1].map(side => ring
          .filter(point => seam(point) || Math.sign(point[0]) === side)
          .map(point => seam(point) ? [180*side, point[1]] : point));
      }
      return [ring];
    });
    return {id, rings, visit:visits.find(v => v[0] === id)};
  });
}

const countries = decodeCountries(JSON.parse(document.querySelector('#geography').textContent));

// Use the same country boundaries on the spherical texture and the flat atlas.
function travelMask(width, height) {
  const surface = document.createElement('canvas');
  surface.width = width;
  surface.height = height;
  const pen = surface.getContext('2d');
  for (const {visit, rings} of countries) {
    if (!visit) continue;
    pen.beginPath();
    for (const ring of rings) {
      ring.forEach(([lon,lat], i) => {
        const x = width*(.5 + lon/360);
        const y = height*(1-Math.sin(lat*Math.PI/180))/2;
        if (i) pen.lineTo(x,y);
        else pen.moveTo(x,y);
      });
      pen.closePath();
    }
    pen.fill('evenodd');
  }
  return pen.getImageData(0,0,width,height).data;
}

function project(lon,lat) {
  const radians = lat*Math.PI/180;
  return [500 + 2.65*lon*Math.cos(radians*.68), 250 - lat*2.55];
}

function makeAtlas() {
  const map = document.querySelector('#atlas-map');
  const layer = map.querySelector('g');
  const list = document.querySelector('#places');
  const caption = document.querySelector('#place-name');
  const reset = document.querySelector('#overview');
  const entries = new Map();
  let selected = null;
  function path(rings, closed = true) {
    const shape = document.createElementNS('http://www.w3.org/2000/svg','path');
    const points = ring => ring.map(point => project(...point).map(v=>v.toFixed(2)).join(',')).join(' ');
    shape.setAttribute('d', rings.map(ring=>'M'+points(ring)+(closed?'Z':'')).join(' '));
    layer.append(shape);
    return shape;
  }
  const grid = [];
  for (let lon=-180;lon<=180;lon+=30) {
    grid.push(Array.from({length:61},(_,i)=>[lon,3*i-90]));
  }
  for (let lat=-75;lat<=75;lat+=15) grid.push([[-180,lat],[180,lat]]);
  path(grid,false).classList.add('grid');

  function highlight(id) {
    for (const [code, {shape,button}] of entries) {
      shape.classList.toggle('lit', id === code);
      button.classList.toggle('lit', id === code);
    }
    caption.textContent = id ? entries.get(id).visit[1] : visits.length + ' countries visited';
  }

  function select(id) {
    selected = id === selected ? null : id;
    const [, ,lon,lat,zoom] = selected ? entries.get(selected).visit : [null,null,0,0,1];
    const [x,y] = project(lon,lat);
    layer.style.transform = `translate(${500-zoom*x}px,${250-zoom*y}px) scale(${zoom})`;
    for (const [code, {button}] of entries) button.setAttribute('aria-pressed',String(code === selected));
    reset.disabled = !selected;
    highlight(selected);
  }

  for (const {id,rings,visit} of countries) {
    const shape = path(rings);
    if (!visit) continue;
    shape.classList.add('visited');
    const button = document.createElement('button');
    button.textContent = visit[1];
    entries.set(id,{shape,button,visit});
    for (const item of [shape,button]) {
      item.onclick = () => select(id);
      item.onpointerenter = event => { if (event.pointerType === 'mouse' && (!selected || item === button)) highlight(id); };
      item.onpointerleave = () => highlight(selected);
    }
    button.onfocus = () => highlight(id);
    button.onblur = () => highlight(selected);
  }
  for (const [id] of visits) list.append(entries.get(id).button);
  reset.onclick = () => select(null);
  return () => {
    list.scrollTop = 0;
    select(null);
  };
}
