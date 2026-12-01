// Searching Algorithms Javascript:

class MinHeap{
  constructor(cmp){ this.cmp=cmp; this.d=[]; }
  size(){ return this.d.length; }
  push(item){
    this.d.push(item);
    let i=this.d.length-1;
    while(i>0){
      const p=(i-1)>>1;
      if(this.cmp(this.d[i],this.d[p])<0){ [this.d[i],this.d[p]]=[this.d[p],this.d[i]]; i=p; } else break;
    }
  }
  pop(){
    const top=this.d[0];
    const last=this.d.pop();
    if(this.d.length>0){
      this.d[0]=last;
      let i=0, n=this.d.length;
      while(true){
        let l=2*i+1, r=2*i+2, s=i;
        if(l<n && this.cmp(this.d[l],this.d[s])<0) s=l;
        if(r<n && this.cmp(this.d[r],this.d[s])<0) s=r;
        if(s!==i){ [this.d[i],this.d[s]]=[this.d[s],this.d[i]]; i=s; } else break;
      }
    }
    return top;
  }
}

const ALGO_DESCRIPTIONS = {
  astar: "Explores outward guided by cost-so-far plus a distance estimate to the goal. Finds the cheapest path while visiting far fewer nodes than Dijkstra.",
  dijkstra: "Always expands the cheapest reachable node first. Guarantees the lowest-cost path, accounting for walls and weighted terrain.",
  greedy: "Always jumps toward whichever node looks closest to the goal. Very fast, but can be lured into dead ends and isn't guaranteed shortest.",
  bfs: "Expands evenly outward, layer by layer. Guarantees the fewest steps, but ignores terrain cost entirely.",
  dfs: "Commits to one direction and dives as deep as possible before backtracking. Simple, but rarely finds a short path."
};

/**
 * Generic search over any graph.
 * getNeighbors(id) => [{id, weight}]
 * heuristic(id) => number (straight-line-ish estimate to goal)
 */
function runSearch(type, {startId, endId, getNeighbors, heuristic}){
  const visitedOrder = [];
  const cameFrom = new Map();

  function reconstruct(id){
    const path=[id];
    while(cameFrom.has(id)){ id=cameFrom.get(id); path.push(id); }
    path.reverse();
    return path;
  }

  if(type==='bfs' || type==='dfs'){
    const container=[startId];
    const seen=new Set([startId]);
    while(container.length){
      const id = type==='bfs' ? container.shift() : container.pop();
      visitedOrder.push({id, from: cameFrom.get(id) ?? null});
      if(id===endId) return {visitedOrder, path: reconstruct(id)};
      for(const {id:nid} of getNeighbors(id)){
        if(!seen.has(nid)){ seen.add(nid); cameFrom.set(nid,id); container.push(nid); }
      }
    }
    return {visitedOrder, path:null};
  }

  if(type==='greedy'){
    const heap=new MinHeap((a,b)=>a.p-b.p);
    heap.push({id:startId, p:heuristic(startId)});
    const seen=new Set([startId]);
    while(heap.size()){
      const {id}=heap.pop();
      visitedOrder.push({id, from: cameFrom.get(id) ?? null});
      if(id===endId) return {visitedOrder, path: reconstruct(id)};
      for(const {id:nid} of getNeighbors(id)){
        if(!seen.has(nid)){ seen.add(nid); cameFrom.set(nid,id); heap.push({id:nid, p:heuristic(nid)}); }
      }
    }
    return {visitedOrder, path:null};
  }

  // dijkstra / astar
  const gScore=new Map([[startId,0]]);
  const heap=new MinHeap((a,b)=>a.p-b.p);
  heap.push({id:startId, p: type==='astar' ? heuristic(startId) : 0});
  const settled=new Set();
  while(heap.size()){
    const {id}=heap.pop();
    if(settled.has(id)) continue;
    settled.add(id);
    visitedOrder.push({id, from: cameFrom.get(id) ?? null});
    if(id===endId) return {visitedOrder, path: reconstruct(id), cost: gScore.get(id)};
    for(const {id:nid, weight} of getNeighbors(id)){
      if(settled.has(nid)) continue;
      const tentative = gScore.get(id) + weight;
      if(!gScore.has(nid) || tentative < gScore.get(nid)){
        gScore.set(nid, tentative);
        cameFrom.set(nid, id);
        const p = type==='astar' ? tentative + heuristic(nid) : tentative;
        heap.push({id:nid, p});
      }
    }
  }
  return {visitedOrder, path:null};
}

