// Axes rectangle in the renderer's 828 × 756 SVG viewBox, shared by all matrix images.
const bounds = { x: 115.92, y: 101.81034, side: 469.21932 };
const count = 4175;
const fieldNames = {
  open: 'Opening price', high: 'High price', low: 'Low price', close: 'Closing price',
  volume: 'Trading volume', trade_count: 'Number of trades', trades: 'Number of trades',
  vwap: 'Volume-weighted average price', quote_volume: 'Trading volume in quote currency',
  taker_buy_base: 'Taker buy volume in base currency', taker_buy_quote: 'Taker buy volume in quote currency',
  value: 'Water level above gauge zero (cm)'
};
const fullAxes = {row: null, col: null};

function geometry(surface, axes) {
  const frame=surface.getBoundingClientRect();
  const compact=axes!==fullAxes;
  const rect=compact ? surface.querySelector('canvas').getBoundingClientRect() : frame;
  const left=compact ? rect.left : frame.left + bounds.x*frame.width/828;
  const top=compact ? rect.top : frame.top + bounds.y*frame.height/756;
  const width=compact ? rect.width : bounds.side*frame.width/828;
  const height=compact ? rect.height : bounds.side*frame.height/756;
  return {frame,left,top,width,height,rows:axes.row?.length ?? count,cols:axes.col?.length ?? count};
}

function hit(x, y, g) {
  const right=g.left+g.width, bottom=g.top+g.height;
  const col=x>=g.left && x<right ? Math.floor((x-g.left)*g.cols/g.width) : null;
  const row=y>=g.top && y<bottom ? Math.floor((y-g.top)*g.rows/g.height) : null;
  if (row!==null && col!==null) return {row,col};
  if (row!==null && x>=g.left-12 && x<g.left) return {row,col:null};
  if (col!==null && ((y>=bottom && y<bottom+10) || (y>=g.top-10 && y<g.top))) return {row:null,col};
  return null;
}

