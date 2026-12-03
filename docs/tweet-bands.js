// Account bands use the published row order, including the exact subset retained by a filter.
window.KuinaTweetBands = (() => {
  const colors = ['#0072b2', '#e69f00', '#009e73', '#cc79a7', '#7844a3', '#56b4e9',
    '#d55e00', '#6b7420', '#315585', '#b25274', '#2f827e', '#836347'];

  function strip(axis, handles, palette) {
    const bar = document.createElement('span');
    bar.className = 'tweet-account-strip account-' + axis;
    bar.setAttribute('aria-hidden', 'true');
    for (let first = 0; first < handles.length;) {
      let end = first + 1;
      while (end < handles.length && handles[end] === handles[first]) end++;
      const segment = document.createElement('span');
      segment.style.flexGrow = end - first;
      const handle = handles[first];
      if (handle) {
        segment.dataset.handle = handle;
        segment.style.backgroundColor = palette.get(handle);
      }
      bar.append(segment);
      first = end;
    }
    return bar;
  }

  function showKey(palette) {
    const panel = document.createElement('aside');
    panel.className = 'sector-panel tweet-account-key';
    const title = document.createElement('h2');
    title.textContent = 'Tweet account colors';
    const description = document.createElement('p');
    const swatch = document.createElement('i');
    swatch.className = 'tweet-market-swatch';
    swatch.setAttribute('aria-hidden', 'true');
    description.append(swatch, 'Purple marks all tweet series. The outer strips on the top and left identify each account.');
    const list = document.createElement('ul');
    list.className = 'sector-key';
    for (const [handle, color] of palette) {
      const item = document.createElement('li');
      const chip = document.createElement('i');
      chip.setAttribute('aria-hidden', 'true');
      chip.style.backgroundColor = color;
      item.append(chip, handle);
      list.append(item);
    }
    panel.append(title, description, list);
    document.querySelector('#stock-sectors').before(panel);
  }

  function setup(names, bounds) {
    const handles = names.map(([handle, , group]) => group.split(' · ')[0] === 'tweets' ? handle : null);
    const accounts = [...new Set(handles.filter(Boolean))];
    if (!accounts.length) return;
    // Keep the earliest handles' colors stable as later batches append accounts.
    const palette = new Map(accounts.map((handle, i) => [
      handle, colors[i] ?? `hsl(${(i * 137.508) % 360} 61% ${i % 2 ? 40 : 54}%)`
    ]));
    showKey(palette);
    const full = {row: strip('row', handles, palette), col: strip('col', handles, palette)};

    // Match the matrix rectangle in the saved images' 828 × 756 view box.
    for (const frame of document.querySelectorAll('.plot-preview')) {
      const row = full.row.cloneNode(true), col = full.col.cloneNode(true);
      const x = value => (100 * value / 828) + '%';
      const y = value => (100 * value / 756) + '%';
      const outer = bounds.side * .033, thickness = bounds.side * .013;
      Object.assign(row.style, {left:x(bounds.x - outer), top:y(bounds.y), width:x(thickness), height:y(bounds.side)});
      Object.assign(col.style, {left:x(bounds.x), top:y(bounds.y - outer), width:x(bounds.side), height:y(thickness)});
      frame.append(row, col);
    }
    return {
      compact(frame, axis, indices) {
        const peer = axis === 'row' ? 'col' : 'row';
        frame.append(full[peer].cloneNode(true), strip(axis, indices.map(i => handles[i]), palette));
      }
    };
  }
  return {setup};
})();