const SPEED_BATCH = {1:1, 2:4, 3:14, 4:100000};

/* ============================================================
   TAB SWITCHING
   ============================================================ */
const tabGridBtn=document.getElementById('tabGridBtn');
const tabMapBtn=document.getElementById('tabMapBtn');
const gridPanel=document.getElementById('gridPanel');
const mapPanel=document.getElementById('mapPanel');
let leafletInited=false;

tabGridBtn.onclick=()=>{
  tabGridBtn.classList.add('active'); tabMapBtn.classList.remove('active');
  gridPanel.classList.add('active'); mapPanel.classList.remove('active');
};
tabMapBtn.onclick=()=>{
  tabMapBtn.classList.add('active'); tabGridBtn.classList.remove('active');
  mapPanel.classList.add('active'); gridPanel.classList.remove('active');
  if(!leafletInited){ initMap(); leafletInited=true; }
  setTimeout(()=>map.invalidateSize(), 50);
};

/* ============================================================
   GRID MODE
   ============================================================ */
const ROWS=24, COLS=50;
let cellSize=20;
const canvas=document.getElementById('gridCanvas');
const ctx=canvas.getContext('2d');

let grid=[];
let start={r:12, c:6};
let end={r:12, c:43};
let brush='wall';
let pointerDown=false;
let gridAnimating=false;

function makeGrid(){
  grid=[];
  for(let r=0;r<ROWS;r++){
    const row=[];
    for(let c=0;c<COLS;c++){
      row.push({isWall:false, weight:1, state:'idle'});
    }
    grid.push(row);
  }
}
makeGrid();

function resizeCanvas(){
  const wrapWidth = canvas.parentElement.clientWidth - 28;
  cellSize = Math.max(10, Math.floor(wrapWidth/COLS));
  canvas.width = cellSize*COLS;
  canvas.height = cellSize*ROWS;
  drawGrid();
}
window.addEventListener('resize', resizeCanvas);

function cellColor(cell){
  if(cell.isWall) return getCss('--wall');
  if(cell.state==='path') return getCss('--amber');
  if(cell.state==='visited') return getCss('--cyan');
  if(cell.weight>1) return getCss('--weight');
  return '#131924';
}
function cellAlpha(cell){
  if(cell.state==='visited') return 0.55;
  if(cell.weight>1 && cell.state==='idle') return 0.85;
  return 1;
}
let cssCache={};
function getCss(varName){
  if(cssCache[varName]) return cssCache[varName];
  const v=getComputedStyle(document.documentElement).getPropertyValue(varName).trim();
  cssCache[varName]=v; return v;
}

function drawGrid(){
  ctx.clearRect(0,0,canvas.width,canvas.height);
  ctx.fillStyle='#0d121b';
  ctx.fillRect(0,0,canvas.width,canvas.height);
  for(let r=0;r<ROWS;r++){
    for(let c=0;c<COLS;c++){
      const cell=grid[r][c];
      ctx.globalAlpha = cellAlpha(cell);
      ctx.fillStyle = cellColor(cell);
      ctx.fillRect(c*cellSize, r*cellSize, cellSize-1, cellSize-1);
    }
  }
  ctx.globalAlpha=1;
  // start / end markers
  drawMarker(start.r, start.c, getCss('--magenta'));
  drawMarker(end.r, end.c, getCss('--green'));
}
function drawMarker(r,c,color){
  ctx.beginPath();
  ctx.fillStyle=color;
  ctx.arc(c*cellSize+cellSize/2, r*cellSize+cellSize/2, cellSize*0.32, 0, Math.PI*2);
  ctx.fill();
}

resizeCanvas();