async function start() {
  const hint = document.querySelector('#matrix-help');
  async function readIndex(url) {
    const response = await fetch(url);
    if (!response.ok) throw Error('Index unavailable');
    return response.json();
  }
  for (const [key, value] of Object.entries(await readIndex('assets/sentiment-bin-1-20261201-attempt01/field-names.json'))) {
    if (!Object.hasOwn(fieldNames, key)) fieldNames[key] = value;
  }
  const [names, instruments] = await Promise.all([
    readIndex(document.querySelector('main').dataset.matrixIndex || 'assets/matrix-series-20261130.json'),
    readIndex('assets/sentiment-bin-1-20261201-attempt01/instrument-names.json')
  ]);
  if (names.length !== count || !names.every(row => Array.isArray(row) && row.length === 3 &&
      row.every(value => typeof value === 'string' && value) && typeof instruments[row[0]] === 'string' &&
      Object.hasOwn(fieldNames, row[1]))) throw Error('Invalid series names');

  const fundKey = document.querySelector('#matrix-fund-exposures');
  if (fundKey) {
    for (const fund of KuinaMarkets.fundRows(names)) {
      const row = document.createElement('li');
      const name = document.createElement(fund.reference ? 'a' : 'strong');
      name.textContent = fund.symbol;
      if (fund.reference) name.href = fund.reference;
      row.append(name,' · '+fund.kind+' · '+fund.exposure);
      fundKey.append(row);
    }
  }

  const dialog = document.querySelector('#matrix-detail');
  const axisMaps = new WeakMap();
  const detailImage = dialog.querySelector('img');
  const zoom = dialog.querySelector('input');
  const detailPane = dialog.querySelector('.detail-pane');
  const tip = document.createElement('div');
  tip.className = 'series-tooltip';
  tip.id = 'matrix-series-tip';
  tip.setAttribute('role', 'status');
  tip.hidden = true;
  let active = null;
  let selection = null;
  let detailCell = {};
  let detailFrame;

  function clear() {
    active?.querySelector('.matrix-guides').setAttribute('visibility', 'hidden');
    active?.removeAttribute('aria-describedby');
    active = null;
    selection = null;
    tip.hidden = true;
  }

  function show(surface, cell, clientX, clientY) {
    if (!cell) { clear(); return; }
    if (active !== surface) clear();
    active = surface;
    selection = cell;
    const axes=axisMaps.get(surface);
    const g=geometry(surface,axes);
    if (surface.closest('dialog')) { detailCell={...cell}; detailFrame=surface; }
    const overlay = surface.querySelector('.matrix-guides');
    overlay.setAttribute('visibility', 'visible');
    overlay.setAttribute('viewBox', '0 0 '+g.frame.width+' '+g.frame.height);
    const words = [];
    for (const [axis, displayed] of Object.entries(cell)) {
      const line = overlay.querySelector('.guide-' + axis);
      line.setAttribute('visibility', displayed === null ? 'hidden' : 'inherit');
      if (displayed === null) continue;
      const horizontal = axis === 'row';
      const left=g.left-g.frame.left, top=g.top-g.frame.top;
      const x=horizontal ? left : left+(displayed+.5)*g.width/g.cols;
      const y=horizontal ? top+(displayed+.5)*g.height/g.rows : top;
      line.setAttribute('x1',x);
      line.setAttribute('x2',horizontal ? x+g.width : x);
      line.setAttribute('y1',y);
      line.setAttribute('y2',horizontal ? y : y+g.height);
      const index=axes[axis]?.[displayed] ?? displayed;
      const [label, field, category] = names[index];
      const type = category.split(' · ')[0];
      words.push((horizontal ? 'Row ' : 'Column ') + (index + 1).toLocaleString('en-US') +
        ' · ' + instruments[label] + (category === 'weather' ? '' : ' [' + label + ']') +
        ' · ' + fieldNames[field] + '\n' + (type === 'tweets' ? 'Observed posting activity; collection completeness unverified' : KuinaMarkets.detail(type,label)));
    }
    const host = surface.closest('dialog') || document.body;
    if (tip.parentElement !== host) host.append(tip);
    const message = words.join('\n');
    if (tip.textContent !== message) tip.textContent = message;
    tip.hidden = false;
    surface.setAttribute('aria-describedby', tip.id);
    const box = tip.getBoundingClientRect();
    tip.style.left = Math.max(5, Math.min(clientX + 14, innerWidth - box.width - 5)) + 'px';
    const below = clientY + 16;
    const top = below + box.height + 5 < innerHeight ? below : clientY - box.height - 10;
    tip.style.top = Math.max(5, Math.min(top, innerHeight - box.height - 5)) + 'px';
  }

  function enable(surface, axes=fullAxes) {
    axisMaps.set(surface,axes);
    const image = surface.querySelector('img');
    const ns = 'http://www.w3.org/2000/svg';
    const overlay = document.createElementNS(ns, 'svg');
    overlay.classList.add('matrix-guides');
    overlay.setAttribute('viewBox', '0 0 828 756');
    overlay.setAttribute('aria-hidden', 'true');
    overlay.setAttribute('visibility', 'hidden');
    for (const axis of ['row','col']) {
      const line = document.createElementNS(ns, 'line');
      line.classList.add('guide-' + axis);
      line.setAttribute('vector-effect', 'non-scaling-stroke');
      overlay.append(line);
    }
    surface.append(overlay);
    surface.tabIndex = 0;
    surface.setAttribute('role', 'group');
    if (image) surface.setAttribute('aria-label', image.alt + '. Use arrow keys to inspect adjacent series.');
    function point(event) {
      show(surface, hit(event.clientX,event.clientY,geometry(surface,axes)),
           event.clientX, event.clientY);
    }
    surface.addEventListener('pointermove', event => { if (event.pointerType !== 'touch') point(event); });
    surface.addEventListener('click', point);
    surface.addEventListener('pointerleave', event => { if (event.pointerType !== 'touch' && active === surface) clear(); });
    surface.addEventListener('blur', () => { if (active === surface) clear(); });
    surface.addEventListener('keydown', event => {
      if (event.key === 'Escape') { clear(); return; }
      const directions = {ArrowUp: ['row', -1], ArrowDown: ['row', 1], ArrowLeft: ['col', -1], ArrowRight: ['col', 1]};
      if (!(event.key in directions) && event.key !== 'Enter') return;
      event.preventDefault();
      const cell = active === surface ? {...selection} : {row: 0, col: 0};
      if (active !== surface && detailFrame===surface) Object.assign(cell, detailCell);
      const g=geometry(surface,axes);
      if (directions[event.key]) {
        const [axis, step] = directions[event.key];
        const size=axis==='row' ? g.rows : g.cols;
        cell[axis] = Math.max(0,Math.min(size-1,(cell[axis] ?? 0)+step));
      }
      const px=g.left+((cell.col ?? 0)+.5)*g.width/g.cols;
      const py=g.top+((cell.row ?? 0)+.5)*g.height/g.rows;
      show(surface, cell, px, py);
    });
  }

  document.querySelectorAll('.plot-preview').forEach(surface=>enable(surface));
  const tweetBands = window.KuinaTweetBands?.setup(names, bounds);
  const lines=window.KuinaRhoLines?.setup(names,instruments,fieldNames,dialog,enable,clear,tweetBands);
  document.querySelectorAll('figure a[href]').forEach(link => {
    link.addEventListener('click', event => {
      if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      clear();
      const figure = link.closest('figure');
      const title = figure.querySelector('h3').textContent + ' · ' + figure.closest('section').querySelector('h2').textContent;
      dialog.querySelector('h2').textContent = title;
      detailImage.src = link.href;
      detailImage.alt = title;
      detailImage.parentElement.setAttribute('aria-label',title + '. Use arrow keys to inspect adjacent series.');
      dialog.querySelector('.png-link').href = link.href;
      detailCell = {}; detailFrame=null;
      zoom.checked = false;
      dialog.showModal();
      lines?.open(figure);
      detailPane.scrollTo(0, 0);
    });
  });
  dialog.querySelector('button').addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', () => { clear(); lines?.close(); });
  zoom.addEventListener('change', () => {
    clear();
    requestAnimationFrame(()=>{
      const surface=detailFrame?.isConnected && !detailFrame.hidden ? detailFrame :
        detailPane.querySelector('.compact-frame, .plot-preview:not([hidden])');
      if (!surface) return;
      const g=geometry(surface,axisMaps.get(surface));
      const pane=detailPane.getBoundingClientRect();
      const same=surface===detailFrame;
      const col=(same && detailCell.col!=null) ? detailCell.col : Math.floor(g.cols/2);
      const row=(same && detailCell.row!=null) ? detailCell.row : Math.floor(g.rows/2);
      detailPane.scrollBy(g.left+(col+.5)*g.width/g.cols-pane.left-pane.width/2,
                          g.top+(row+.5)*g.height/g.rows-pane.top-pane.height/2);
    });
  });
  document.addEventListener('pointerdown', e => { if (!e.target.closest('.plot-preview')) clear(); });
  document.addEventListener('scroll', clear, true);
  window.addEventListener('resize', clear);
  hint.textContent = 'Hover or tap a cell to identify both series. Use the left or bottom axis for one series. Tab to a plot and use the arrow keys to move one index at a time.';
  const snapshot = document.querySelector('#matrix-snapshot');
  if (snapshot && !document.querySelector("main").dataset.sentiment) {
    snapshot.textContent = KuinaMarkets.snapshotText(count);
    fetch('summary.json',{cache:'no-store'}).then(response => {
      if (!response.ok) throw Error('Current counts unavailable');
      return response.json();
    }).then(summary => {
      const current = summary.types.reduce((total,item) => total + item.confirmed_series,0);
      snapshot.textContent = KuinaMarkets.snapshotText(count,current);
    }).catch(() => { snapshot.textContent += ' See the overview for the current inventory.'; });
  }
}

start().catch(() => { document.querySelector('#matrix-help').textContent = 'Series labels could not load. Reload to retry.'; });
