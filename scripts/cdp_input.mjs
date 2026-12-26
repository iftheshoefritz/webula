// Sends touch and mouse input to the agent-browser page through raw CDP (#1035).
// Run it through `scripts/cdp_input.sh`, which finds the browser's DevTools URL.
//
//   bash scripts/cdp_input.sh tap <x> <y> | <selector>
//   bash scripts/cdp_input.sh double-tap <x> <y> | <selector>
//   bash scripts/cdp_input.sh pan <selector> <dx> <dy>
//   bash scripts/cdp_input.sh touch-drag <x> <y> <tx> <ty>
//   bash scripts/cdp_input.sh touch-drag <x> <y> [--via-eval '<js that returns "x y">'] --to-eval '<js that returns "x y">'
//   bash scripts/cdp_input.sh click <x> <y> | <selector> [--mod shift,ctrl,meta,alt]
//   bash scripts/cdp_input.sh double-click <x> <y> | <selector> [--mod shift,ctrl,meta,alt]
//   bash scripts/cdp_input.sh mouse-drag <x> <y> <tx> <ty> [--mod shift,ctrl,meta,alt]
//   bash scripts/cdp_input.sh mouse-drag <x> <y> [--via-eval '<js that returns "x y">'] --to-eval '<js that returns "x y">'
//   bash scripts/cdp_input.sh mouse-path <x> <y> <tx>,<ty>,<hold-ms> ... [--mod shift,ctrl,meta,alt] [--first <dx>,<dy>]
//   bash scripts/cdp_input.sh touch-path <x> <y> <tx>,<ty>,<hold-ms> ... [--first <dx>,<dy>]
//   bash scripts/cdp_input.sh offline-reload [<url>]
//
// A selector point is the centre of the first match that is on top there, so a selector that
// matches a covered copy and an uncovered one, such as a pile's top card while its search is open,
// hits the uncovered one (#1919).
//
// `offline-reload` (#1051) blocks the network with `Network.emulateNetworkConditions`, for the page
// and for every service worker, then reloads the page (or opens <url>) and prints what loaded:
// the URL, whether a service worker controls the page, the page's title, and the images that did
// not load. The network comes back when the run ends, because the emulation belongs to its session.
//
// `double-tap` and `double-click` (#1060) send two presses at one point on one connection, about
// `DOUBLE_GAP_MS` apart, inside the 250 ms `DOUBLE_TAP_MS` window of a mission card. Two runs of
// `tap` or `click` cannot: each run starts its own Node process, which takes longer than that.
//
// A `--to-eval` answer of "x y px py" (#1832) glides to <px> <py>, rests there, and jumps to <x> <y> for
// the release, so the pointer never rests on the target long enough to arm a hold.
//
// `--via-eval` (#1729) glides to the point its script returns after the first move, and only then
// reads `--to-eval`: a target that appears only once the pointer is somewhere, such as the Play
// target above the bottom row, exists by then.
//
// `mouse-path` and `touch-path` (#1044) press at <x> <y>, make the first small move, then glide to
// each waypoint in turn and rest there for its hold, and release at the last one. One run times
// the holds to the millisecond; a run of `agent-browser mouse move` and `wait` calls spends about
// 600 ms on each call, too long to rest on a card for less than `PLACE_ON_HOLD_MS`.
// `--first <dx>,<dy>` sets that first move (#1093). A drag out of a card list panel that scrolls
// needs a first move mostly sideways (`panelScrollSensor.ts`), and the default one is mostly up.
//
// agent-browser drives only a mouse, and `agent-browser keydown Shift` does not set
// `shiftKey` on the mouse events that follow. CDP does both:
//
// - `Input.dispatchMouseEvent` with `modifiers` (Alt=1, Ctrl=2, Meta=4, Shift=8) delivers pointer
//   and click events with the modifier flags set.
// - After `Emulation.setTouchEmulationEnabled`, `Input.dispatchTouchEvent` delivers pointer events
//   with `pointerType: "touch"`, and a tap ends in a `click`. A series of `touchMove`s over a
//   `touch-action: pan-y` element scrolls it, and the page sees `pointercancel`.
//   `Input.synthesizeScrollGesture` scrolls nothing in headless mode, so it is not used here.
//
// Emulation state belongs to the CDP session that set it, so each run enables touch emulation
// and sends all its events on one connection. Every call has a timeout: one run of `touchMove`s
// once hung with no reply.
//
// Each command prints what the page saw: the pointer events, their pointer type and modifier
// keys, and the element each one hit. `pan` prints the `scrollTop` and `scrollLeft` of the
// selector's element before and after.