function cellFromEvent(e){
  const rect=canvas.getBoundingClientRect();
  const scaleX = canvas.width/rect.width, scaleY = canvas.height/rect.height;
  const x=(e.clientX-rect.left)*scaleX, y=(e.clientY-rect.top)*scaleY;
  const c=Math.min(COLS-1, Math.max(0, Math.floor(x/cellSize)));
  const r=Math.min(ROWS-1, Math.max(0, Math.floor(y/cellSize)));
  return {r,c};
}

function applyBrush(r,c){
  if(gridAnimating) return;
  if(brush==='start'){ if(!(r===end.r&&c===end.c)){ start={r,c}; drawGrid(); } return; }
  if(brush==='end'){ if(!(r===start.r&&c===start.c)){ end={r,c}; drawGrid(); } return; }
  if((r===start.r&&c===start.c)||(r===end.r&&c===end.c)) return;
  const cell=grid[r][c];
  if(brush==='wall'){ cell.isWall=true; cell.weight=1; }
  else if(brush==='weight'){ cell.isWall=false; cell.weight=5; }
  else if(brush==='erase'){ cell.isWall=false; cell.weight=1; }
  drawGrid();
}

canvas.addEventListener('pointerdown', e=>{ pointerDown=true; const {r,c}=cellFromEvent(e); applyBrush(r,c); });
canvas.addEventListener('pointermove', e=>{ if(pointerDown){ const {r,c}=cellFromEvent(e); applyBrush(r,c); } });
window.addEventListener('pointerup', ()=> pointerDown=false);

document.querySelectorAll('[data-brush]').forEach(btn=>{
  if(!btn.dataset.brush || btn.dataset.brush==='none') return;
  btn.addEventListener('click', ()=>{
    document.querySelectorAll('[data-brush]').forEach(b=>b.classList.remove('active'));
    btn.classList.add('active');
    brush=btn.dataset.brush;
  });
});

const gridAlgoSelect=document.getElementById('gridAlgo');
const gridAlgoDesc=document.getElementById('gridAlgoDesc');
function updateGridDesc(){ gridAlgoDesc.textContent = ALGO_DESCRIPTIONS[gridAlgoSelect.value]; }
gridAlgoSelect.addEventListener('change', updateGridDesc);
updateGridDesc();

function gridNeighbors(r,c){
  const dirs=[[-1,0],[1,0],[0,-1],[0,1]];
  const out=[];
  for(const [dr,dc] of dirs){
    const nr=r+dr, nc=c+dc;
    if(nr>=0&&nr<ROWS&&nc>=0&&nc<COLS&&!grid[nr][nc].isWall){
      out.push({id:`${nr},${nc}`, weight:grid[nr][nc].weight});
    }
  }
  return out;
}

function clearPathState(){
  for(let r=0;r<ROWS;r++) for(let c=0;c<COLS;c++){ if(grid[r][c].state!=='idle') grid[r][c].state='idle'; }
}

document.getElementById('gridClearPath').onclick=()=>{ if(gridAnimating) return; clearPathState(); drawGrid(); setGridStats(null); setGridStatus('Path cleared.'); };
document.getElementById('gridClearWalls').onclick=()=>{
  if(gridAnimating) return;
  for(let r=0;r<ROWS;r++) for(let c=0;c<COLS;c++){ grid[r][c].isWall=false; grid[r][c].weight=1; }
  drawGrid(); setGridStatus('Walls and terrain cleared.');
};
document.getElementById('gridReset').onclick=()=>{
  if(gridAnimating) return;
  makeGrid(); start={r:12,c:6}; end={r:12,c:43}; drawGrid(); setGridStats(null); setGridStatus('Grid reset.');
};

document.getElementById('gridMaze').onclick=()=>{
  if(gridAnimating) return;
  generateMaze();
  drawGrid();
  setGridStatus('Maze generated.');
};

