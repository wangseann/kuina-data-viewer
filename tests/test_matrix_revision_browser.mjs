// Run against a local or published site with a dedicated headless Chrome on port 48384.
// node tests/test_matrix_revision_browser.mjs http://127.0.0.1:8768/
import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";
const base = process.argv[2] || "http://127.0.0.1:8768/";
const [target] = await (await fetch("http://127.0.0.1:48384/json/list")).json();
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((r) => ws.addEventListener("open", r, { once: true }));
let serial = 0;
const pending = new Map();
ws.onmessage = (e) => {
  const m = JSON.parse(e.data);
  if (pending.has(m.id)) {
    pending.get(m.id)(m);
    pending.delete(m.id);
  }
};
async function send(method, params = {}) {
  const id = ++serial;
  const promise = new Promise((r) => pending.set(id, r));
  ws.send(JSON.stringify({ id, method, params }));
  const r = await promise;
  if (r.error) throw Error(JSON.stringify(r.error));
  return r.result;
}
async function evaluate(expression) {
  const r = await send("Runtime.evaluate", {
    expression,
    returnByValue: true,
    awaitPromise: true,
  });
  if (r.exceptionDetails) throw Error(JSON.stringify(r.exceptionDetails));
  return r.result.value;
}
async function until(expression) {
  for (let i = 0; i < 120; i++) {
    if (await evaluate(expression)) return;
    await new Promise((r) => setTimeout(r, 250));
  }
  throw Error("Timeout " + expression);
}
await send("Page.enable");
await send("Network.enable");
await send("Network.setCacheDisabled", { cacheDisabled: true });
for (const path of [
  "matrices.html",
  "sentiment-bin-1-20261201-attempt01.html",
]) {
  await send("Page.navigate", { url: base + path });
  await until(
    "document.querySelector('#matrix-help')?.textContent.includes('unavailable') || document.querySelectorAll('.revision-frame').length===4",
  );
  let state = await evaluate(
    "({help:document.querySelector('#matrix-help').textContent,frames:document.querySelectorAll('.revision-frame').length,redOnly:document.body.textContent.includes('red only'),examples:document.querySelectorAll('.examples').length})",
  );
  assert.equal(state.redOnly, false);
  assert.equal(state.examples, 0);
  console.log(path, state);
  assert.equal(state.frames, 4, "Verified revised plots must load");
  assert.equal(await evaluate("document.querySelectorAll('figure').length"), 8);
  const accounts = path === "matrices.html" ? 0 : 7;
  assert.equal(
    await evaluate("document.querySelectorAll('figure .account-row').length"),
    accounts ? 8 : 0,
  );
  if (accounts)
    assert.ok(
      await evaluate(
        "[...document.querySelectorAll('figure')].every(f=>new Set([...f.querySelectorAll('.account-row [data-handle]')].map(s=>s.dataset.handle)).size===7)",
      ),
    );
  await evaluate(
    "document.querySelector('#changes-pearson .plot-preview').click()",
  );
  await until(
    "document.querySelector('dialog[open] .plot-preview img')?.complete",
  );
  assert.equal(
    await evaluate(
      "document.querySelectorAll('dialog .account-row [data-handle]').length",
    ),
    accounts,
  );
  const before = await evaluate(
    "document.querySelector('dialog .plot-preview').getBoundingClientRect().width",
  );
  await evaluate(
    "document.querySelector('dialog .detail-tools input').checked=true;document.querySelector('dialog .detail-tools input').dispatchEvent(new Event('change'))",
  );
  assert.ok(
    (await evaluate(
      "document.querySelector('dialog .plot-preview').getBoundingClientRect().width",
    )) > before,
  );
  await evaluate("document.querySelector('dialog button').click()");
  for (const width of [1280, 390]) {
    await send("Emulation.setDeviceMetricsOverride", {
      width,
      height: 850,
      mobile: false,
      deviceScaleFactor: 1,
    });
    assert.ok(
      await evaluate("document.documentElement.scrollWidth<=innerWidth"),
    );
    await evaluate(
      "new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))",
    );
    await evaluate(
      "document.querySelector('#changes-rho-filter').scrollIntoView()",
    );
    const screenshot = await send("Page.captureScreenshot", { format: "png" });
    await writeFile(
      `/tmp/kuina-revision-${path}-${width}.png`,
      Buffer.from(screenshot.data, "base64"),
    );
  }
  assert.equal(
    await evaluate("document.querySelector('#changes [name=order]').value"),
    "hierarchical",
  );
  await evaluate(
    "document.querySelector('#changes [name=order]').value='sector';document.querySelector('#changes [name=order]').dispatchEvent(new Event('change'))",
  );
  await until(
    "document.querySelector('#changes .figure-link[href*=\"/sector/\"]')!==null",
  );
  await evaluate(
    "document.querySelector('#changes [name=order]').value='hierarchical';document.querySelector('#changes [name=order]').dispatchEvent(new Event('change'))",
  );
  await until(
    "document.querySelector('#changes .revision-dendrogram img')?.complete && !document.querySelector('#changes fieldset').disabled",
  );
  assert.ok(
    await evaluate(
      "document.querySelector('#changes .figure-link[href*=hierarchical]')!==null",
    ),
  );
  await evaluate(
    "document.querySelector('#changes [name=mask]').value='fields';document.querySelector('#changes [name=mask]').dispatchEvent(new Event('change'))",
  );
  await until(
    "document.querySelector('#changes .figure-link[href*=hierarchical][href*=\"/fields/\"]')!==null",
  );
  await evaluate(
    "document.querySelector('#changes-difference .figure-link').click()",
  );
  await until("document.querySelector('dialog[open] .revision-frame')!==null");
  assert.ok(
    await evaluate(
      "document.querySelector('dialog fieldset [name=order]')!==null",
    ),
  );
  assert.equal(
    await evaluate(
      "new Set([...document.querySelectorAll('dialog .account-row [data-handle]')].map(s=>s.dataset.handle)).size",
    ),
    accounts,
  );
  await evaluate(
    "(async()=>{const frame=document.querySelector('dialog .revision-frame');frame.focus();await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));frame.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}));})()",
  );
  assert.ok(
    await evaluate(
      "!document.querySelector('#matrix-series-tip').hidden && document.querySelector('#matrix-series-tip').textContent.includes('Row')",
    ),
  );
  const expectedFirst = await evaluate(
    "(async()=>{const url=document.querySelector('dialog .png-link').href.replace('/fields/signed.png','/series-index.json');return (await (await fetch(url)).json())[0][0];})()",
  );
  assert.ok(
    await evaluate("document.querySelector('#matrix-series-tip').textContent"),
    "Tooltip must have text",
  );
  assert.ok(
    (
      await evaluate("document.querySelector('#matrix-series-tip').textContent")
    ).includes("[" + expectedFirst + "]"),
    "Hover follows actual profile index",
  );
  await evaluate(
    "document.querySelector('dialog [name=share]').value='1';document.querySelector('dialog [name=share]').dispatchEvent(new Event('input'))",
  );
  await until(
    "document.querySelector('dialog .line-status').textContent.includes('pass')",
  );
  await evaluate(
    "document.querySelector('dialog [name=criterion]').value='strict';document.querySelector('dialog [name=criterion]').dispatchEvent(new Event('input'))",
  );
  await until(
    "document.querySelector('dialog .detail-pane').dataset.rule==='strict'",
  );
  assert.ok(
    await evaluate(
      "document.querySelector('dialog .revision-frame')!==null || document.querySelector('dialog .detail-pane').textContent.includes('No matching lines')",
    ),
  );
  assert.ok(
    await evaluate(
      "[...document.querySelectorAll('canvas')].every(c=>c.width*c.height<=8000000)",
    ),
  );
  await evaluate("document.querySelector('dialog [data-reset]').click()");
  await until("!document.querySelector('dialog fieldset').disabled");
  assert.deepEqual(
    await evaluate(
      "['order','mask','share','criterion'].map(n=>document.querySelector('dialog [name='+n+']').value)",
    ),
    ["hierarchical", "between", "0", "win"],
  );
  await evaluate("document.querySelector('dialog button').click()");
  await until(
    "document.querySelector('#changes fieldset')!==null && !document.querySelector('dialog').open",
  );
  for (const view of ["changes", "levels"])
    for (const order of ["sector", "hierarchical"])
      for (const mask of ["between", "fields"]) {
        await evaluate(
          `{const section=document.querySelector('#${view}');section.querySelector('[name=order]').value='${order}';section.querySelector('[name=mask]').value='${mask}';section.querySelector('[name=order]').dispatchEvent(new Event('change'));}`,
        );
        await until(
          `{const plot=document.querySelector('#${view}-difference .revision-plots');plot.dataset.order==='${order}' && plot.dataset.mask==='${mask}' && plot.querySelector('.revision-frame')!==null;}`,
        );
        const expected = await evaluate(
          `(async()=>{const url=document.querySelector('#${view}-difference .figure-link').href.replace('/${mask}/signed.png','/series-index.json');return (await (await fetch(url)).json())[0][0];})()`,
        );
        await evaluate(
          `{const frame=document.querySelector('#${view}-difference .revision-frame');frame.focus();frame.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}));}`,
        );
        assert.ok(
          (
            await evaluate(
              "document.querySelector('#matrix-series-tip').textContent",
            )
          ).includes("[" + expected + "]"),
          `${path} ${view} ${order} ${mask}: exact hover mapping`,
        );
        assert.equal(
          await evaluate(
            `new Set([...document.querySelectorAll('#${view}-difference .account-row [data-handle]')].map(s=>s.dataset.handle)).size`,
          ),
          accounts,
        );
      }
  console.log("interaction checks passed", path);
}
ws.close();
