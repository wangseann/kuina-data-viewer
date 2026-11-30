// Counts and indexed PNGs are in the same immutable sector order as the plot axes.
window.KuinaRhoLines = (() => {
  const root = 'assets/rho-lines-20261130/';
  const n = 3972;
  const format = v => v.toLocaleString('en-US');
  const percent = (hits, total) => (100 * hits / total).toFixed(2) + '%';

  function matches(records, metric, minimum) {
    return records.map(([total, valid, red, strict], index) => ({
      index, total, valid, hits: metric === 'strict' ? strict : red
    })).filter(r => r.hits > 0 && 1000 * r.hits >= minimum * r.total)
      .sort((a,b) => b.hits * a.total - a.hits * b.total || a.index - b.index);
  }

  function runs(matches) {
    const sorted = matches.map(r => r.index).sort((a,b) => a-b);
    const spans = [];
    for (const index of sorted) {
      const last = spans[spans.length - 1];
      if (last && last[0] + last[1] === index) last[1]++;
      else spans.push([index, 1]);
    }
    return spans;
  }

  function setup(names, instruments, fields, bounds, dialog) {
    const controllers = new Map();
    let modal = null;
    const panels = [...document.querySelectorAll('fieldset[data-line-view]')];
    const statistics = fetch(root+'line-counts.json').then(async response => {
      if (!response.ok) throw Error('Missing counts');
      const data = await response.json();
      if (data.index_sha256 !== '79a8e0f3f0f53010fdc2bdc49df28be4c5f7fc1a02938a0a09d81b2b5be20cc5') throw Error('Matrix order mismatch');
      return data;
    });
    for (const panel of panels) {
      const home = panel.parentElement;
      const view = panel.dataset.lineView;
      const section = home.closest('section');
      const figures = [...section.querySelectorAll('figure[data-line-metric]')];
      const form = name => panel.querySelector('[name="'+name+'"]');
      const share = form('share'), criterion = form('criterion'), direction = form('direction');
      const status = panel.querySelector('.line-status'), lists = panel.querySelector('.line-lists');
      const more = panel.querySelector('[data-more]');
      const pictures = new Map();
      const canvases = new Map();
      let stats, rows, columns, rowSpans, colSpans, detailMetric, frame, limit = 10, revision = 0;

      function canvasFor(surface) {
        if (canvases.has(surface)) return canvases.get(surface);
        const canvas = document.createElement('canvas');
        canvas.className = 'line-raster';
        canvas.setAttribute('aria-hidden','true');
        Object.assign(canvas.style,{
          left: (100*bounds.x/828)+'%', top: (100*bounds.y/756)+'%',
          width: (100*bounds.side/828)+'%', height: (100*bounds.side/756)+'%'
        });
        canvas.hidden = true;
        surface.querySelector('img').after(canvas);
        canvases.set(surface,canvas);
        return canvas;
      }

      function picture(key) {
        if (!pictures.has(key)) {
          const img = new Image();
          img.src = root+view+'/'+key+'.png';
          pictures.set(key,img.decode().then(() => {
            if (img.naturalWidth!==n || img.naturalHeight!==n) throw Error('Matrix image mismatch');
            return img;
          }).catch(error => { pictures.delete(key); throw error; }));
        }
        return pictures.get(key);
      }

      async function paint() {
        if (!stats) return;
        const version = ++revision;
        const active = Number(share.value)>0 || criterion.value==='strict';
        const filterState = [criterion.value, direction.value, share.value].join(':');
        const surfaces = figures.map(f => [f.querySelector('.plot-preview'), f.dataset.lineMetric]);
        if (detailMetric) surfaces.push([dialog.querySelector('.plot-preview'),detailMetric]);
        try {
          await Promise.all(surfaces.map(async ([surface,metric]) => {
            const canvas = canvasFor(surface);
            if (!active) { canvas.hidden=true; return; }
            if (canvas.dataset.filterState !== filterState) canvas.hidden=true;
            const key = criterion.value==='strict' ? 'strict' : metric;
            // Only decoded PNG colours are read by the browser. Scientific values stay private.
            const img = await picture(key);
            if (version!==revision) return;
            const w = Math.max(1,Math.min(n,Math.round(surface.clientWidth*bounds.side/828*devicePixelRatio)));
            canvas.width=canvas.height=w;
            const ctx=canvas.getContext('2d');
            ctx.fillStyle='#e1e8ec';
            ctx.fillRect(0,0,w,w);
            const scale=w/n;
            // Give an isolated passing line at least one display pixel at overview scale.
            for (const [start,length] of rowSpans) {
              ctx.drawImage(img,0,start,n,length,0,Math.floor(start*scale),w,Math.max(1,Math.ceil((start+length)*scale)-Math.floor(start*scale)));
            }
            for (const [start,length] of colSpans) {
              ctx.drawImage(img,start,0,length,n,Math.floor(start*scale),0,Math.max(1,Math.ceil((start+length)*scale)-Math.floor(start*scale)),w);
            }
            canvas.dataset.filterState=filterState;
            canvas.hidden=false;
          }));
        } catch {
          if (version!==revision) return;
          for (const canvas of canvases.values()) canvas.hidden=true;
          status.textContent='The filtered image could not load. The original plot is shown. Change the slider to retry.';
        }
      }

      function schedule() {
        revision++;
        cancelAnimationFrame(frame);
        frame=requestAnimationFrame(paint);
      }

      function rankings() {
        lists.replaceChildren();
        const groups=[];
        if (direction.value!=='columns') groups.push(['Rows',rows]);
        if (direction.value!=='rows') groups.push(['Columns',columns]);
        for (const [title, records] of groups) {
          const block=document.createElement('div');
          const heading=document.createElement('strong');
          heading.textContent=title+' · '+format(records.length)+' matches';
          const list=document.createElement('ol');
          for (const r of records.slice(0,limit)) {
            const [ticker,field]=names[r.index];
            const li=document.createElement('li'), detail=document.createElement('small');
            li.append(instruments[ticker]+' · '+fields[field]);
            detail.textContent='#'+format(r.index+1)+' · '+ticker+' · '+percent(r.hits,r.total)+' ('+format(r.hits)+' of '+format(r.total)+')';
            li.append(detail); list.append(li);
          }
          block.append(heading,list); lists.append(block);
        }
        more.hidden=!groups.some(([,records])=>records.length>limit);
      }

      function update() {
        if (!stats) return;
        const minimum=Math.round(Number(share.value)*10);
        panel.querySelector('output').textContent=share.value+'%';
        rows=matches(stats.rows,criterion.value,minimum);
        columns=matches(stats.columns,criterion.value,minimum);
        const useRows=direction.value!=='columns', useCols=direction.value!=='rows';
        rowSpans=useRows ? runs(rows) : [];
        colSpans=useCols ? runs(columns) : [];
        const totals=[];
        if (useRows) totals.push(format(rows.length)+' rows');
        if (useCols) totals.push(format(columns.length)+' columns');
        const original=minimum===0 && criterion.value==='win';
        for (const key of pictures.keys()) {
          if (original || (key==='strict') !== (criterion.value==='strict')) pictures.delete(key);
        }
        status.textContent=original ? 'Unfiltered matrices. Increase the slider to isolate lines.' :
          totals.join(' and ')+' pass at '+share.value+'%. '+(rowSpans.length+colSpans.length ?
          'Pale blue-grey areas are filtered out. Same-instrument comparisons are masked.' : 'No lines meet this setting.');
        limit=10; rankings(); schedule();
      }

      for (const control of [share, direction, criterion]) control.addEventListener('input', update);
      panel.querySelector('[data-reset]').addEventListener('click',()=>{
        share.value='0'; direction.value='rows'; criterion.value='win'; update();
      });
      more.addEventListener('click',()=>{limit+=10;rankings();});
      const observer=new ResizeObserver(schedule);
      for (const f of figures) observer.observe(f.querySelector('.plot-preview'));
      statistics.then(data=>{
        stats=data[view];
        for (const axis of ['rows','columns']) {
          if (!Array.isArray(stats[axis]) || stats[axis].length!==n) throw Error('Missing axis');
        }
        panel.disabled=false; update();
      }).catch(()=>{status.textContent='Line counts unavailable. Reload to retry.';});
      const detailSurface=dialog.querySelector('.plot-preview');
      controllers.set(section, {
        open(metric) {
          detailMetric=metric;
          dialog.querySelector('.detail-pane').before(panel);
          observer.observe(detailSurface); schedule();
        },
        close() {
          detailMetric=null; observer.unobserve(detailSurface); revision++;
          const canvas=canvases.get(detailSurface);
          if (canvas) {canvas.remove();canvases.delete(detailSurface);}
          home.append(panel); schedule();
        }
      });
    }
    return {
      open(figure) {
        const metric=figure.dataset.lineMetric;
        if (!metric) return;
        modal=controllers.get(figure.closest('section'));
        modal?.open(metric);
      },
      close() { modal?.close(); modal=null; }
    };
  }
  return {setup};
})();