const CALL_TIMEOUT_MS = 5000;
// `CDP_INPUT_STEP_PX` sets a longer step, so a drag moves faster, as `record_bot_attempt.mjs` does.
const STEP_PX = Number(process.env.CDP_INPUT_STEP_PX) || 8;
const STEP_WAIT_MS = 16;
// The pause between a mouse command's first move and its press. A press within a frame of the
// move hits a hover preview the previous call left open, and only closes it (#1256).
const HOVER_SETTLE_MS = 100;
// The first move of a drag. The `PointerSensor` in `page.tsx` needs 8 px before a drag starts,
// so a single large move does not start it (see the mid-drag section of docs/browser-checks.md).
const FIRST_MOVE = { dx: 4, dy: -8 };

// The rest on the park point of a drag before its jump to the target (#1832): long enough for the
// page to render the new drop target and clear the hold, well under `PLACE_ON_HOLD_MS`.
const PARK_MS = 150;

// The gap between the two presses of a double-tap or a double-click.
const DOUBLE_GAP_MS = 100;

const MODIFIERS = { alt: 1, ctrl: 2, meta: 4, shift: 8 };

function fail(message) {
  console.error(message);
  process.exit(1);
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function connect(url) {
  const ws = new WebSocket(url);
  await new Promise((resolve, reject) => {
    ws.addEventListener('open', resolve, { once: true });
    ws.addEventListener('error', () => reject(new Error(`could not connect to ${url}`)), { once: true });
  });
  let nextId = 1;
  const pending = new Map();
  ws.addEventListener('message', (event) => {
    const msg = JSON.parse(event.data);
    if (msg.id && pending.has(msg.id)) {
      const { resolve, reject } = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) reject(new Error(`${msg.error.message}`));
      else resolve(msg.result);
    }
  });
  const send = (method, params = {}, sessionId) => {
    const id = nextId++;
    ws.send(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) }));
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        pending.delete(id);
        reject(new Error(`${method} got no reply in ${CALL_TIMEOUT_MS} ms`));
      }, CALL_TIMEOUT_MS);
      pending.set(id, {
        resolve: (r) => (clearTimeout(timer), resolve(r)),
        reject: (e) => (clearTimeout(timer), reject(e)),
      });
    });
  };
  return { ws, send };
}

async function attachToPage(send) {
  const { targetInfos } = await send('Target.getTargets');
  const pages = targetInfos.filter((t) => t.type === 'page' && !t.url.startsWith('devtools://'));
  if (pages.length === 0) fail('no page is open in agent-browser. Open one with `npx agent-browser open <url>`.');
  const page = pages.find((t) => t.attached) || pages[0];
  const { sessionId } = await send('Target.attachToTarget', { targetId: page.targetId, flatten: true });
  return sessionId;
}

// The recorder lists the pointer events and clicks the page sees, in capture phase, so a
// handler that stops propagation does not hide one. Each entry names the element hit by its
// nearest data-testid, data-zone, data-card-id or aria-label.
const RECORDER = `(() => {
  const name = (t) => {
    for (let a = t; a && a.nodeType === 1; a = a.parentElement) {
      for (const k of ['data-testid', 'data-zone', 'data-card-id', 'aria-label']) {
        const v = a.getAttribute(k);
        if (v && v !== 'practice-game-layer') return k + '=' + v;
      }
    }
    return t && t.tagName ? t.tagName.toLowerCase() : '?';
  };
  const old = window.__cdpInput;
  if (old) old.stop();
  const seen = [];
  const types = ['pointerdown', 'pointerup', 'pointercancel', 'click'];
  const on = (e) => {
    const mods = ['shift', 'ctrl', 'meta', 'alt'].filter((m) => e[m + 'Key']);
    seen.push([e.type, e.pointerType || '', ...mods, 'on ' + name(e.target)].filter(Boolean).join(' '));
  };
  types.forEach((t) => document.addEventListener(t, on, true));
  window.__cdpInput = { seen, stop: () => types.forEach((t) => document.removeEventListener(t, on, true)) };
  return 'ok';
})()`;

const OFFLINE = { offline: true, latency: 0, downloadThroughput: -1, uploadThroughput: -1 };
const OFFLINE_LOAD_WAIT_MS = 4000;

