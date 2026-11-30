// Axes rectangle in the renderer's 828 × 756 SVG viewBox, shared by all matrix images.
const bounds = { x: 115.92, y: 101.81034, side: 469.21932 };
const count = 3972;
const fieldNames = {
  open: 'Opening price', high: 'High price', low: 'Low price', close: 'Closing price',
  volume: 'Trading volume', trade_count: 'Number of trades', trades: 'Number of trades',
  vwap: 'Volume-weighted average price', quote_volume: 'Trading volume in quote currency',
  taker_buy_base: 'Taker buy volume in base currency', taker_buy_quote: 'Taker buy volume in quote currency',
  value: 'Water level above gauge zero (cm)'
};
const clamp = n => Math.max(0, Math.min(count - 1, n));
const position = (index, start) => start + (index + 0.5) * bounds.side / count;

function hit(x, y) {
  const {x: left, y: top, side} = bounds;
  const right = left + side, bottom = top + side;
  const col = x >= left && x < right ? clamp(Math.floor((x - left) * count / side)) : null;
  const row = y >= top && y < bottom ? clamp(Math.floor((y - top) * count / side)) : null;
  if (row !== null && col !== null) return {row, col};
  if (row !== null && x >= left - 14 && x < left) return {row, col: null};
  if (col !== null && y >= bottom && y < bottom + 10) return {row: null, col};
  if (col !== null && y >= top - 9 && y < top) return {row: null, col};
  return null;
}

async function start() {
  const hint = document.querySelector('#matrix-help');
  async function readIndex(url) {
    const response = await fetch(url);
    if (!response.ok) throw Error('Index unavailable');
    return response.json();
  }
  const [names, instruments] = await Promise.all([
    readIndex(document.querySelector('main').dataset.matrixIndex || 'assets/matrix-series-20261130.json'),
    readIndex('assets/matrix-instrument-names-20261130.json')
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
  const lines = window.KuinaRhoLines?.setup(names, instruments, fieldNames, bounds, dialog);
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
    if (surface.closest('dialog')) {
      if (cell.row !== null) detailCell.row = cell.row;
      if (cell.col !== null) detailCell.col = cell.col;
    }
    const overlay = surface.querySelector('.matrix-guides');
    overlay.setAttribute('visibility', 'visible');
    const words = [];
    for (const [axis, index] of Object.entries(cell)) {
      const line = overlay.querySelector('.guide-' + axis);
      line.setAttribute('visibility', index === null ? 'hidden' : 'inherit');
      if (index === null) continue;
      const horizontal = axis === 'row';
      const attr = horizontal ? 'y' : 'x';
      const pos = position(index, horizontal ? bounds.y : bounds.x);
      line.setAttribute(attr + '1', pos);
      line.setAttribute(attr + '2', pos);
      const [label, field, category] = names[index];
      const type = category.split(' · ')[0];
      words.push((horizontal ? 'Row ' : 'Column ') + (index + 1).toLocaleString('en-US') +
        ' · ' + instruments[label] + (category === 'weather' ? '' : ' [' + label + ']') +
        ' · ' + fieldNames[field] + '\n' + KuinaMarkets.detail(type,label));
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

  function enable(surface) {
    const image = surface.querySelector('img');
    const ns = 'http://www.w3.org/2000/svg';
    const overlay = document.createElementNS(ns, 'svg');
    overlay.classList.add('matrix-guides');
    overlay.setAttribute('viewBox', '0 0 828 756');
    overlay.setAttribute('aria-hidden', 'true');
    overlay.setAttribute('visibility', 'hidden');
    for (const [axis, attr, start] of [['row', 'x', bounds.x], ['col', 'y', bounds.y]]) {
      const line = document.createElementNS(ns, 'line');
      line.classList.add('guide-' + axis);
      line.setAttribute(attr + '1', start);
      line.setAttribute(attr + '2', start + bounds.side);
      line.setAttribute('vector-effect', 'non-scaling-stroke');
      overlay.append(line);
    }
    surface.append(overlay);
    surface.tabIndex = 0;
    surface.setAttribute('role', 'group');
    surface.setAttribute('aria-label', image.alt + '. Use arrow keys to inspect adjacent series.');
    function point(event) {
      const r = surface.getBoundingClientRect();
      show(surface, hit((event.clientX - r.left) * 828 / r.width, (event.clientY - r.top) * 756 / r.height),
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
      if (active !== surface && surface.closest('dialog')) Object.assign(cell, detailCell);
      if (directions[event.key]) {
        const [axis, step] = directions[event.key];
        cell[axis] = clamp((cell[axis] ?? 0) + step);
      }
      const r = surface.getBoundingClientRect();
      const px = r.left + position(cell.col ?? 0, bounds.x) * r.width / 828;
      const py = r.top + position(cell.row ?? 0, bounds.y) * r.height / 756;
      show(surface, cell, px, py);
    });
  }

  document.querySelectorAll('.plot-preview').forEach(enable);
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
      detailCell = {};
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
    const r = detailImage.getBoundingClientRect();
    const center = Math.floor(count / 2);
    detailPane.scrollTo(position(detailCell.col ?? center, bounds.x) * r.width / 828 - detailPane.clientWidth / 2,
                        position(detailCell.row ?? center, bounds.y) * r.height / 756 - detailPane.clientHeight / 2);
  });
  document.addEventListener('pointerdown', e => { if (!e.target.closest('.plot-preview')) clear(); });
  document.addEventListener('scroll', clear, true);
  window.addEventListener('resize', clear);
  hint.textContent = 'Hover or tap a cell to identify both series. Use the left or bottom axis for one series. Tab to a plot and use the arrow keys to move one index at a time.';
  const snapshot = document.querySelector('#matrix-snapshot');
  if (snapshot) {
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
