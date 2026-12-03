// Counts and indexed PNGs are in the same immutable sector order as the plot axes.
window.KuinaRhoLines = (() => {
  const root = 'assets/sentiment-bin-1-20261201-attempt01/lines/';
  const n = 4175;
  const format = v => v.toLocaleString('en-US');
  const percent = (hits, total) => (100 * hits / total).toFixed(2) + '%';

  const steps = 32; // The palette stores positive advantages in (k/32, (k+1)/32].
  const indexHash = '599971234829e2360e1db18c2159dd6c774e4bd8ed4e04c8c6f8b3b782b0d25c';

  function medianLowerBound(counts, hits) {
    // Locate both middle matches, including even-sized samples spanning two bins.
    function middleBin(rank) {
      let bin=0;
      while (bin+1<counts.length && counts[bin+1]>=rank) bin++;
      return bin;
    }
    return (middleBin(Math.ceil(hits/2))+middleBin(Math.floor(hits/2)+1))/(2*steps);
  }

  function matches(records, distribution, minimum, order) {
    const selected=[];
    for (const [index,[total]] of records.entries()) {
      const bins=distribution[index];
      const hits=bins[0];
      if (hits && 1000*hits>=minimum*total) {
        selected.push({index,total,hits,median:medianLowerBound(bins,hits)});
      }
    }
    return selected.sort((a,b)=>(order==='median' && b.median-a.median) ||
      b.hits*a.total-a.hits*b.total || a.index-b.index);
  }

  async function readJSON(url) {
    const response=await fetch(url);
    if (!response.ok) throw Error('Missing counts');
    return response.json();
  }

  function runs(indices) {
    const spans = [];
    for (const index of indices) {
      const last = spans[spans.length - 1];
      if (last && last[0] + last[1] === index) last[1]++;
      else spans.push([index, 1]);
    }
    return spans;
  }

  // Match the saved plots' sector and market palette.
  const bandColors = {
    commodities: '#1f77b4', crypto: '#ff7f0e', derivatives: '#2ca02c',
    weather: '#ab88d0', tweets: '#9555b2',
    'basic materials': '#856344', 'consumer discretionary': '#c34e83',
    'consumer staples': '#386641', energy: '#ee801d', finance: '#3558a3',
    'health care': '#16a89d', industrials: '#8056a5', miscellaneous: '#67737c',
    'real estate': '#c1a348', technology: '#0786bf', telecommunications: '#ab4338',
    utilities: '#758f33', 'funds & etps': '#42434d'
  };

  function axisStrip(axis, bands) {
    const strip = document.createElement('span');
    strip.className = 'compact-strip strip-' + axis;
    strip.setAttribute('aria-hidden', 'true');
    for (let start = 0; start < bands.length;) {
      let end = start + 1;
      while (end < bands.length && bands[end] === bands[start]) end++;
      const segment = document.createElement('span');
      segment.style.backgroundColor = bandColors[bands[start].toLowerCase()] || '#808080';
      segment.style.flexGrow = end - start;
      strip.append(segment);
      start = end;
    }
    return strip;
  }

  function setup(names, instruments, fields, dialog, enableHover, clearHover, tweetBands) {
    const bands = names.map(([, , category]) => category.split(' · ').pop());
    const fullStrips = {row: axisStrip('row', bands), col: axisStrip('col', bands)};
    const controllers = new Map();
    let modal = null;
    const panels = [...document.querySelectorAll('fieldset[data-line-view]')];
    const statistics=readJSON(root+'line-counts.json');
    for (const panel of panels) {
      const home = panel.parentElement;
      const view = panel.dataset.lineView;
      const section = home.closest('section');
      const figures = [...section.querySelectorAll('figure[data-line-metric]')];
      const form = name => panel.querySelector('[name="'+name+'"]');
      const share = form('share'), criterion = form('criterion'), direction = form('direction');
      const status = panel.querySelector('.line-status'), lists = panel.querySelector('.line-lists');
      const more = panel.querySelector('[data-more]');
      const rankBy=form('rank');
      const pictures = new Map();
      const plots = new Map();
      let stats, distributions, rows, columns, groups, detailMetric, frame, limit = 10, revision = 0;

      function resetSurface(surface) {
        for (const block of plots.get(surface) || []) block.remove();
        plots.delete(surface);
        surface.hidden=false;
      }

      function createPlot(group) {
        const block=document.createElement('span');
        block.className='compact-block compact-'+group.axis;
        const label=document.createElement('strong');
        const frame=document.createElement('span');
        frame.className='compact-frame';
        const canvas=document.createElement('canvas');
        const peerAxis = group.axis === 'row' ? 'col' : 'row';
        frame.append(canvas, fullStrips[peerAxis].cloneNode(true),
          axisStrip(group.axis, group.indices.map(index => bands[index])));
        tweetBands?.compact(frame, group.axis, group.indices);
        const horizontal=group.axis==='row';
        const selected=group.indices.length;
        const rowCount=horizontal ? selected : n;
        const colCount=horizontal ? n : selected;
        label.textContent=format(rowCount)+' rows × '+format(colCount)+' columns';
        block.append(label,frame);
        frame.setAttribute('aria-label',label.textContent+'. Use arrow keys to inspect adjacent series.');
        enableHover(frame,{[group.axis]:group.indices});
        return block;
      }

      function drawPlot(block, group, image, enlarged) {
        const canvas=block.querySelector('canvas');
        const horizontal=group.axis==='row';
        const selected=group.indices.length;
        const side=enlarged ? n : Math.max(1, Math.min(n,block.clientWidth-(tweetBands ? 32 : 20)));
        // A square-root scale gives sparse selections more space while dense selections still shrink.
        const fraction=selected/n;
        const thinSide=Math.min(side,selected*22,Math.round(side*Math.sqrt(fraction)+20*(1-fraction)));
        const width=horizontal ? side : thinSide;
        const height=horizontal ? thinSide : side;
        canvas.style.width=width+'px';
        canvas.style.height=height+'px';
        // Give each packed series its own source pixel; CSS scales the result to the panel.
        const peerPixels=Math.min(n,Math.ceil(side*devicePixelRatio));
        canvas.width=horizontal ? peerPixels : selected;
        canvas.height=horizontal ? selected : peerPixels;
        const ctx=canvas.getContext('2d');
        let offset=0;
        for (const [start,length] of group.spans) {
          if (horizontal) ctx.drawImage(image,0,start,n,length,0,offset,peerPixels,length);
          else ctx.drawImage(image,start,0,length,n,offset,0,length,peerPixels);
          offset+=length;
        }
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
            if (!active) { resetSurface(surface); return; }
            const key = criterion.value==='strict' ? 'strict' : metric;
            const img = groups.length ? await picture(key) : null;
            if (version!==revision) return;
            let blocks=plots.get(surface);
            if (!blocks || surface.dataset.filterState!==filterState) {
              clearHover();
              resetSurface(surface);
              blocks=groups.map(createPlot);
              if (!blocks.length) {
                const empty=document.createElement('span');
                empty.className='compact-empty';
                empty.textContent='No matching lines at this threshold.';
                blocks.push(empty);
              }
              surface.after(...blocks);
              plots.set(surface,blocks);
              surface.dataset.filterState=filterState;
            }
            surface.hidden=true;
            const enlarged=surface.closest('dialog') && dialog.querySelector('.detail-tools input').checked;
            groups.forEach((group,i)=>drawPlot(blocks[i],group,img,enlarged));
          }));
        } catch {
          if (version!==revision) return;
          for (const [surface] of surfaces) resetSurface(surface);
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
            detail.textContent='#'+format(r.index+1)+' · '+ticker+' · '+percent(r.hits,r.total)+' ('+format(r.hits)+' of '+format(r.total)+') · Median advantage '+r.median+'–'+(r.median+1/steps);
            li.append(detail); list.append(li);
          }
          block.append(heading,list); lists.append(block);
        }
        more.hidden=!groups.some(([,records])=>records.length>limit);
      }

      function update() {
        if (!stats) return;
        const minimum=Math.round(Number(share.value)*10);
        panel.querySelector('[data-share]').textContent=share.value+'%';
        const distribution=distributions[criterion.value];
        rows=matches(stats.rows,distribution.rows,minimum,rankBy.value);
        columns=matches(stats.columns,distribution.columns,minimum,rankBy.value);
        const useRows=direction.value!=='columns', useCols=direction.value!=='rows';
        groups=[];
        for (const [axis,records] of [['row',useRows && rows],['col',useCols && columns]]) {
          if (!records || !records.length) continue;
          const indices=records.map(r=>r.index).sort((a,b)=>a-b);
          groups.push({axis, indices, spans:runs(indices)});
        }
        const totals=[];
        if (useRows) totals.push(format(rows.length)+' rows');
        if (useCols) totals.push(format(columns.length)+' columns');
        const original=minimum===0 && criterion.value==='win';
        for (const key of pictures.keys()) {
          if (original || (key==='strict') !== (criterion.value==='strict')) pictures.delete(key);
        }
        status.textContent=original ? 'Unfiltered matrices. Increase the slider to isolate lines.' :
          totals.join(' and ')+' pass at '+share.value+'%. '+(groups.length ?
          'Passing lines are fitted against all '+format(n)+' fields on the other axis.' : 'No lines meet this setting.');
        limit=10;
        rankings();
        schedule();
      }

      for (const control of [share, direction, criterion, rankBy]) control.addEventListener('input', update);
      panel.querySelector('[data-reset]').addEventListener('click',()=>{
        share.value='0'; rankBy.value='breadth'; direction.value='rows'; criterion.value='win'; update();
      });
      more.addEventListener('click',()=>{limit+=10;rankings();});
      const widths=new WeakMap();
      const observer=new ResizeObserver(entries=>{
        let changed=false;
        for (const {target,contentRect} of entries) {
          if (widths.get(target)!==contentRect.width) changed=true;
          widths.set(target,contentRect.width);
        }
        if (changed) schedule();
      });
      for (const f of figures) observer.observe(f);
      Promise.all([statistics,readJSON(root+view+'/strength-counts.json')]).then(([data,counts])=>{
        if (counts.index_sha256!==indexHash || data.index_sha256!==indexHash || counts.bins_per_rho!==steps) throw Error('Strength counts mismatch');
        distributions=counts;
        stats=data[view];
        for (const axis of ['rows','columns']) {
          if (stats[axis].length!==n || counts.win[axis].length!==n || counts.strict[axis].length!==n) throw Error('Missing axis');
        }
        panel.disabled=false; update();
      }).catch(()=>{status.textContent='Line counts unavailable. Reload to retry.';});
      dialog.querySelector('.detail-tools input').addEventListener('change',()=>{ if (detailMetric) schedule(); });
      const detailSurface=dialog.querySelector('.plot-preview');
      controllers.set(section, {
        open(metric) {
          detailMetric=metric;
          dialog.querySelector('.detail-pane').before(panel);
          observer.observe(detailSurface.parentElement); schedule();
        },
        close() {
          detailMetric=null; observer.unobserve(detailSurface.parentElement); revision++;
          resetSurface(detailSurface);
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