function generateMaze(){
  for(let r=0;r<ROWS;r++) for(let c=0;c<COLS;c++){ grid[r][c].isWall=false; grid[r][c].weight=1; }
  const density=0.34;
  for(let r=0;r<ROWS;r++){
    for(let c=0;c<COLS;c++){
      if((r===start.r&&c===start.c)||(r===end.r&&c===end.c)) continue;
      if(Math.random()<density) grid[r][c].isWall=true;
    }
  }
  // guarantee solvability: clear random walls until reachable
  let attempts=0;
  while(!gridReachable() && attempts<3000){
    const r=Math.floor(Math.random()*ROWS), c=Math.floor(Math.random()*COLS);
    grid[r][c].isWall=false;
    attempts++;
  }
}
function gridReachable(){
  const seen=new Set([`${start.r},${start.c}`]);
  const q=[[start.r,start.c]];
  while(q.length){
    const [r,c]=q.shift();
    if(r===end.r&&c===end.c) return true;
    for(const {id} of gridNeighbors(r,c)){
      if(!seen.has(id)){ seen.add(id); const [nr,nc]=id.split(',').map(Number); q.push([nr,nc]); }
    }
  }
  return false;
}

function setGridStats({visited=null, length=null, cost=null, found=null}={}){
  document.getElementById('gStatVisited').textContent = visited===null?'—':visited;
  document.getElementById('gStatLength').textContent = length===null?'—':length;
  document.getElementById('gStatCost').textContent = cost===null?'—':cost;
  document.getElementById('gStatFound').textContent = found===null?'—':(found?'Found':'No path');
}
function setGridStatus(msg, warn=false){
  const el=document.getElementById('gridStatus');
  el.textContent=msg; el.classList.toggle('warn', warn);
}

document.getElementById('gridVisualize').onclick=async ()=>{
  if(gridAnimating) return;
  clearPathState(); drawGrid();
  const type=gridAlgoSelect.value;
  const startId=`${start.r},${start.c}`, endId=`${end.r},${end.c}`;
  const {visitedOrder, path, cost} = runSearch(type, {
    startId, endId,
    getNeighbors: id=>{ const [r,c]=id.split(',').map(Number); return gridNeighbors(r,c); },
    heuristic: id=>{ const [r,c]=id.split(',').map(Number); return Math.abs(r-end.r)+Math.abs(c-end.c); }
  });

  gridAnimating=true;
  setGridButtonsDisabled(true);
  const batch=SPEED_BATCH[document.getElementById('gridSpeed').value];
  setGridStatus('Exploring…');

  let i=0;
  await new Promise(resolve=>{
    function step(){
      let n=0;
      while(n<batch && i<visitedOrder.length){
        const {id}=visitedOrder[i];
        const [r,c]=id.split(',').map(Number);
        if(!(r===start.r&&c===start.c)&&!(r===end.r&&c===end.c)) grid[r][c].state='visited';
        i++; n++;
      }
      drawGrid();
      if(i<visitedOrder.length) requestAnimationFrame(step); else resolve();
    }
    step();
  });

  if(path){
    let pi=0;
    await new Promise(resolve=>{
      function stepPath(){
        let n=0;
        while(n<Math.max(1,Math.floor(batch/3)) && pi<path.length){
          const [r,c]=path[pi].split(',').map(Number);
          if(!(r===start.r&&c===start.c)&&!(r===end.r&&c===end.c)) grid[r][c].state='path';
          pi++; n++;
        }
        drawGrid();
        if(pi<path.length) requestAnimationFrame(stepPath); else resolve();
      }
      stepPath();
    });
  }

  const pathCost = path ? path.reduce((sum,id,idx)=>{
    if(idx===0) return 0;
    const [r,c]=id.split(',').map(Number);
    return sum + grid[r][c].weight;
  },0) : null;

  setGridStats({ visited: visitedOrder.length, length: path?path.length:'—', cost: path?pathCost:'—', found: !!path });
  setGridStatus(path ? `Done — ${type.toUpperCase()} found a path.` : 'No path exists between start and end.', !path);
  gridAnimating=false;
  setGridButtonsDisabled(false);
};

function setGridButtonsDisabled(disabled){
  ['gridVisualize','gridMaze','gridClearPath','gridClearWalls','gridReset'].forEach(id=>{
    document.getElementById(id).disabled=disabled;
  });
}

/* ============================================================
   MAP MODE
   ============================================================ */
let map, startMarker=null, endMarker=null, roadGraph=null;
let mapPointMode='start';
let visitedLayerGroup, pathLayerGroup;
let mapAnimating=false;