async function offlineReload(send, page, evaluate, url) {
  // A service worker fetches on its own target, so it goes offline too, as with the DevTools box.
  const { targetInfos } = await send('Target.getTargets');
  const workers = targetInfos.filter((t) => t.type === 'service_worker');
  for (const worker of workers) {
    const { sessionId } = await send('Target.attachToTarget', { targetId: worker.targetId, flatten: true });
    await send('Network.enable', {}, sessionId);
    await send('Network.emulateNetworkConditions', OFFLINE, sessionId);
  }
  await page('Network.enable');
  await page('Network.emulateNetworkConditions', OFFLINE);
  await page('Page.enable');
  if (url) await page('Page.navigate', { url });
  else await page('Page.reload', {});
  await sleep(OFFLINE_LOAD_WAIT_MS);
  const report = await evaluate(`(() => ({
    url: location.href,
    controlled: !!(navigator.serviceWorker && navigator.serviceWorker.controller),
    title: document.title,
    images: document.images.length,
    broken: Array.from(document.images).filter((i) => i.complete && i.naturalWidth === 0).map((i) => i.getAttribute('src')),
  }))()`);
  console.log(`offline: ${workers.length} service worker(s) and the page`);
  console.log(`url: ${report.url}`);
  console.log(`controlled by a service worker: ${report.controlled}`);
  console.log(`title: ${report.title}`);
  console.log(`images: ${report.images}, not loaded: ${report.broken.length}`);
  for (const src of report.broken.slice(0, 10)) console.log(`  ${src}`);
}

