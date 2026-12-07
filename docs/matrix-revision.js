/* Public rendered products and aggregate axis statistics only. No numeric matrices. */
(() => {
  const bandColors = {
    commodities: "#1f77b4",
    crypto: "#ff7f0e",
    derivatives: "#2ca02c",
    weather: "#ab88d0",
    tweets: "#9555b2",
    "basic materials": "#856344",
    "consumer discretionary": "#c34e83",
    "consumer staples": "#386641",
    energy: "#ee801d",
    finance: "#3558a3",
    "health care": "#16a89d",
    industrials: "#8056a5",
    miscellaneous: "#67737c",
    "real estate": "#c1a348",
    technology: "#0786bf",
    telecommunications: "#ab4338",
    utilities: "#758f33",
    "funds & etps": "#42434d",
  };
  const accountColors = [
    "#0072b2",
    "#e69f00",
    "#009e73",
    "#cc79a7",
    "#7844a3",
    "#56b4e9",
    "#d55e00",
    "#6b7420",
    "#315585",
    "#b25274",
    "#2f827e",
    "#836347",
  ];
  const read = async (url) => {
    const r = await fetch(url);
    if (!r.ok) throw Error("Public product unavailable: " + url);
    return r.json();
  };
  const element = (tag, className, text) => {
    const el = document.createElement(tag);
    if (className) el.className = className;
    if (text) el.textContent = text;
    return el;
  };
  const format = (n) => n.toLocaleString("en-US");
  const cache = new Map();
  function cached(url) {
    if (!cache.has(url)) cache.set(url, read(url));
    return cache.get(url);
  }

  async function start() {
    const main = document.querySelector("main");
    const root = main.dataset.revisionRoot + "/";
    const [manifest, originalNames, instruments] = await Promise.all([
      read(root + "manifest.json"),
      read(
        main.dataset.matrixIndex || "assets/matrix-sector-index-20261130.json",
      ),
      read(
        main.dataset.instrumentNames ||
          "assets/matrix-instrument-names-20261130.json",
      ),
    ]);
    if (
      manifest.schema !== "matrix-revision-v1" ||
      manifest.n !== originalNames.length
    )
      throw Error("Revision does not match this frozen cohort");
    const fieldNames = await read(root + "field-names.json");
    const sectorMeta = manifest.views.returns_changes.orders.sector;
    const sectorRows = await read(
      root + sectorMeta.path + "/series-index.json",
    );
    const feedCandidates = new Map();
    for (const row of sectorRows) {
      const key = JSON.stringify(row.slice(0, 3));
      if (!feedCandidates.has(key)) feedCandidates.set(key, new Set());
      feedCandidates.get(key).add(row[3]);
    }
    // Older three-column indices can only inherit unambiguous feed labels.
    const feeds = new Map(
      [...feedCandidates]
        .filter(([, values]) => values.size === 1)
        .map(([key, values]) => [key, [...values][0]]),
    );
    const fundKey = document.querySelector("#matrix-fund-exposures");
    if (fundKey && window.KuinaMarkets)
      for (const fund of KuinaMarkets.fundRows(originalNames)) {
        const li = element("li");
        const name = element(fund.reference ? "a" : "strong", "", fund.symbol);
        if (fund.reference) name.href = fund.reference;
        li.append(name, " · " + fund.kind + " · " + fund.exposure);
        fundKey.append(li);
      }
    const handles = [
      ...new Set(
        originalNames
          .filter((r) => r[2].split(" · ")[0] === "tweets")
          .map((r) => r[0]),
      ),
    ];
    const palette = new Map(
      handles.map((h, i) => [
        h,
        accountColors[i] ||
          `hsl(${(i * 137.508) % 360} 61% ${i % 2 ? 40 : 54}%)`,
      ]),
    );
    const dialog = document.querySelector("#matrix-detail");
    const pane = dialog.querySelector(".detail-pane");
    const enlarge = dialog.querySelector("input");
    const tip = element("div", "series-tooltip");
    tip.hidden = true;
    tip.id = "matrix-series-tip";
    tip.setAttribute("role", "status");
    document.body.append(tip);
    let detailState = null,
      detailFigure = null;
    const states = [];
    function restorePanel() {
      if (detailState) detailState.home.append(detailState.panel);
    }
    function clear() {
      tip.hidden = true;
      document.querySelectorAll(".revision-cursor").forEach((e) => e.remove());
    }
    function label(row, index, axis) {
      const [name, field, category] = row;
      const feed = row[3] || feeds.get(JSON.stringify(row.slice(0, 3)));
      const description = category.startsWith("tweets")
        ? "Tweet account " + name
        : window.KuinaMarkets?.detail(category.split(" · ")[0], name) ||
          category;
      return (
        axis +
        " " +
        format(index + 1) +
        " · " +
        (instruments[name] || name) +
        " [" +
        name +
        "] · " +
        (fieldNames[field] || field.replaceAll("_", " ")) +
        "\n" +
        description +
        (feed ? "\nFeed: " + feed : "")
      );
    }
    function hover(frame, names, rows, cols, legacy = false) {
      const image = frame.querySelector("canvas, img");
      let cell = { row: 0, col: 0 };
      function show(x, y) {
        clear();
        const rect = image.getBoundingClientRect();
        const left = rect.left + (legacy ? (rect.width * 115.92) / 828 : 0);
        const top = rect.top + (legacy ? (rect.height * 101.81034) / 756 : 0);
        const width = rect.width * (legacy ? 469.21932 / 828 : 1);
        const height = rect.height * (legacy ? 469.21932 / 756 : 1);
        const insideX = x >= left && x < left + width;
        const insideY = y >= top && y < top + height;
        if (
          !(insideX && insideY) &&
          !(insideY && x >= left - 24 && x < left) &&
          !(insideX && y >= top - 24 && y < top) &&
          !(insideX && y >= top + height && y < top + height + 16)
        )
          return;
        cell = {
          row: insideY ? Math.floor(((y - top) * rows.length) / height) : null,
          col: insideX ? Math.floor(((x - left) * cols.length) / width) : null,
        };
        const host = frame.closest("dialog") || document.body;
        host.append(tip);
        const labels = [];
        if (cell.row !== null)
          labels.push(label(names[rows[cell.row]], rows[cell.row], "Row"));
        if (cell.col !== null)
          labels.push(label(names[cols[cell.col]], cols[cell.col], "Column"));
        tip.textContent = labels.join("\n");
        tip.hidden = false;
        const box = tip.getBoundingClientRect();
        tip.style.left =
          Math.max(5, Math.min(x + 14, innerWidth - box.width - 5)) + "px";
        tip.style.top =
          Math.max(5, Math.min(y + 16, innerHeight - box.height - 5)) + "px";
        frame.setAttribute("aria-describedby", tip.id);
        for (const [axis, pos] of [
          ["row", (cell.row + 0.5) / rows.length],
          ["col", (cell.col + 0.5) / cols.length],
        ]) {
          if (cell[axis] === null) continue;
          const line = element("span", "revision-cursor cursor-" + axis);
          if (axis === "row") {
            line.style.top = top - rect.top + pos * height + "px";
            line.style.left = left - rect.left + "px";
            line.style.width = width + "px";
          } else {
            line.style.left = left - rect.left + pos * width + "px";
            line.style.top = top - rect.top + "px";
            line.style.height = height + "px";
          }
          frame.append(line);
        }
      }
      frame.tabIndex = 0;
      frame.setAttribute("role", "group");
      frame.setAttribute(
        "aria-label",
        (image.alt || "Matrix") +
          ". Row reconstructs column. Use arrow keys to inspect series.",
      );
      frame.addEventListener("pointermove", (e) => {
        if (e.pointerType !== "touch") show(e.clientX, e.clientY);
      });
      frame.addEventListener("click", (e) => show(e.clientX, e.clientY));
      frame.addEventListener("pointerleave", clear);
      frame.addEventListener("blur", clear);
      frame.addEventListener("keydown", (e) => {
        const directions = {
          ArrowUp: ["row", -1],
          ArrowDown: ["row", 1],
          ArrowLeft: ["col", -1],
          ArrowRight: ["col", 1],
        };
        if (e.key === "Escape") {
          clear();
          return;
        }
        if (!directions[e.key] && e.key !== "Enter") return;
        e.preventDefault();
        const direction = directions[e.key];
        if (direction) {
          const [axis, step] = direction;
          cell[axis] = Math.max(
            0,
            Math.min(
              (axis === "row" ? rows : cols).length - 1,
              cell[axis] + step,
            ),
          );
        }
        const rect = image.getBoundingClientRect();
        show(
          rect.left +
            rect.width *
              ((legacy ? 115.92 / 828 : 0) +
                ((cell.col + 0.5) / cols.length) *
                  (legacy ? 469.21932 / 828 : 1)),
          rect.top +
            rect.height *
              ((legacy ? 101.81034 / 756 : 0) +
                ((cell.row + 0.5) / rows.length) *
                  (legacy ? 469.21932 / 756 : 1)),
        );
      });
    }
    function strip(axis, names, indices, accounts = false) {
      const bar = element(
        "span",
        accounts
          ? "tweet-account-strip account-" + axis
          : "compact-strip strip-" + axis,
      );
      bar.setAttribute("aria-hidden", "true");
      const values = indices.map((i) =>
        accounts
          ? names[i][2].startsWith("tweets")
            ? names[i][0]
            : ""
          : names[i][2].split(" · ").pop().toLowerCase(),
      );
      for (let first = 0; first < values.length; ) {
        let end = first + 1;
        while (end < values.length && values[end] === values[first]) end++;
        const swatch = element("span");
        swatch.style.flexGrow = end - first;
        swatch.style.backgroundColor = accounts
          ? palette.get(values[first]) || "transparent"
          : bandColors[values[first]] || "#808080";
        if (accounts && values[first]) swatch.dataset.handle = values[first];
        bar.append(swatch);
        first = end;
      }
      return bar;
    }
    async function image(url) {
      const img = new Image();
      img.src = url;
      await img.decode();
      if (img.naturalWidth !== manifest.n || img.naturalHeight !== manifest.n)
        throw Error("Rendered dimension mismatch");
      return img;
    }
    function createFrame(
      img,
      names,
      rows,
      cols,
      large,
      availableWidth,
      description,
    ) {
      const frame = element("span", "compact-frame revision-frame");
      const side = large
        ? manifest.n
        : Math.min(
            1000,
            Math.max(1, availableWidth - (handles.length ? 32 : 20)),
          );
      const width = Math.min(
        side,
        cols.length * 18,
        side * Math.sqrt(cols.length / manifest.n),
      );
      const height = Math.min(
        side,
        rows.length * 18,
        side * Math.sqrt(rows.length / manifest.n),
      );
      let picture;
      if (rows.length === manifest.n && cols.length === manifest.n) {
        // Full matrices use the source PNG directly, avoiding a second n² pixel allocation.
        picture = img.cloneNode();
        picture.alt =
          "Rendered matrix. Row reconstructs column; use the parent frame's arrow keys for series labels.";
      } else {
        picture = element("canvas");
        const ratio = window.devicePixelRatio || 1;
        let pixelsWide = Math.max(1, Math.min(4096, Math.ceil(width * ratio)));
        let pixelsHigh = Math.max(1, Math.min(4096, Math.ceil(height * ratio)));
        const shrink = Math.min(
          1,
          Math.sqrt(8000000 / (pixelsWide * pixelsHigh)),
        );
        picture.width = Math.max(1, Math.floor(pixelsWide * shrink));
        picture.height = Math.max(1, Math.floor(pixelsHigh * shrink));
        const ctx = picture.getContext("2d");
        ctx.imageSmoothingEnabled = false;
        const scaleX = picture.width / cols.length,
          scaleY = picture.height / rows.length;
        function runs(indices) {
          const out = [];
          indices.forEach((value, index) => {
            const last = out.at(-1);
            if (last && last.source + last.length === value) last.length++;
            else out.push({ source: value, target: index, length: 1 });
          });
          return out;
        }
        // Source indices remain exact for hover even when the preview pixels are sampled.
        for (const row of runs(rows))
          for (const col of runs(cols))
            ctx.drawImage(
              img,
              col.source,
              row.source,
              col.length,
              row.length,
              col.target * scaleX,
              row.target * scaleY,
              col.length * scaleX,
              row.length * scaleY,
            );
      }
      picture.style.width = width + "px";
      picture.style.height = height + "px";
      frame.append(
        picture,
        strip("row", names, rows),
        strip("col", names, cols),
      );
      if (handles.length)
        frame.append(
          strip("row", names, rows, true),
          strip("col", names, cols, true),
        );
      hover(frame, names, rows, cols);
      frame.setAttribute(
        "aria-label",
        description +
          ". " +
          format(rows.length) +
          " rows by " +
          format(cols.length) +
          " columns. Row reconstructs column. Use arrow keys to inspect series.",
      );
      return frame;
    }
    const all = Array.from({ length: manifest.n }, (_, i) => i);
    function legacyAccountStrips(frame) {
      if (!handles.length) return;
      const x = (value) => (100 * value) / 828 + "%";
      const y = (value) => (100 * value) / 756 + "%";
      const row = strip("row", originalNames, all, true);
      const col = strip("col", originalNames, all, true);
      Object.assign(row.style, {
        left: x(115.92 - 469.21932 * 0.033),
        top: y(101.81034),
        width: x(469.21932 * 0.013),
        height: y(469.21932),
      });
      Object.assign(col.style, {
        left: x(115.92),
        top: y(101.81034 - 469.21932 * 0.033),
        width: x(469.21932),
        height: y(469.21932 * 0.013),
      });
      frame.append(row, col);
    }
    if (handles.length) {
      const key = element("aside", "sector-panel tweet-account-key");
      key.append(
        element("h2", "", "Tweet account colors"),
        element(
          "p",
          "",
          "Purple marks tweet series. Outer strips identify accounts; colors stay fixed when order changes.",
        ),
      );
      const list = element("ul", "sector-key");
      for (const [handle, color] of palette) {
        const li = element("li");
        const swatch = element("i");
        swatch.style.backgroundColor = color;
        li.append(swatch, handle);
        list.append(li);
      }
      key.append(list);
      document.querySelector("#stock-sectors").before(key);
    }
    function currentBase(state) {
      return (
        root + (state.meta.path || state.view + "/" + state.order.value) + "/"
      );
    }
    function recordsFor(state, axis) {
      const rule = state.stats.rules[state.criterion.value];
      return rule[axis][0].map((values) =>
        Object.fromEntries(
          state.stats.fields.map((key, i) => [key, values[i]]),
        ),
      );
    }
    function selected(state, axis) {
      return recordsFor(state, axis)
        .map((r, index) => ({ ...r, index }))
        .filter(
          (r) =>
            r.count > 0 &&
            100 * r.count >= Number(state.share.value) * r.eligible,
        )
        .sort(
          (a, b) =>
            (state.rank.value === "median" &&
              b.median_positive_delta - a.median_positive_delta) ||
            b.count / a.eligible - a.count / b.eligible ||
            a.index - b.index,
        );
    }
    async function render(state) {
      const version = ++state.revision;
      const active =
        Number(state.share.value) > 0 || state.criterion.value === "strict";
      const rows = selected(state, "rows"),
        cols = selected(state, "columns");
      const groups = active
        ? state.direction.value === "rows"
          ? [["row", rows]]
          : state.direction.value === "columns"
            ? [["col", cols]]
            : [
                ["row", rows],
                ["col", cols],
              ]
        : [["all", []]];
      state.status.textContent = active
        ? format(rows.length) +
          " rows and " +
          format(cols.length) +
          " columns pass. Missing comparisons earn no matches."
        : "Unfiltered signed differences include negative values.";
      state.panel.querySelector("[data-share]").textContent =
        state.share.value + "%";
      const lists = state.panel.querySelector(".line-lists");
      lists.replaceChildren();
      for (const [axis, records] of [
        ["Rows", rows],
        ["Columns", cols],
      ]) {
        const block = element("div");
        block.append(
          element(
            "strong",
            "",
            axis + " · " + format(records.length) + " matches",
          ),
        );
        const list = element("ol");
        for (const r of records.slice(0, state.limit)) {
          const li = element(
            "li",
            "",
            (instruments[state.names[r.index][0]] || state.names[r.index][0]) +
              " · " +
              (fieldNames[state.names[r.index][1]] || state.names[r.index][1]),
          );
          li.append(
            element(
              "small",
              "",
              "#" +
                format(r.index + 1) +
                " · " +
                ((100 * r.count) / r.eligible).toFixed(2) +
                "% (" +
                format(r.count) +
                " of " +
                format(r.eligible) +
                ") · median positive Δ " +
                Number(r.median_positive_delta).toFixed(4),
            ),
          );
          list.append(li);
        }
        block.append(list);
        lists.append(block);
      }
      state.panel.querySelector("[data-more]").hidden = ![rows, cols].some(
        (r) => r.length > state.limit,
      );
      const targets = state.figures.map((f) => [
        f,
        f.querySelector(".revision-plots"),
      ]);
      if (detailState === state) targets.push([detailFigure, pane]);
      try {
        for (const [figure, target] of targets) {
          const metric = figure.dataset.revisionMetric;
          const url =
            currentBase(state) +
            state.mask.value +
            "/" +
            (metric === "signed" && state.criterion.value === "strict"
              ? "strict"
              : metric) +
            ".png";
          const img = await image(url);
          if (version !== state.revision) return;
          target.replaceChildren();
          const filtered = metric === "signed" ? groups : [["all", []]];
          for (const [axis, records] of filtered) {
            const indices = records.map((r) => r.index).sort((a, b) => a - b);
            if (axis !== "all" && !indices.length) {
              target.append(
                element("p", "", "No matching lines at this threshold."),
              );
              continue;
            }
            const rs = axis === "row" ? indices : all,
              cs = axis === "col" ? indices : all;
            target.append(
              element(
                "strong",
                "revision-dimensions",
                format(rs.length) + " rows × " + format(cs.length) + " columns",
              ),
              createFrame(
                img,
                state.names,
                rs,
                cs,
                target === pane && enlarge.checked,
                target.clientWidth,
                figure.querySelector("h3").textContent +
                  " · " +
                  figure.closest("section").querySelector("h2").textContent +
                  " · " +
                  state.order.selectedOptions[0].textContent +
                  " · " +
                  state.mask.selectedOptions[0].textContent,
              ),
            );
          }
          if (target === pane && state.order.value === "hierarchical")
            target.append(state.dendrogram.cloneNode(true));
          Object.assign(target.dataset, {
            order: state.order.value,
            mask: state.mask.value,
            rule: state.criterion.value,
            metric,
            filtered: String(active && metric === "signed"),
          });
          if (target !== pane) figure.querySelector(".figure-link").href = url;
          else dialog.querySelector(".png-link").href = url;
        }
      } catch (error) {
        if (version === state.revision) {
          state.status.textContent =
            "Rendered products could not load. Reload to retry.";
          for (const [, target] of targets)
            target.replaceChildren(
              element("p", "", "Verified rendered matrix unavailable."),
            );
        }
        console.error(error);
      }
    }
    async function loadOrder(state) {
      const version = ++state.loadRevision;
      state.revision++;
      state.panel.disabled = true;
      for (const figure of state.figures)
        figure
          .querySelector(".revision-plots")
          .replaceChildren(element("p", "", "Loading verified order…"));
      if (detailState === state)
        pane.replaceChildren(element("p", "", "Loading verified order…"));
      state.status.textContent = "Loading verified order…";
      const orders =
        manifest.views[state.view].orders || manifest.views[state.view];
      state.meta = orders[state.order.value];
      if (typeof state.meta === "string") state.meta = { path: state.meta };
      const base = currentBase(state);
      try {
        const [names, stats] = await Promise.all([
          cached(base + "series-index.json"),
          cached(base + state.mask.value + "/stats.json"),
        ]);
        if (version !== state.loadRevision) return;
        if (names.length !== manifest.n) throw Error("Order length mismatch");
        state.names = names;
        state.stats = stats;
        state.panel.disabled = false;
        state.dendrogram.replaceChildren();
        if (state.order.value === "hierarchical") {
          const hierarchy = await cached(base + "hierarchy.json");
          if (version !== state.loadRevision) return;
          const img = element("img");
          img.src = base + "dendrogram.svg";
          img.alt =
            "Dendrogram of similar outgoing cross-map profiles across other series; unsupported fields are appended in gray.";
          state.dendrogram.append(
            img,
            element(
              "p",
              "",
              "Clustering groups similar outgoing cross-map patterns using " +
                hierarchy.method +
                " linkage and distance 1 − profile Pearson correlation over at least " +
                hierarchy.minimum_shared_targets +
                " shared finite other targets. " +
                format(hierarchy.imputed_active_pairs) +
                " unsupported profile pairs use maximum distance 2. " +
                format(hierarchy.isolated_public_ordinals.length) +
                " unsupported fields remain appended in gray. This dendrogram shows the full order even when a filter displays only selected lines. The displayed scores remain directional.",
            ),
          );
        }
        render(state);
      } catch (error) {
        if (version !== state.loadRevision) return;
        state.panel.disabled = true;
        state.status.textContent =
          "Order metadata unavailable. Reload to retry.";
        for (const figure of state.figures)
          figure
            .querySelector(".revision-plots")
            .replaceChildren(element("p", "", "Verified order unavailable."));
        if (detailState === state)
          pane.replaceChildren(element("p", "", "Verified order unavailable."));
        console.error(error);
      }
    }
    for (const panel of document.querySelectorAll("fieldset[data-line-view]")) {
      const section = panel.closest("section");
      const control = (name) => panel.querySelector('[name="' + name + '"]');
      const state = {
        panel,
        home: panel.parentElement,
        view: panel.dataset.lineView,
        order: control("order"),
        mask: control("mask"),
        share: control("share"),
        criterion: control("criterion"),
        direction: control("direction"),
        rank: control("rank"),
        status: panel.querySelector(".line-status"),
        figures: [...section.querySelectorAll("[data-revision-metric]")],
        dendrogram: section.querySelector(".revision-dendrogram"),
        revision: 0,
        loadRevision: 0,
        limit: 10,
      };
      states.push(state);
      state.order.addEventListener("change", () => {
        clear();
        loadOrder(state);
      });
      state.mask.addEventListener("change", () => {
        clear();
        loadOrder(state);
      });
      for (const c of [
        state.share,
        state.criterion,
        state.direction,
        state.rank,
      ])
        c.addEventListener("input", () => {
          state.limit = 10;
          clear();
          render(state);
        });
      panel.querySelector("[data-more]").addEventListener("click", () => {
        state.limit += 10;
        render(state);
      });
      panel.querySelector("[data-reset]").addEventListener("click", () => {
        state.share.value = "0";
        state.order.value = "hierarchical";
        state.mask.value = "between";
        state.criterion.value = "win";
        state.direction.value = "rows";
        state.rank.value = "breadth";
        loadOrder(state);
      });
      for (const figure of state.figures) {
        function openRevision(e) {
          if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
          e.preventDefault();
          restorePanel();
          detailState = state;
          detailFigure = figure;
          pane.before(state.panel);
          dialog.querySelector("h2").textContent =
            figure.querySelector("h3").textContent +
            " · " +
            section.querySelector("h2").textContent;
          enlarge.checked = false;
          dialog.showModal();
          render(state);
        }
        figure
          .querySelector(".figure-link")
          .addEventListener("click", openRevision);
        figure
          .querySelector(".revision-plots")
          .addEventListener("click", openRevision);
      }
      loadOrder(state);
    }
    for (const figure of document.querySelectorAll(
      "figure:not([data-revision-metric])",
    )) {
      const preview = figure.querySelector(".plot-preview");
      if (!preview) continue;
      hover(preview, originalNames, all, all, true);
      legacyAccountStrips(preview);
      preview.addEventListener("click", () =>
        figure.querySelector(".figure-link").click(),
      );
      for (const link of figure.querySelectorAll("a[href]"))
        link.addEventListener("click", (e) => {
          if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
          e.preventDefault();
          restorePanel();
          detailState = null;
          detailFigure = null;
          const frame = element("span", "plot-preview");
          const img = element("img");
          img.src = link.href;
          img.alt = figure.querySelector("h3").textContent;
          frame.append(img);
          legacyAccountStrips(frame);
          pane.replaceChildren(frame);
          hover(frame, originalNames, all, all, true);
          dialog.querySelector("h2").textContent =
            img.alt + " · saved sector order";
          dialog.querySelector(".png-link").href = link.href;
          enlarge.checked = false;
          dialog.showModal();
        });
    }
    dialog
      .querySelector("button")
      .addEventListener("click", () => dialog.close());
    dialog.addEventListener("close", () => {
      clear();
      const previous = detailState;
      if (previous) previous.revision++;
      restorePanel();
      detailState = null;
      detailFigure = null;
      pane.replaceChildren();
      if (previous && !previous.panel.disabled) render(previous);
    });
    enlarge.addEventListener("change", () => {
      clear();
      if (detailState) render(detailState);
    });
    window.addEventListener("scroll", clear, true);
    let resizeFrame;
    window.addEventListener("resize", () => {
      clear();
      cancelAnimationFrame(resizeFrame);
      resizeFrame = requestAnimationFrame(() => {
        for (const state of states)
          if (state.stats && !state.panel.disabled) render(state);
      });
    });
    document.querySelector("#matrix-help").textContent =
      "Hover or tap a cell for row and column labels. Tab to a matrix and use arrow keys. The row reconstructs the column. Order and mask controls apply to cross-map skill and rho difference; Pearson and CCM gain retain their saved sector order.";
  }
  start().catch((error) => {
    document.querySelector("#matrix-help").textContent =
      "Verified revised products are unavailable for this cohort. Reload to retry.";
    document.querySelectorAll(".revision-plots").forEach((p) => {
      p.textContent = "Verified revised matrix unavailable.";
    });
    console.error(error);
  });
})();