function initMap(){
  map = L.map('mapEl', {zoomControl:true}).setView([40.7128,-74.0060], 13);
  // Get a free key at https://carto.com/basemaps/apikey and paste it below.
  const CARTO_API_KEY = 'cb1_3ldh_1_510f1628a9d2a40c0b20db41';
  L.tileLayer(`https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png?key=${CARTO_API_KEY}`, {
    maxZoom:19,
    attribution:'&copy; OpenStreetMap contributors &copy; CARTO'
  }).addTo(map);

  visitedLayerGroup = L.layerGroup().addTo(map);
  pathLayerGroup = L.layerGroup().addTo(map);

  map.on('click', e=>{
    if(mapAnimating) return;
    if(mapPointMode==='start'){ setStartPoint(e.latlng); }
    else if(mapPointMode==='end'){ setEndPoint(e.latlng); }
  });

  if(navigator.geolocation){
    navigator.geolocation.getCurrentPosition(
      pos=> map.setView([pos.coords.latitude,pos.coords.longitude],14),
      ()=>{ /* keep default view */ }
    );
  }
}

function setMapPointMode(mode){
  mapPointMode = mode;
  document.querySelectorAll('[data-mapmode]').forEach(b=>b.classList.toggle('active', b.dataset.mapmode===mode));
}
document.querySelectorAll('[data-mapmode]').forEach(btn=>{
  btn.addEventListener('click', ()=> setMapPointMode(btn.dataset.mapmode));
});

function setStartPoint(latlng){
  if(startMarker) map.removeLayer(startMarker);
  startMarker = L.circleMarker(latlng, {radius:8, color:'#ff5c9e', fillColor:'#ff5c9e', fillOpacity:1, weight:2}).addTo(map);
  checkReadyToVisualize();
  if(!endMarker) setMapPointMode('end'); // auto-advance so the next click sets the endpoint
}
function setEndPoint(latlng){
  if(endMarker) map.removeLayer(endMarker);
  endMarker = L.circleMarker(latlng, {radius:8, color:'#3ee08a', fillColor:'#3ee08a', fillOpacity:1, weight:2}).addTo(map);
  checkReadyToVisualize();
}
function checkReadyToVisualize(){
  document.getElementById('mapVisualize').disabled = !(startMarker && endMarker && roadGraph);
}

document.getElementById('mapSearchBtn').onclick = doGeocode;
document.getElementById('mapSearchInput').addEventListener('keydown', e=>{ if(e.key==='Enter') doGeocode(); });
async function doGeocode(){
  const q=document.getElementById('mapSearchInput').value.trim();
  if(!q) return;
  setMapStatus('Searching…');
  try{
    const res = await fetch(`https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(q)}`);
    const data = await res.json();
    if(data.length===0){ setMapStatus('No results for that search.', true); return; }
    const {lat, lon} = data[0];
    map.setView([parseFloat(lat), parseFloat(lon)], 14);
    setMapStatus('Location found — load the road network once you are zoomed where you want.');
  }catch(err){ setMapStatus('Search failed — check your connection.', true); }
}

const mapAlgoSelect=document.getElementById('mapAlgo');
const mapAlgoDesc=document.getElementById('mapAlgoDesc');
function updateMapDesc(){ mapAlgoDesc.textContent = ALGO_DESCRIPTIONS[mapAlgoSelect.value]; }
mapAlgoSelect.addEventListener('change', updateMapDesc);
updateMapDesc();

function setMapStatus(msg, warn=false){
  const el=document.getElementById('mapStatus');
  el.textContent=msg; el.classList.toggle('warn', warn);
}
function setMapStats({nodes=null, visited=null, dist=null, found=null}={}){
  document.getElementById('mStatNodes').textContent = nodes===null?'—':nodes;
  document.getElementById('mStatVisited').textContent = visited===null?'—':visited;
  document.getElementById('mStatDist').textContent = dist===null?'—':dist;
  document.getElementById('mStatFound').textContent = found===null?'—':(found?'Found':'No path');
}