async function main() {
  const [url, command, ...rest] = process.argv.slice(2);
  if (!url || !command)
    fail(
      'usage: bash scripts/cdp_input.sh <tap|double-tap|pan|touch-drag|click|double-click|mouse-drag|mouse-path|touch-path|offline-reload> ...',
    );

  let modifiers = 0;
  let toEval = null;
  let viaEval = null;
  let firstMove = FIRST_MOVE;
  const args = [];
  for (let i = 0; i < rest.length; i++) {
    if (rest[i] === '--mod') {
      for (const m of (rest[++i] || '').split(',').filter(Boolean)) {
        if (!(m in MODIFIERS)) fail(`unknown modifier "${m}". Use shift, ctrl, meta or alt.`);
        modifiers |= MODIFIERS[m];
      }
    } else if (rest[i] === '--first') {
      const m = /^(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)$/.exec(rest[++i] || '');
      if (!m) fail('--first takes <dx>,<dy>, such as 8,0.');
      firstMove = { dx: Number(m[1]), dy: Number(m[2]) };
    } else if (rest[i] === '--to-eval') {
      toEval = rest[++i];
    } else if (rest[i] === '--via-eval') {
      viaEval = rest[++i];
    } else {
      args.push(rest[i]);
    }
  }

  const { ws, send } = await connect(url);
  const sessionId = await attachToPage(send);
  const page = (method, params) => send(method, params, sessionId);
  const evaluate = async (expression) => {
    const { result, exceptionDetails } = await page('Runtime.evaluate', { expression, returnByValue: true });
    if (exceptionDetails) fail(`page error: ${exceptionDetails.exception?.description || exceptionDetails.text}`);
    return result.value;
  };

  // A point is two numbers, or a selector whose centre is the point. When the selector matches more
  // than one element, such as `[data-card-id="<id>"]` for a pile's top card while its search is open
  // (#1919), the point is the centre of the first match that `elementFromPoint` reaches there (the
  // match or one of its descendants), or of the first match when none is reached.
  const takePoint = async () => {
    if (args.length >= 2 && !isNaN(Number(args[0])) && !isNaN(Number(args[1]))) {
      const p = { x: Number(args.shift()), y: Number(args.shift()) };
      return p;
    }
    const selector = args.shift();
    if (!selector) fail(`${command} needs a point: <x> <y> or a selector.`);
    const p = await evaluate(
      `(() => { const es = Array.from(document.querySelectorAll(${JSON.stringify(selector)})); if (!es.length) return null; const centre = (e) => { const r = e.getBoundingClientRect(); return { x: Math.round(r.x + r.width / 2), y: Math.round(r.y + r.height / 2) }; }; const top = es.find((e) => { const c = centre(e); const t = document.elementFromPoint(c.x, c.y); return t && e.contains(t); }); return centre(top || es[0]); })()`,
    );
    if (!p) fail(`no element matches ${selector}.`);
    return p;
  };

  const touch = (type, p) =>
    page('Input.dispatchTouchEvent', {
      type,
      touchPoints: type === 'touchEnd' || type === 'touchCancel' ? [] : [{ x: p.x, y: p.y, id: 1 }],
      modifiers,
    });
  const mouse = (type, p, pressed) =>
    page('Input.dispatchMouseEvent', {
      type,
      x: p.x,
      y: p.y,
      modifiers,
      button: type === 'mouseMoved' && !pressed ? 'none' : 'left',
      buttons: pressed ? 1 : 0,
      clickCount: type === 'mouseMoved' ? 0 : 1,
      pointerType: 'mouse',
    });
  // Moves in steps of at most STEP_PX, so the page sees a path and not a jump.
  const glide = async (from, to, move) => {
    const steps = Math.max(1, Math.ceil(Math.hypot(to.x - from.x, to.y - from.y) / STEP_PX));
    for (let i = 1; i <= steps; i++) {
      await move({ x: Math.round(from.x + ((to.x - from.x) * i) / steps), y: Math.round(from.y + ((to.y - from.y) * i) / steps) });
      await sleep(STEP_WAIT_MS);
    }
  };

  if (command === 'offline-reload') {
    await offlineReload(send, page, evaluate, args[0]);
    ws.close();
    process.exit(0);
  }

  const isTouch = ['tap', 'double-tap', 'pan', 'touch-drag', 'touch-path'].includes(command);
  if (isTouch) await page('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
  await evaluate(RECORDER);

  const lines = [];
  if (command === 'tap') {
    const p = await takePoint();
    await touch('touchStart', p);
    await sleep(50);
    await touch('touchEnd', p);
    lines.push(`tap at ${p.x} ${p.y}`);
  } else if (command === 'double-tap') {
    const p = await takePoint();
    const start = Date.now();
    await touch('touchStart', p);
    await sleep(30);
    await touch('touchEnd', p);
    await sleep(DOUBLE_GAP_MS);
    await touch('touchStart', p);
    await sleep(30);
    await touch('touchEnd', p);
    lines.push(`double-tap at ${p.x} ${p.y} in ${Date.now() - start} ms`);
  } else if (command === 'pan') {
    const selector = args[0];
    const from = await takePoint();
    const dx = Number(args.shift() ?? 0);
    const dy = Number(args.shift() ?? 0);
    const scroll = `(() => { const e = document.querySelector(${JSON.stringify(selector)}); return e.scrollTop + ' ' + e.scrollLeft; })()`;
    const [top0, left0] = (await evaluate(scroll)).split(' ');
    const to = { x: from.x + dx, y: from.y + dy };
    await touch('touchStart', from);
    await glide(from, to, (p) => touch('touchMove', p));
    await touch('touchEnd', to);
    await sleep(300);
    const [top1, left1] = (await evaluate(scroll)).split(' ');
    lines.push(`pan ${from.x} ${from.y} -> ${to.x} ${to.y}`);
    lines.push(`scrollTop ${top0} -> ${top1}`);
    if (dx !== 0) lines.push(`scrollLeft ${left0} -> ${left1}`);
  } else if (command === 'touch-drag' || command === 'mouse-drag') {
    const from = await takePoint();
    const press = command === 'touch-drag' ? (p) => touch('touchStart', p) : (p) => mouse('mousePressed', p, true);
    const move = command === 'touch-drag' ? (p) => touch('touchMove', p) : (p) => mouse('mouseMoved', p, true);
    const release = command === 'touch-drag' ? (p) => touch('touchEnd', p) : (p) => mouse('mouseReleased', p, false);
    if (command === 'mouse-drag') {
      await mouse('mouseMoved', from, false);
      await sleep(HOVER_SETTLE_MS);
    }
    await press(from);
    let first = { x: from.x + FIRST_MOVE.dx, y: from.y + FIRST_MOVE.dy };
    await move(first);
    await sleep(100);
    if (viaEval) {
      const m = /^(-?\d+(?:\.\d+)?) (-?\d+(?:\.\d+)?)$/.exec(String(await evaluate(viaEval)));
      if (m) {
        const via = { x: Number(m[1]), y: Number(m[2]) };
        await glide(first, via, move);
        await move(via);
        await sleep(100);
        first = via;
      }
    }
    // The layout can reflow when the drag starts, so a target given as a script is read now. Its
    // answer is "x y", or "x y px py" to park at <px> <py> first and jump to <x> <y> for the release.
    let to;
    let park = null;
    if (toEval) {
      const answer = String(await evaluate(toEval));
      const m = /^(-?\d+(?:\.\d+)?) (-?\d+(?:\.\d+)?)(?: (-?\d+(?:\.\d+)?) (-?\d+(?:\.\d+)?))?$/.exec(answer);
      if (!m) {
        // Release at the press point: a release there cancels the drag (#774). dnd-kit reads the
        // last move, not the release, so move back first: after a `--via-eval` glide the pointer
        // is past the cancel radius, and a bare release dropped the card there (#1832).
        await move(from);
        await sleep(50);
        await release(from);
        console.log(answer);
        ws.close();
        process.exit(3);
      }
      to = { x: Number(m[1]), y: Number(m[2]) };
      if (m[3] !== undefined) park = { x: Number(m[3]), y: Number(m[4]) };
    } else {
      to = await takePoint();
    }
    if (park) {
      // A target point on a card of the core or the brig (#1832): the pointer may already rest on that
      // card while the slow read of the target runs, and a glide across it adds more, so the hold of
      // `PLACE_ON_HOLD_MS` could arm a placement. Parked on another drop target, the hold clears;
      // then one jump puts the pointer on the target only for the release.
      await glide(first, park, move);
      await move(park);
      await sleep(PARK_MS);
    } else {
      await glide(first, to, move);
    }
    // A second move at the same point. dnd-kit reads the last pointer event.
    await move(to);
    await sleep(50);
    await release(to);
    lines.push(`${command} ${from.x} ${from.y} -> ${to.x} ${to.y}`);
  } else if (command === 'mouse-path' || command === 'touch-path') {
    const from = await takePoint();
    const waypoints = args.map((arg) => {
      const m = /^(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?),(\d+)$/.exec(arg);
      if (!m) fail(`a waypoint is <x>,<y>,<hold-ms>, not "${arg}".`);
      return { x: Number(m[1]), y: Number(m[2]), hold: Number(m[3]) };
    });
    if (waypoints.length === 0) fail(`${command} needs at least one waypoint: <x>,<y>,<hold-ms>.`);
    const touchPath = command === 'touch-path';
    const move = touchPath ? (p) => touch('touchMove', p) : (p) => mouse('mouseMoved', p, true);
    if (!touchPath) {
      await mouse('mouseMoved', from, false);
      await sleep(HOVER_SETTLE_MS);
    }
    await (touchPath ? touch('touchStart', from) : mouse('mousePressed', from, true));
    let at = { x: from.x + firstMove.dx, y: from.y + firstMove.dy };
    await move(at);
    await sleep(100);
    lines.push(`${command} press ${from.x} ${from.y}`);
    for (const w of waypoints) {
      await glide(at, w, move);
      at = { x: w.x, y: w.y };
      const start = Date.now();
      await sleep(w.hold);
      lines.push(`at ${w.x} ${w.y} for ${Date.now() - start} ms`);
    }
    await (touchPath ? touch('touchEnd', at) : mouse('mouseReleased', at, false));
    lines.push(`release ${at.x} ${at.y}`);
  } else if (command === 'click') {
    const p = await takePoint();
    await mouse('mouseMoved', p, false);
    await sleep(HOVER_SETTLE_MS);
    await mouse('mousePressed', p, true);
    await mouse('mouseReleased', p, false);
    lines.push(`click at ${p.x} ${p.y}`);
  } else if (command === 'double-click') {
    const p = await takePoint();
    await mouse('mouseMoved', p, false);
    await sleep(HOVER_SETTLE_MS);
    const start = Date.now();
    await mouse('mousePressed', p, true);
    await mouse('mouseReleased', p, false);
    await sleep(DOUBLE_GAP_MS);
    await mouse('mousePressed', p, true);
    await mouse('mouseReleased', p, false);
    lines.push(`double-click at ${p.x} ${p.y} in ${Date.now() - start} ms`);
  } else {
    fail(
      `unknown command "${command}". Use tap, double-tap, pan, touch-drag, click, double-click, mouse-drag, mouse-path, touch-path or offline-reload.`,
    );
  }

  await sleep(200);
  const seen = await evaluate('(() => { const r = window.__cdpInput; if (!r) return []; r.stop(); return r.seen; })()');
  if (isTouch) await page('Emulation.setTouchEmulationEnabled', { enabled: false });
  for (const line of lines) console.log(line);
  console.log(seen.length ? `saw: ${seen.join('; ')}` : 'saw: no pointer event');
  ws.close();
  process.exit(0);
}

main().catch((error) => fail(error.message));