document.getElementById('mapLoadRoads').onclick = loadRoadNetwork;
// overpass-api.de now rejects preflighted POST requests from browser origins
// with HTTP 406. A GET request never triggers a CORS preflight, so it slips
// past that block. Mirrors are tried in order in case one is down or busy.
const OVERPASS_ENDPOINTS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
  'https://overpass.private.coffee/api/interpreter'
];
async function loadRoadNetwork(){
  if(map.getZoom() < 13){
    setMapStatus('Zoom in a bit more before loading roads (Overpass needs a smaller area).', true);
    return;
  }
  const b = map.getBounds();
  const bbox = `${b.getSouth()},${b.getWest()},${b.getNorth()},${b.getEast()}`;
  const query = `[out:json][timeout:25];way["highway"]["highway"!~"^(footway|path|steps|cycleway|proposed|construction|corridor|elevator)$"](${bbox});out body;>;out skel qt;`;

  document.getElementById('mapLoadRoads').disabled = true;

  for(const endpoint of OVERPASS_ENDPOINTS){
    const host = new URL(endpoint).hostname;
    setMapStatus(`Fetching road network from ${host}…`);
    try{
      const res = await fetch(`${endpoint}?data=${encodeURIComponent(query)}`);
      if(!res.ok) throw new Error('bad response ' + res.status);
      const data = await res.json();
      roadGraph = buildGraph(data.elements);
      document.getElementById('mapLoadRoads').disabled = false;
      setMapStats({nodes: roadGraph.nodes.size, visited:null, dist:null, found:null});
      setMapStatus(`Loaded ${roadGraph.nodes.size} intersections. Set a start and end point on the map.`);
      checkReadyToVisualize();
      return;
    }catch(err){
      continue; // try the next mirror
    }
  }

  document.getElementById('mapLoadRoads').disabled = false;
  setMapStatus('Could not load roads from any Overpass mirror — the area may be too large, or they are all busy. Try again or zoom in further.', true);
}

function buildGraph(elements){
  const nodeCoords = new Map(); // ALL raw OSM nodes, incl. shape points along curves
  for(const el of elements){
    if(el.type==='node'){ nodeCoords.set(el.id, {lat:el.lat, lon:el.lon}); }
  }

  const ways = [];
  for(const el of elements){
    if(el.type==='way' && el.nodes && el.nodes.length>1){
      const filtered = el.nodes.filter(id=>nodeCoords.has(id));
      if(filtered.length>1) ways.push(filtered);
    }
  }

  // A node is a real "intersection" only if 2+ ways touch it. Everything
  // else is just a shape point OSM uses to draw a road's curve — those get
  // collapsed into the edge between the intersections on either side of them
  // (their distance still counts toward the edge weight, and their
  // coordinates are kept so the road still renders with its real curve).
  const refCount = new Map();
  for(const wayNodes of ways){
    for(const id of wayNodes) refCount.set(id, (refCount.get(id)||0)+1);
  }
  const isIntersection = id => (refCount.get(id)||0) > 1;

  const nodes = new Map();           // id -> {lat, lon}, intersections only
  const adjacency = new Map();       // id -> [{id, weight}]
  const edgeShapes = new Map();      // "a|b" -> [[lat,lon], ...] full curve, a -> b

  for(const wayNodes of ways){
    let segStart = 0; // index of the last intersection we passed
    for(let i=1;i<wayNodes.length;i++){
      const isEnd = i===wayNodes.length-1;
      if(isIntersection(wayNodes[i]) || isEnd){
        const aId = wayNodes[segStart], bId = wayNodes[i];
        if(aId!==bId){
          let dist=0;
          const shape=[];
          for(let k=segStart;k<i;k++){
            const p1=nodeCoords.get(wayNodes[k]), p2=nodeCoords.get(wayNodes[k+1]);
            dist += haversine(p1,p2);
            shape.push([p1.lat,p1.lon]);
          }
          shape.push([nodeCoords.get(bId).lat, nodeCoords.get(bId).lon]);

          nodes.set(aId, nodeCoords.get(aId));
          nodes.set(bId, nodeCoords.get(bId));
          addEdge(adjacency, aId, bId, dist);
          addEdge(adjacency, bId, aId, dist);
          edgeShapes.set(aId+'|'+bId, shape);
          edgeShapes.set(bId+'|'+aId, shape.slice().reverse());
        }
        segStart = i;
      }
    }
  }
  return {nodes, adjacency, edgeShapes};
}
function addEdge(adjacency, a, b, w){
  if(!adjacency.has(a)) adjacency.set(a, []);
  adjacency.get(a).push({id:b, weight:w});
}
function haversine(p1, p2){
  const R=6371000;
  const toRad=x=>x*Math.PI/180;
  const dLat=toRad(p2.lat-p1.lat), dLon=toRad(p2.lon-p1.lon);
  const a=Math.sin(dLat/2)**2 + Math.cos(toRad(p1.lat))*Math.cos(toRad(p2.lat))*Math.sin(dLon/2)**2;
  return 2*R*Math.asin(Math.sqrt(a));
}
function nearestNode(latlng){
  let best=null, bestDist=Infinity;
  for(const [id, coord] of roadGraph.nodes){
    const d = haversine({lat:latlng.lat, lon:latlng.lng}, coord);
    if(d<bestDist){ bestDist=d; best=id; }
  }
  return best;
}

document.getElementById('mapClear').onclick=()=>{
  if(mapAnimating) return;
  visitedLayerGroup.clearLayers();
  pathLayerGroup.clearLayers();
  if(startMarker){ map.removeLayer(startMarker); startMarker=null; }
  if(endMarker){ map.removeLayer(endMarker); endMarker=null; }
  setMapStats({nodes: roadGraph?roadGraph.nodes.size:null});
  setMapStatus('Cleared. Set new start/end points.');
  checkReadyToVisualize();
  setMapPointMode('start');
};

document.getElementById('mapVisualize').onclick = async ()=>{
  if(mapAnimating || !roadGraph || !startMarker || !endMarker) return;
  mapAnimating = true;
  document.getElementById('mapVisualize').disabled = true;
  document.getElementById('mapLoadRoads').disabled = true;
  visitedLayerGroup.clearLayers();
  pathLayerGroup.clearLayers();

  const startId = nearestNode(startMarker.getLatLng());
  const endId = nearestNode(endMarker.getLatLng());
  const endCoord = roadGraph.nodes.get(endId);
  const type = mapAlgoSelect.value;

  setMapStatus('Searching the road network…');

  const {visitedOrder, path} = runSearch(type, {
    startId, endId,
    getNeighbors: id => roadGraph.adjacency.get(id) || [],
    heuristic: id => haversine(roadGraph.nodes.get(id), endCoord)
  });

  const batch = SPEED_BATCH[document.getElementById('mapSpeed').value];
  let i=0;
  await new Promise(resolve=>{
    function step(){
      let n=0;
      while(n<batch && i<visitedOrder.length){
        const {id, from} = visitedOrder[i];
        if(from!==null && from!==undefined){
          const shape = roadGraph.edgeShapes.get(from+'|'+id);
          if(shape){
            L.polyline(shape, {color:'#2dd4e8', weight:2, opacity:0.55}).addTo(visitedLayerGroup);
          }
        }
        i++; n++;
      }
      if(i<visitedOrder.length){ requestAnimationFrame(step); } else resolve();
    }
    step();
  });

  let totalDist = 0;
  if(path){
    for(let k=0;k<path.length-1;k++){
      const a=roadGraph.nodes.get(path[k]), b=roadGraph.nodes.get(path[k+1]);
      totalDist += haversine(a,b);
      const shape = roadGraph.edgeShapes.get(path[k]+'|'+path[k+1]) || [[a.lat,a.lon],[b.lat,b.lon]];
      L.polyline(shape, {color:'#ffb648', weight:4, opacity:0.95}).addTo(pathLayerGroup);
    }
  }

  setMapStats({
    nodes: roadGraph.nodes.size,
    visited: visitedOrder.length,
    dist: path ? (totalDist/1000).toFixed(2)+' km' : '—',
    found: !!path
  });
  setMapStatus(path ? `Done — ${type.toUpperCase()} found a route.` : 'No route found between those points on the loaded roads.', !path);

  mapAnimating = false;
  document.getElementById('mapVisualize').disabled = false;
  document.getElementById('mapLoadRoads').disabled = false;
};

