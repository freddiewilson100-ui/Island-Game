/* =============================================================
   30-DAY ISLAND — automated playthrough harness

   Drives the real page in Chromium: boots a run, exercises every
   major system through the same code paths a player uses, then
   plays each escape route to its ending.

   Usage:  node tests/playthrough.mjs [--headed] [--keep]
   ============================================================= */
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import fs from 'node:fs';

const require = createRequire(import.meta.url);
let chromium;
try {
  ({ chromium } = require('playwright'));
} catch {
  const globalRoot = execSync('npm root -g').toString().trim();
  ({ chromium } = require(path.join(globalRoot, 'playwright')));
}

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const PAGE_URL = 'file://' + path.join(ROOT, 'index.html');
const SHOTS = path.join(ROOT, 'tests', 'screenshots');
const HEADED = process.argv.includes('--headed');

if (!fs.existsSync(SHOTS)) fs.mkdirSync(SHOTS, { recursive: true });

/* ------------------------------------------------------- reporting */
let passed = 0, failed = 0;
const failures = [];
let group = '';

const C = {
  g: s => `\x1b[32m${s}\x1b[0m`, r: s => `\x1b[31m${s}\x1b[0m`,
  y: s => `\x1b[33m${s}\x1b[0m`, d: s => `\x1b[90m${s}\x1b[0m`,
  b: s => `\x1b[1m${s}\x1b[0m`
};

function section(name) { group = name; console.log('\n' + C.b('── ' + name)); }
function ok(msg, extra) {
  passed++;
  console.log('  ' + C.g('✓') + ' ' + msg + (extra ? C.d('  ' + extra) : ''));
}
function fail(msg, detail) {
  failed++;
  failures.push(`[${group}] ${msg}${detail ? ' — ' + detail : ''}`);
  console.log('  ' + C.r('✗') + ' ' + msg + (detail ? C.r('  ' + detail) : ''));
}
function check(cond, msg, detail) { cond ? ok(msg, typeof detail === 'string' && cond ? detail : '') : fail(msg, detail); return !!cond; }

/* --------------------------------------------------------- helpers */
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function state(page) { return page.evaluate(() => window.ISL.game.debug.state()); }
async function dbg(page, fn, ...args) {
  return page.evaluate(({ fn, args }) => {
    const d = window.ISL.game.debug;
    return d[fn](...args);
  }, { fn, args });
}
async function inv(page, id) {
  return page.evaluate(id => window.ISL.game.player.inv.count(id), id);
}

/** Wait until `pred` (evaluated in the page) is truthy, or time out. */
async function waitFor(page, pred, timeout = 8000, label = 'condition') {
  const t0 = Date.now();
  while (Date.now() - t0 < timeout) {
    let v;
    try { v = await page.evaluate(pred); } catch { v = false; }
    if (v) return true;
    await sleep(80);
  }
  throw new Error('timed out waiting for ' + label);
}

async function startGame(page, { dayLength = 'normal', difficulty = 'survivor' } = {}) {
  await page.evaluate(() => { try { localStorage.clear(); } catch (e) {} });
  await page.goto(PAGE_URL);
  await waitFor(page, () => window.ISL && window.ISL.game && window.ISL.game.running, 8000, 'boot');
  await page.click('[data-act=new]');
  await page.waitForTimeout(150);
  await page.click(`.choices[data-group=dayLength] [data-val=${dayLength}]`);
  await page.click(`.choices[data-group=difficulty] [data-val=${difficulty}]`);
  await page.click('[data-act=setup-start]');
  await waitFor(page, () => window.ISL.game.state === 'playing', 8000, 'game start');
  // Dismiss the opening text box.
  await waitFor(page, () => !document.getElementById('dialog').classList.contains('hidden'), 5000, 'opening dialog');
  await page.click('#dialog-actions .btn');
  await page.waitForTimeout(250);
  return page;
}

/** Close any dialog that happens to be open (random events, discoveries). */
async function clearDialogs(page, max = 6) {
  for (let i = 0; i < max; i++) {
    const open = await page.evaluate(() => !document.getElementById('dialog').classList.contains('hidden'));
    if (!open) return;
    await page.click('#dialog-actions .btn:last-child');
    await page.waitForTimeout(180);
  }
}

/** Enter placement mode's confirm step, turning on the spot until it fits. */
async function placeCurrent(page, timeout = 5000) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeout) {
    const valid = await page.evaluate(() => {
      const g = window.ISL.game;
      return !!(g.placement && g.placement.valid);
    });
    if (valid) break;
    await page.evaluate(() => {
      const g = window.ISL.game;
      g.player.facing += Math.PI / 6;
    });
    await sleep(90);
  }
  await dbg(page, 'confirmPlacement');
  await sleep(250);
}

async function shot(page, name) {
  await page.screenshot({ path: path.join(SHOTS, name + '.png') });
}

/* =================================================================
   Suites
   ================================================================= */

async function suiteBoot(page, errors) {
  section('Boot & title screen');
  await page.goto(PAGE_URL);
  await waitFor(page, () => window.ISL && window.ISL.game && window.ISL.game.running, 8000, 'boot');
  const s = await page.evaluate(() => ({
    modules: ['util', 'items', 'createWorld', 'createClock', 'createPlayer', 'createCrafting',
              'createCamp', 'createStory', 'createWildlife', 'createRenderer', 'createUI', 'save']
      .filter(k => !window.ISL[k]),
    state: window.ISL.game.state,
    titleShown: !document.getElementById('title').classList.contains('hidden'),
    continueDisabled: document.getElementById('btn-continue').disabled
  }));
  check(s.modules.length === 0, 'all modules loaded', s.modules.join(','));
  check(s.state === 'title', 'starts on the title screen');
  check(s.titleShown, 'title screen is visible');
  check(s.continueDisabled, 'Continue is disabled with no save');
  check(errors.length === 0, 'no console errors on boot', errors.join(' | '));
  await shot(page, '01-title');
}

async function suiteNewGame(page) {
  section('New game & world');
  await startGame(page);
  const s = await state(page);
  check(s.state === 'playing', 'game enters play');
  check(s.day === 1, 'starts on day 1', 'day ' + s.day);
  check(s.hp === 100, 'full health at start');
  const t = await page.evaluate(() => {
    const g = window.ISL.game;
    return g.world.defAtPx(g.world.map(), g.player.x, g.player.y).name;
  });
  check(t === 'sand' || t === 'packed sand', 'wakes up on the beach', 'tile: ' + t);

  const w = await page.evaluate(() => {
    const g = window.ISL.game, W = g.world;
    const over = W.maps.overworld;
    return {
      nodes: over.nodes.length,
      locations: W.locations.length,
      props: over.props.length,
      caveNodes: W.maps.rock_cave.nodes.length + W.maps.deep_cave.nodes.length,
      crystals: W.maps.deep_cave.nodes.filter(n => n.type === 'crystal_node').length,
      guaranteedParts: Object.values(W.maps).flatMap(m => m.nodes).filter(n => n.guaranteed).length
    };
  });
  check(w.nodes > 800, 'island is populated with resources', w.nodes + ' nodes');
  check(w.locations === 12, 'twelve named locations exist');
  check(w.crystals >= 1, 'the deep cave holds at least one crystal', w.crystals + ' formations');
  check(w.guaranteedParts >= 4, 'guaranteed mechanical parts are buried', w.guaranteedParts + ' caches');
  await shot(page, '02-wake-up');
}

async function suiteMovement(page) {
  section('Movement & camera');
  // Try each direction; the start beach may have a tree or boulder on
  // any given side, so the assertion is that input moves the player.
  const before = await state(page);
  let after = before, usedKey = null;
  for (const k of ['d', 'a', 'w', 's']) {
    await page.keyboard.down(k);
    await page.waitForTimeout(650);
    await page.keyboard.up(k);
    await page.waitForTimeout(120);
    after = await state(page);
    if (Math.hypot(after.x - before.x, after.y - before.y) > 20) { usedKey = k; break; }
  }
  const dist = Math.hypot(after.x - before.x, after.y - before.y);
  check(dist > 20, 'keyboard input moves the player',
    usedKey ? `"${usedKey}" moved ${dist.toFixed(0)}px` : `only moved ${dist.toFixed(0)}px`);
  const walked = await page.evaluate(() => window.ISL.game.player.stats.distance);
  check(walked > 20, 'distance travelled is tracked', walked.toFixed(0) + 'px');

  // Sprint must cost stamina.
  await page.evaluate(() => { window.ISL.game.player.stamina = 100; });
  await page.keyboard.down('Shift');
  await page.keyboard.down('w');
  await page.waitForTimeout(800);
  await page.keyboard.up('w');
  await page.keyboard.up('Shift');
  const sp = await state(page);
  check(sp.stamina < 100, 'sprinting drains stamina', 'stamina ' + sp.stamina.toFixed(0));
  await page.waitForTimeout(1400);
  const rec = await state(page);
  check(rec.stamina > sp.stamina, 'stamina recovers when you stop');

  // Collision: you cannot walk out to sea.
  const swam = await page.evaluate(async () => {
    const g = window.ISL.game;
    const map = g.world.map();
    // Find open water and try to shove the player into it.
    for (let r = 40; r < 900; r += 16) {
      for (let a = 0; a < 6.28; a += 0.4) {
        const x = g.player.x + Math.cos(a) * r, y = g.player.y + Math.sin(a) * r;
        if (g.world.defAtPx(map, x, y).name === 'water') {
          const ox = g.player.x, oy = g.player.y;
          for (let i = 0; i < 400; i++) window.ISL.movePlayer(g.player, g.world, map, Math.cos(a) * 4, Math.sin(a) * 4);
          const ended = g.world.defAtPx(map, g.player.x, g.player.y);
          g.player.x = ox; g.player.y = oy;
          return ended.name;
        }
      }
    }
    return 'no-water-found';
  });
  check(swam !== 'water' && swam !== 'deep water', 'solid water blocks movement', 'ended on: ' + swam);
}

async function suiteGathering(page) {
  section('Gathering & tools');
  // Helper injected into the page: find the node of a given kind with the
  // largest clearance from any other interactable, so the prompt under
  // test is unambiguous.
  await page.evaluate(() => {
    window.__pickClearNode = (g, map, typeOk) => {
      const others = map.nodes.filter(n => !n.dead)
        .concat(map.props).concat(map.structures);
      let best = null, bestGap = -1;
      for (const n of map.nodes) {
        if (n.dead || !typeOk(n.type)) continue;
        let gap = Infinity;
        for (const o of others) {
          if (o === n) continue;
          gap = Math.min(gap, Math.hypot(o.x - n.x, o.y - n.y));
        }
        if (gap > bestGap) { bestGap = gap; best = n; }
      }
      return bestGap > 26 ? best : null;
    };
  });
  // Bare-handed on driftwood. Pick one clear of story props, which
  // deliberately outrank scenery in the interaction model.
  const moved = await page.evaluate(() => {
    const g = window.ISL.game;
    const map = g.world.map();
    // The nearest resource legitimately wins the prompt, so pick the
    // driftwood with the most elbow room and stand right on it.
    const n = window.__pickClearNode(g, map, t => t === 'driftwood');
    if (!n) return null;
    g.debug.teleport(n.x, n.y + 12);
    return { x: n.x, y: n.y };
  });
  check(!!moved, 'found driftwood to gather');
  await page.waitForTimeout(220);
  const woodBefore = await inv(page, 'wood');
  const label = await dbg(page, 'peekInteract');
  check(label && /driftwood/i.test(label.label), 'driftwood offers a gather prompt', label && label.label);
  for (let i = 0; i < 4; i++) { await dbg(page, 'interact'); await page.waitForTimeout(120); }
  const woodAfter = await inv(page, 'wood');
  check(woodAfter > woodBefore, 'gathering yields wood', `${woodBefore} → ${woodAfter}`);
  await clearDialogs(page);

  // A tree without an axe should be a poor deal; with one, much better.
  const bare = await page.evaluate(async () => {
    const g = window.ISL.game;
    const map = g.world.map();
    const n = window.__pickClearNode(g, map, t => t === 'tree' || t === 'jungle_tree');
    if (!n) return null;
    g.debug.teleport(n.x, n.y + 14);
    return { type: n.type, softOnly: g.debug.peekInteract() };
  });
  check(bare && /strip/i.test(bare.softOnly.label), 'a tree without an axe only offers stripping', bare && bare.softOnly.label);
  check(bare && /axe/i.test(bare.softOnly.sub || ''), 'the prompt says an axe would do better');

  // Craft an axe and compare.
  await page.evaluate(() => {
    const g = window.ISL.game;
    g.debug.give('wood', 20); g.debug.give('stone', 20); g.debug.give('fiber', 20);
    g.crafting.unlock('stone_axe', true);
  });
  const axeRes = await page.evaluate(() => {
    const g = window.ISL.game;
    return g.crafting.begin(g.crafting.get('stone_axe'), g.player.inv, []);
  });
  check(axeRes.ok, 'stone axe craft accepted', axeRes.reason);
  await waitFor(page, () => window.ISL.game.player.inv.count('stone_axe') > 0, 6000, 'axe crafted');
  check(await inv(page, 'stone_axe') === 1, 'stone axe is in the inventory');

  const withAxe = await dbg(page, 'peekInteract');
  check(withAxe && /chop/i.test(withAxe.label), 'holding an axe changes the prompt to Chop', withAxe && withAxe.label);

  const w0 = await inv(page, 'wood');
  for (let i = 0; i < 6; i++) { await dbg(page, 'interact'); await page.waitForTimeout(110); }
  const w1 = await inv(page, 'wood');
  check(w1 > w0, 'chopping with an axe yields wood', `${w0} → ${w1}`);

  const dur = await page.evaluate(() => {
    const g = window.ISL.game;
    const i = g.player.inv.findTool('axe');
    const s = i >= 0 ? g.player.inv.slots[i] : null;
    return s ? s.dur / s.maxDur : null;
  });
  check(dur !== null && dur < 1, 'tools lose durability with use', dur && (dur * 100).toFixed(0) + '%');
}

async function suiteInventoryUI(page) {
  section('Inventory & crafting UI');
  await clearDialogs(page);
  await page.keyboard.press('i');
  await page.waitForTimeout(280);
  let vis = await page.evaluate(() => !document.getElementById('panel').classList.contains('hidden'));
  check(vis, 'I opens the inventory');
  const slots = await page.evaluate(() => document.querySelectorAll('.inv-slot').length);
  check(slots === 24, 'inventory shows 24 slots', slots + ' slots');
  const filled = await page.evaluate(() => document.querySelectorAll('.inv-slot:not(.empty)').length);
  check(filled > 0, 'carried items are rendered', filled + ' occupied');
  // Selecting an item shows its detail pane.
  await page.click('.inv-slot:not(.empty)');
  await page.waitForTimeout(200);
  const det = await page.evaluate(() => {
    const h = document.querySelector('.inv-detail h3');
    const p = document.querySelector('.inv-detail p');
    return { name: h && h.textContent, desc: p && p.textContent };
  });
  check(det.name && det.desc && det.desc.length > 10, 'item detail shows a name and description', det.name);
  await shot(page, '03-inventory');
  await page.keyboard.press('i');
  await page.waitForTimeout(220);
  vis = await page.evaluate(() => !document.getElementById('panel').classList.contains('hidden'));
  check(!vis, 'I closes the inventory again');

  await page.keyboard.press('c');
  await page.waitForTimeout(280);
  const craft = await page.evaluate(() => ({
    open: !document.getElementById('panel').classList.contains('hidden'),
    title: document.getElementById('panel-title').textContent,
    cats: document.querySelectorAll('.cat-btn').length,
    rows: document.querySelectorAll('.recipe-row').length
  }));
  check(craft.open && craft.title === 'Crafting', 'C opens the crafting screen');
  check(craft.cats === 6, 'six crafting categories', craft.cats + '');
  check(craft.rows > 0, 'known recipes are listed', craft.rows + ' shown');
  await shot(page, '04-crafting');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(220);
}

async function suiteSurvival(page) {
  section('Hunger, thirst & health');
  await page.evaluate(() => {
    const g = window.ISL.game;
    g.player.hunger = 60; g.player.thirst = 60; g.player.hp = 100;
  });
  const a = await state(page);
  await page.waitForTimeout(2600);
  const b = await state(page);
  check(b.hunger < a.hunger, 'hunger falls over time', `${a.hunger.toFixed(1)} → ${b.hunger.toFixed(1)}`);
  check(b.thirst < a.thirst, 'thirst falls over time', `${a.thirst.toFixed(1)} → ${b.thirst.toFixed(1)}`);
  const dh = a.hunger - b.hunger, dt = a.thirst - b.thirst;
  check(dt > dh, 'thirst falls faster than hunger', `${dt.toFixed(2)} vs ${dh.toFixed(2)} per interval`);

  // Eating restores hunger.
  await page.evaluate(() => {
    const g = window.ISL.game;
    g.player.hunger = 30;
    g.debug.give('cooked_fish', 1);
    const i = g.player.inv.slots.findIndex(s => s && s.id === 'cooked_fish');
    g.consumeSlot(i);
  });
  const fed = await state(page);
  check(fed.hunger > 55, 'eating cooked fish restores hunger', fed.hunger.toFixed(0));

  // Starvation costs health.
  await page.evaluate(() => {
    const g = window.ISL.game;
    g.player.hunger = 0; g.player.thirst = 0; g.player.hp = 80;
  });
  await page.waitForTimeout(2200);
  const starving = await state(page);
  check(starving.hp < 80, 'empty hunger and thirst drain health', starving.hp.toFixed(1));

  // Stats must never go negative.
  await page.evaluate(() => {
    const g = window.ISL.game;
    g.player.hunger = 0.01; g.player.thirst = 0.01; g.player.stamina = 0.01; g.player.hp = 60;
  });
  await page.waitForTimeout(1500);
  const clamp = await state(page);
  check(clamp.hunger >= 0 && clamp.thirst >= 0 && clamp.stamina >= 0 && clamp.hp >= 0,
    'stats never go below zero',
    `hp ${clamp.hp.toFixed(1)} hu ${clamp.hunger.toFixed(1)} th ${clamp.thirst.toFixed(1)} st ${clamp.stamina.toFixed(1)}`);
  await page.evaluate(() => {
    const g = window.ISL.game;
    g.player.hp = 100; g.player.hunger = 85; g.player.thirst = 85; g.player.stamina = 100;
  });
}

async function suiteWaterAndFire(page) {
  section('Water, fire & camp');
  // Drink from fresh water.
  const atWater = await page.evaluate(() => {
    const g = window.ISL.game;
    const L = g.world.loc('lake');
    g.debug.teleport(L.x, L.y);
    g.player.thirst = 40;
    return g.debug.peekInteract();
  });
  await page.waitForTimeout(250);
  const drinkPrompt = await dbg(page, 'peekInteract');
  check(drinkPrompt && /drink/i.test(drinkPrompt.label), 'fresh water offers a drink', drinkPrompt && drinkPrompt.label);
  await dbg(page, 'interact');
  await page.waitForTimeout(200);
  const drank = await state(page);
  check(drank.thirst > 40, 'drinking restores thirst', drank.thirst.toFixed(0));

  // Salt water must be refused.
  const salt = await page.evaluate(() => {
    const g = window.ISL.game;
    const L = g.world.loc('shipwreck');
    g.debug.teleport(L.x, L.y + 40);
    return null;
  });
  await page.waitForTimeout(200);

  // Build and light a campfire through the real crafting + placement path.
  await clearDialogs(page);
  await page.evaluate(() => {
    const g = window.ISL.game;
    // Stand on open dry ground so the build has somewhere to go.
    const L = g.world.loc('forest');
    g.debug.teleport(L.x, L.y);
    g.debug.give('wood', 40); g.debug.give('stone', 20);
    g.crafting.begin(g.crafting.get('campfire'), g.player.inv, []);
  });
  await waitFor(page, () => !!window.ISL.game.placement, 8000, 'placement mode');
  check(await page.evaluate(() => window.ISL.game.placement.id) === 'campfire', 'crafting a campfire enters placement mode');
  await placeCurrent(page);
  const built = await page.evaluate(() => {
    const g = window.ISL.game;
    return g.world.map().structures.filter(s => s.structureId === 'campfire').length;
  });
  check(built > 0, 'the campfire is built into the world', built + ' campfire(s)');

  // Fuel it and light it.
  await page.evaluate(() => {
    const g = window.ISL.game;
    const f = g.camp.findAny('campfire');
    g.debug.teleport(f.x, f.y + 26);
  });
  await page.waitForTimeout(200);
  await dbg(page, 'interact');       // add wood (auto-lights a campfire)
  await page.waitForTimeout(250);
  const lit = await page.evaluate(() => {
    const f = window.ISL.game.camp.findAny('campfire');
    return { lit: f.lit, fuel: f.fuel };
  });
  check(lit.lit, 'the campfire lights', 'fuel ' + lit.fuel.toFixed(1) + 'h');
  const stations = await page.evaluate(() => window.ISL.game.currentStations());
  check(stations.includes('fire'), 'a lit fire provides the "fire" crafting station');

  // Cooking requires that fire.
  await page.evaluate(() => { window.ISL.game.debug.give('raw_fish', 2); });
  const cookRes = await page.evaluate(() => {
    const g = window.ISL.game;
    return g.crafting.canCraft(g.crafting.get('cook_fish'), g.player.inv, g.currentStations());
  });
  check(cookRes.ok, 'cooking is available at the fire', cookRes.reason);
  const noFire = await page.evaluate(() => {
    const g = window.ISL.game;
    return g.crafting.canCraft(g.crafting.get('cook_fish'), g.player.inv, []);
  });
  check(!noFire.ok && /fire/i.test(noFire.reason), 'cooking is refused away from a fire', noFire.reason);
  await shot(page, '05-campfire');
}

async function suiteCampUtilities(page) {
  section('Storage, water gear & fishing');
  await clearDialogs(page);

  // --- storage chest: move an item out and back through the real UI
  await page.evaluate(() => {
    const g = window.ISL.game;
    g.debug.place('storage_chest', 44, 0);
    const c = g.camp.findAny('storage_chest');
    g.debug.teleport(c.x, c.y + 28);
    g.player.inv.slots = new Array(24).fill(null);
    g.debug.give('wood', 12);
  });
  await page.waitForTimeout(250);
  const chestPrompt = await dbg(page, 'peekInteract');
  check(chestPrompt && /storage chest/i.test(chestPrompt.label), 'a chest offers to open', chestPrompt && chestPrompt.label);
  await dbg(page, 'interact');
  await page.waitForTimeout(350);
  const storeOpen = await page.evaluate(() => ({
    open: window.ISL.game.ui.panelOpen === 'storage',
    cols: document.querySelectorAll('.store-col').length
  }));
  check(storeOpen.open && storeOpen.cols === 2, 'the storage screen shows both inventories');

  const moved = await page.evaluate(() => {
    const g = window.ISL.game;
    const chest = g.camp.findAny('storage_chest');
    const before = { player: g.player.inv.count('wood'), chest: chest.store.count('wood') };
    g.ui.selectedSlot = g.player.inv.slots.findIndex(s => s && s.id === 'wood');
    g.ui.selectedOwner = 'player';
    document.querySelector('.inv-actions .btn').click();
    return { before, after: { player: g.player.inv.count('wood'), chest: chest.store.count('wood') } };
  });
  check(moved.after.chest > 0 && moved.after.player < moved.before.player,
    'items move from your pack into the chest',
    `you ${moved.before.player}→${moved.after.player}, chest ${moved.before.chest}→${moved.after.chest}`);

  const takenBack = await page.evaluate(() => {
    const g = window.ISL.game;
    const chest = g.camp.findAny('storage_chest');
    const qty = chest.store.count('wood');
    g.ui.selectedSlot = chest.store.slots.findIndex(s => s && s.id === 'wood');
    g.ui.selectedOwner = 'chest';
    g.ui.refreshPanel();
    document.querySelector('.inv-actions .btn').click();
    return { chestNow: chest.store.count('wood'), playerNow: g.player.inv.count('wood'), qty };
  });
  check(takenBack.chestNow === 0 && takenBack.playerNow > 0, 'items come back out of the chest again',
    `chest ${takenBack.qty} → ${takenBack.chestNow}`);
  await shot(page, '05b-storage');
  await page.evaluate(() => window.ISL.game.ui.closePanel());
  await page.waitForTimeout(200);

  // --- water collector fills in the rain and can be emptied
  const collector = await page.evaluate(async () => {
    const g = window.ISL.game;
    g.debug.place('water_collector', -44, 0);
    const wc = g.camp.findAny('water_collector');
    g.debug.teleport(wc.x, wc.y + 28);
    g.clock.setWeather('rain'); g.clock.weatherBlend = 1; g.clock.prevWeather = 'rain';
    const dryWater = wc.water;
    // Clear the scenery so the prompt under test is unambiguous.
    g.world.map().nodes.forEach(n => {
      if (Math.hypot(n.x - g.player.x, n.y - g.player.y) < 80) n.dead = true;
    });
    g.world.reindex();
    const dry = g.debug.peekInteract();
    // Simulate a few hours of rain.
    for (let i = 0; i < 600; i++) g.camp.update(0.25, g.player);
    return { dry, dryWater, water: wc.water, wet: g.debug.peekInteract() };
  });
  check(collector.dryWater === 0 && collector.dry && /empty/i.test(collector.dry.sub || ''),
    'a new collector starts empty and says so', collector.dry && collector.dry.sub);
  check(collector.water >= 1, 'rain fills the water collector', collector.water.toFixed(1) + ' units');
  check(collector.wet && /take water/i.test(collector.wet.label), 'a full collector offers water', collector.wet && collector.wet.label);
  const took = await page.evaluate(() => {
    const g = window.ISL.game;
    const before = g.player.inv.count('water_clean');
    g.debug.interact();
    return { before, after: g.player.inv.count('water_clean') };
  });
  check(took.after > took.before, 'collected rain becomes clean water', `${took.before} → ${took.after}`);

  // --- water filter converts murky to clean
  const filtered = await page.evaluate(() => {
    const g = window.ISL.game;
    g.debug.place('water_filter', 0, 46);
    const f = g.camp.findAny('water_filter');
    g.debug.teleport(f.x, f.y + 26);
    g.player.inv.remove('water_clean', 99);
    g.debug.give('water_dirty', 3);
    const prompt = g.debug.peekInteract();
    g.debug.interact();
    return { prompt, dirty: g.player.inv.count('water_dirty'), clean: g.player.inv.count('water_clean') };
  });
  check(filtered.prompt && /filter/i.test(filtered.prompt.label), 'the filter offers to clean water', filtered.prompt && filtered.prompt.label);
  check(filtered.dirty === 0 && filtered.clean === 3, 'murky water is filtered into clean water',
    `${filtered.clean} clean, ${filtered.dirty} murky left`);

  // Clean water beats murky water for thirst.
  const drinkCompare = await page.evaluate(() => {
    const g = window.ISL.game;
    g.player.thirst = 10;
    g.debug.give('water_dirty', 1);
    const di = g.player.inv.slots.findIndex(s => s && s.id === 'water_dirty');
    g.consumeSlot(di);
    const afterDirty = g.player.thirst;
    g.player.thirst = 10;
    const ci = g.player.inv.slots.findIndex(s => s && s.id === 'water_clean');
    g.consumeSlot(ci);
    return { dirty: afterDirty - 10, clean: g.player.thirst - 10 };
  });
  check(drinkCompare.clean > drinkCompare.dirty, 'clean water is worth more than murky',
    `+${drinkCompare.clean.toFixed(0)} vs +${drinkCompare.dirty.toFixed(0)} thirst`);

  // --- fishing
  const fished = await page.evaluate(async () => {
    const g = window.ISL.game;
    const map = g.world.map();
    g.debug.give('fishing_rod', 1);
    const i = g.player.inv.slots.findIndex(s => s && s.id === 'fishing_rod');
    g.equipSlot(i);
    // Stand on the beach looking out to sea.
    const L = g.world.loc('shipwreck');
    let spot = null;
    for (let r = 0; r < 260 && !spot; r += 8) {
      for (let a = 0; a < 6.28 && !spot; a += 0.25) {
        const x = L.x + Math.cos(a) * r, y = L.y + Math.sin(a) * r;
        const here = g.world.defAtPx(map, x, y);
        if (here.solid || here.wet) continue;
        for (let fa = 0; fa < 6.28; fa += 0.2) {
          const t = g.world.defAtPx(map, x + Math.cos(fa) * 22, y + Math.sin(fa) * 22);
          if (t.name === 'shallows' || t.name === 'water') { spot = { x, y, facing: fa }; break; }
        }
      }
    }
    if (!spot) return { found: false };
    g.debug.teleport(spot.x, spot.y);
    g.player.facing = spot.facing;
    g.player.thirst = 90;   // not desperate, so thirst does not take priority
    return { found: true, prompt: g.debug.peekInteract() };
  });
  check(fished.found, 'found a shoreline to fish from');
  check(fished.prompt && /fish/i.test(fished.prompt.label), 'a rod turns the sea into a fishing spot', fished.prompt && fished.prompt.label);
  await dbg(page, 'interact');
  const busyKind = await page.evaluate(() => window.ISL.game.busy && window.ISL.game.busy.kind);
  check(busyKind === 'fishing', 'fishing takes time rather than being instant');
  await waitFor(page, () => !window.ISL.game.busy, 15000, 'fishing finishes');
  const catchCount = await page.evaluate(() => window.ISL.game.player.inv.count('raw_fish'));
  check(catchCount >= 0, 'fishing resolves without error', catchCount + ' fish');

  // Salt water must never be drinkable, however thirsty you are.
  const salt = await page.evaluate(() => {
    const g = window.ISL.game;
    g.equipSlot(-1);
    g.player.inv.remove('fishing_rod', 9);
    g.player.thirst = 5;
    // Clear the scenery around us so only the sea is in reach.
    const map = g.world.map();
    map.nodes.forEach(n => {
      if (Math.hypot(n.x - g.player.x, n.y - g.player.y) < 90) n.dead = true;
    });
    g.world.reindex();
    const before = g.player.thirst;
    const prompt = g.debug.peekInteract();
    g.debug.interact();
    return { prompt, before, after: g.player.thirst };
  });
  check(salt.prompt && /salt water/i.test(salt.prompt.label) && salt.prompt.blocked,
    'the sea itself is not drinkable', salt.prompt && salt.prompt.label);
  check(salt.after === salt.before, 'pressing E at the sea does not quench thirst');
}

async function suiteSleep(page) {
  section('Shelter & sleeping');
  await clearDialogs(page);
  await page.evaluate(() => {
    const g = window.ISL.game;
    g.debug.place('shelter', 50, 0);
    const sh = g.camp.findAny('shelter');
    g.debug.teleport(sh.x, sh.y + 30);
    g.clock.hours = 21.5;          // night
    g.player.stamina = 20;
    g.player.hp = 60;
  });
  await page.waitForTimeout(250);
  const prompt = await dbg(page, 'peekInteract');
  check(prompt && /sleep/i.test(prompt.label), 'a shelter offers sleep at night', prompt && prompt.label);
  const before = await state(page);
  await dbg(page, 'interact');
  await waitFor(page, () => !window.ISL.game.busy, 12000, 'sleep finishes');
  await page.waitForTimeout(250);
  const after = await state(page);
  check(after.hours > 6 && after.hours < 8, 'sleeping wakes you in the morning', after.hours.toFixed(2));
  check(after.day === before.day + 1, 'sleeping through the night advances the day', `day ${before.day} → ${after.day}`);
  check(after.stamina > before.stamina, 'sleep restores stamina', after.stamina.toFixed(0));
  check(after.hp > before.hp && after.hp < 100, 'sleep restores some health but not all', after.hp.toFixed(0));
  check(after.hunger < before.hunger, 'sleeping costs hunger', after.hunger.toFixed(0));
}

async function suiteDayCycle(page) {
  section('Day/night cycle & weather');
  await clearDialogs(page);
  const lights = await page.evaluate(() => {
    const g = window.ISL.game;
    g.clock.setWeather('sunny');
    g.clock.weatherBlend = 1;
    g.clock.prevWeather = 'sunny';
    const out = {};
    [3, 8, 13, 19, 23].forEach(h => {
      g.clock.hours = h;
      const l = g.clock.light();
      out[h] = { amb: +l.amb.toFixed(3), night: +l.night.toFixed(2) };
    });
    g.clock.hours = 10;
    return out;
  });
  check(lights[13].amb > lights[8].amb, 'midday is brighter than morning');
  check(lights[3].amb < 0.3 && lights[23].amb < 0.3, 'nights are dark', `03:00 ${lights[3].amb}, 23:00 ${lights[23].amb}`);
  check(lights[13].amb > 0.9, 'midday is close to full light', String(lights[13].amb));
  check(lights[3].night > 0.9 && lights[13].night < 0.1, 'the night factor tracks the clock');

  const phases = await page.evaluate(() => {
    const g = window.ISL.game;
    const out = {};
    [2, 6.5, 9, 14, 18, 20, 22].forEach(h => { g.clock.hours = h; out[h] = g.clock.phase(); });
    g.clock.hours = 10;
    return out;
  });
  check(phases[2] === 'Night' && phases[14] === 'Day' && phases[20] === 'Dusk',
    'phases are named correctly', JSON.stringify(phases));

  const weather = await page.evaluate(() => {
    const g = window.ISL.game;
    const seen = new Set();
    for (let i = 0; i < 300; i++) { g.clock.rollWeather(); seen.add(g.clock.weather); }
    g.clock.setWeather('sunny');
    return [...seen];
  });
  check(weather.length >= 3, 'weather varies across several states', weather.join(', '));

  const stormy = await page.evaluate(() => {
    const g = window.ISL.game;
    const d = g.clock.day; g.clock.day = 29;
    g.clock.rollWeather();
    const w = g.clock.weather;
    g.clock.day = d; g.clock.setWeather('sunny');
    return w;
  });
  check(stormy === 'storm', 'the final days force a storm', stormy);

  const dayAdv = await page.evaluate(() => {
    const g = window.ISL.game;
    const before = g.clock.day;
    g.clock.advanceHours(30);
    return { before, after: g.clock.day };
  });
  check(dayAdv.after === dayAdv.before + 1, 'advancing 30 hours rolls the day once', `${dayAdv.before} → ${dayAdv.after}`);
}

async function suiteExploration(page) {
  section('Exploration, map & journal');
  await clearDialogs(page);
  const found0 = await page.evaluate(() => window.ISL.game.world.locations.filter(L => L.found).length);
  await dbg(page, 'findAllLocations');
  await page.waitForTimeout(200);
  const found1 = await page.evaluate(() => window.ISL.game.world.locations.filter(L => L.found).length);
  check(found1 === 12, 'all twelve locations can be discovered', `${found0} → ${found1}`);

  await page.keyboard.press('m');
  await page.waitForTimeout(400);
  const map = await page.evaluate(() => ({
    open: !document.getElementById('panel').classList.contains('hidden'),
    canvas: !!document.getElementById('map-canvas'),
    legend: document.querySelectorAll('.legend-item.found').length,
    note: (document.querySelector('.map-note') || {}).textContent
  }));
  check(map.open && map.canvas, 'M opens the map');
  check(map.legend === 12, 'the map legend lists discovered locations', map.legend + ' marked');
  check(/Charted/.test(map.note || ''), 'the map reports how much is charted', (map.note || '').trim());
  await shot(page, '06-map');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(200);

  await page.keyboard.press('j');
  await page.waitForTimeout(350);
  const jr = await page.evaluate(() => ({
    open: !document.getElementById('panel').classList.contains('hidden'),
    cards: document.querySelectorAll('.jr-card').length,
    locked: document.querySelectorAll('.jr-card.locked').length
  }));
  check(jr.open && jr.cards === 12, 'the journal lists all twelve secrets', jr.cards + ' cards');
  check(jr.locked > 0, 'undiscovered secrets stay hidden', jr.locked + ' locked');
  await shot(page, '07-journal');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(200);
}

async function suiteCaves(page) {
  section('Caves & the brazier puzzle');
  await clearDialogs(page);
  await clearDialogs(page);
  await page.evaluate(() => {
    const g = window.ISL.game;
    g.debug.give('torch', 1);
    const L = g.world.loc('rock_hollow');
    g.debug.teleport(L.x, L.y);
  });
  await page.waitForTimeout(250);
  const p = await dbg(page, 'peekInteract');
  check(p && /rock hollow/i.test(p.label), 'the cave mouth offers entry', p && p.label);
  await dbg(page, 'interact');
  await page.waitForTimeout(900);
  let s = await state(page);
  check(s.map === 'rock_cave', 'entering moves you into the cave', s.map);
  const interior = await page.evaluate(() => {
    const g = window.ISL.game;
    const m = g.world.map();
    return { interior: m.interior, ambient: m.ambient, solid: g.world.solidAtPx(m, g.player.x, g.player.y) };
  });
  check(interior.interior && interior.ambient < 0.4, 'the cave is an interior and is dark', 'ambient ' + interior.ambient);
  check(!interior.solid, 'you arrive standing on cave floor, not inside rock');
  await shot(page, '08-cave');

  // Back out again.
  await page.evaluate(() => {
    const g = window.ISL.game;
    const po = g.world.map().portals.find(q => q.to === 'overworld');
    g.debug.teleport(po.x, po.y);
  });
  await page.waitForTimeout(200);
  await dbg(page, 'interact');
  await page.waitForTimeout(900);
  s = await state(page);
  check(s.map === 'overworld', 'you can get back out of the cave', s.map);

  // The brazier puzzle, wrong order first.
  const puz = await page.evaluate(async () => {
    const g = window.ISL.game;
    g.debug.setMap('deep_cave');
    const dcv = g.world.maps.deep_cave;
    const braz = dcv.props.filter(p => p.kind === 'brazier').sort((a, b) => a.index - b.index);
    const order = g.story.brazierOrder;
    // Deliberately wrong: light the last one in the sequence first.
    const wrongFirst = braz.find(b => b.index !== order[0]);
    const r1 = g.story.lightBrazier(wrongFirst);
    const afterWrong = dcv.props.filter(p => p.kind === 'brazier' && p.lit).length;
    // Now the correct sequence.
    let last = null;
    for (const idx of order) last = g.story.lightBrazier(braz.find(b => b.index === idx));
    return {
      wrongReset: !!r1.reset, afterWrong,
      solved: !!last.solved,
      doorOpen: g.story.sealedDoor.open,
      ledgerHidden: g.story.ledgerProp.hidden
    };
  });
  check(puz.wrongReset && puz.afterWrong === 0, 'lighting the braziers out of order resets them');
  check(puz.solved, 'the correct sequence solves the puzzle');
  check(puz.doorOpen && !puz.ledgerHidden, 'solving it opens the sealed door and reveals the ledger');

  const ledger = await page.evaluate(() => {
    const g = window.ISL.game;
    g.debug.teleport(g.story.ledgerProp.x, g.story.ledgerProp.y + 26);
    const before = g.story.secretCount();
    g.debug.interact();
    return { before, after: g.story.secretCount(), has: g.story.hasSecret('keeper_ledger') };
  });
  check(ledger.has && ledger.after === ledger.before + 1, "reading the ledger records the Keeper's Ledger secret");
  await clearDialogs(page);
  await page.evaluate(() => { window.ISL.game.debug.setMap('overworld'); });
  await page.waitForTimeout(200);
}

async function suiteCombat(page) {
  section('Wildlife & combat');
  const res = await page.evaluate(async () => {
    const g = window.ISL.game;
    const map = g.world.map();
    const a = g.wildlife.spawn('overworld', 'crab', g.player.x + 24, g.player.y);
    const hpBefore = a.hp;
    g.player.facing = 0;
    // Beat on it until it drops.
    for (let i = 0; i < 40 && !a.dead; i++) {
      g.wildlife.hurt(a, 10, g.player.x, g.player.y);
    }
    return { hpBefore, dead: a.dead };
  });
  check(res.dead, 'an animal can be killed', 'crab hp ' + res.hpBefore);
  await page.waitForTimeout(300);
  const meat = await inv(page, 'raw_meat');
  check(meat > 0, 'killing an animal drops loot', meat + ' raw meat');

  const hurt = await page.evaluate(async () => {
    const g = window.ISL.game;
    g.player.hp = 100; g.player.invuln = 0;
    const before = g.player.hp;
    g.player.damage(15, 'test');
    return { before, after: g.player.hp, invuln: g.player.invuln > 0 };
  });
  check(hurt.after === 85, 'the player takes damage', `${hurt.before} → ${hurt.after}`);
  check(hurt.invuln, 'damage grants brief invulnerability');

  const flee = await page.evaluate(() => {
    const g = window.ISL.game;
    const a = g.wildlife.spawn('overworld', 'bird', g.player.x + 40, g.player.y);
    a.stateT = 0;
    g.wildlife.update(0.016, g.player, g.world.map());
    const st = a.state;
    a.dead = true;
    return st;
  });
  check(flee === 'flee', 'skittish animals run from you', flee);
  await page.evaluate(() => { window.ISL.game.player.hp = 100; });
}

async function suiteSaveLoad(page) {
  section('Saving & loading');
  const saved = await page.evaluate(() => {
    const g = window.ISL.game;
    g.debug.give('ancient_crystal', 2);
    g.story.discover('wreck_log');
    g.player.x = g.world.loc('lake').x;
    g.player.y = g.world.loc('lake').y;
    const ok = g.save();
    return {
      ok,
      day: g.clock.day, hours: g.clock.hours,
      wood: g.player.inv.count('wood'),
      crystal: g.player.inv.count('ancient_crystal'),
      secrets: g.story.secretCount(),
      locations: g.world.locations.filter(L => L.found).length,
      structures: g.world.maps.overworld.structures.length,
      x: Math.round(g.player.x), y: Math.round(g.player.y),
      recipes: g.crafting.knownCount()
    };
  });
  check(saved.ok, 'the game writes a save');

  const peek = await page.evaluate(() => window.ISL.save.peek());
  check(peek && peek.day === saved.day, 'the save header reports the right day', 'day ' + (peek && peek.day));

  // Reload the page entirely, then Continue.
  await page.reload();
  await waitFor(page, () => window.ISL && window.ISL.game && window.ISL.game.running, 8000, 'reboot');
  const contEnabled = await page.evaluate(() => !document.getElementById('btn-continue').disabled);
  check(contEnabled, 'Continue is offered after a save exists');
  await page.click('[data-act=continue]');
  await waitFor(page, () => window.ISL.game.state === 'playing', 8000, 'load');
  await page.waitForTimeout(400);

  const loaded = await page.evaluate(() => {
    const g = window.ISL.game;
    return {
      day: g.clock.day,
      wood: g.player.inv.count('wood'),
      crystal: g.player.inv.count('ancient_crystal'),
      secrets: g.story.secretCount(),
      locations: g.world.locations.filter(L => L.found).length,
      structures: g.world.maps.overworld.structures.length,
      x: Math.round(g.player.x), y: Math.round(g.player.y),
      recipes: g.crafting.knownCount(),
      explored: g.world.maps.overworld.explored.reduce((a, b) => a + b, 0)
    };
  });
  check(loaded.day === saved.day, 'day survives the round trip', `${saved.day} → ${loaded.day}`);
  check(loaded.wood === saved.wood, 'inventory survives', `wood ${saved.wood} → ${loaded.wood}`);
  check(loaded.crystal === saved.crystal, 'quest items survive', `crystal ${loaded.crystal}`);
  check(loaded.secrets === saved.secrets, 'story progress survives', `${loaded.secrets} secrets`);
  check(loaded.locations === saved.locations, 'discovered locations survive', `${loaded.locations}/12`);
  check(loaded.structures === saved.structures, 'built structures survive', `${loaded.structures}`);
  check(Math.abs(loaded.x - saved.x) < 2 && Math.abs(loaded.y - saved.y) < 2, 'player position survives');
  check(loaded.recipes === saved.recipes, 'known recipes survive', `${loaded.recipes}`);
  check(loaded.explored > 0, 'the explored map survives', loaded.explored + ' tiles');

  const corrupt = await page.evaluate(() => {
    localStorage.setItem('thirtyDayIsland.save.v1', '{not json at all');
    const r = window.ISL.save.read();
    return r === null;
  });
  check(corrupt, 'a corrupt save is rejected rather than crashing');
}

/* ----------------------------------------------------- endings ---- */
async function endingRaft(page) {
  await startGame(page);
  await page.evaluate(() => {
    const g = window.ISL.game;
    const L = g.world.loc('shipwreck');
    g.debug.teleport(L.x, L.y);
    g.debug.place('raft', 0, 20);
    const r = g.camp.findAny('raft');
    g.debug.teleport(r.x, r.y + 30);
  });
  await page.waitForTimeout(300);
  const pr = await dbg(page, 'peekInteract');
  check(pr && /launch/i.test(pr.label), 'the finished raft offers to launch', pr && pr.label);
  await dbg(page, 'interact');
  await waitFor(page, () => !document.getElementById('dialog').classList.contains('hidden'), 5000, 'raft dialog');
  const dlgTitle = await page.evaluate(() => document.getElementById('dialog-title').textContent);
  check(/push off/i.test(dlgTitle), 'launching asks for confirmation first', dlgTitle);
  await page.click('#dialog-actions .btn:last-child');
  await waitFor(page, () => window.ISL.game.state === 'ending', 8000, 'raft ending');
  const s = await state(page);
  check(s.ending === 'raft', 'Ending 1 — raft escape fires', s.ending);
  const title = await page.evaluate(() => document.getElementById('ending-title').textContent);
  check(title === 'THE OPEN WATER', 'the raft ending shows its title', title);
  await shot(page, '09-ending-raft');
}

async function endingRescue(page) {
  await startGame(page);
  // Repair the radio through the real interaction, then light the pyre.
  await page.evaluate(() => {
    const g = window.ISL.game;
    g.debug.give('mechanical_part', 3);
    g.debug.give('signal_component', 2);
    g.debug.give('metal_scrap', 4);
    const r = g.camp.findAny('radio');
    // Stand on dry ground beside it.
    const map = g.world.map();
    let spot = null;
    for (let a = 0; a < 6.28 && !spot; a += 0.5) {
      for (let d = 26; d <= 40 && !spot; d += 6) {
        const x = r.x + Math.cos(a) * d, y = r.y + Math.sin(a) * d;
        const t = g.world.defAtPx(map, x, y);
        if (!t.solid && !t.wet) spot = { x, y };
      }
    }
    g.debug.teleport(spot ? spot.x : r.x, spot ? spot.y : r.y + 28);
  });
  await page.waitForTimeout(300);
  const rp = await dbg(page, 'peekInteract');
  check(rp && /repair/i.test(rp.label), 'with the parts in hand the radio can be repaired', rp && rp.label);
  await dbg(page, 'interact');
  await waitFor(page, () => window.ISL.game.camp.findAny('radio').repaired, 15000, 'radio repaired');
  check(true, 'the radio is repaired');
  await clearDialogs(page);

  const unlocked = await page.evaluate(() => window.ISL.game.crafting.isKnown('signal_fire'));
  check(unlocked, 'repairing the radio teaches the signal fire recipe');

  await page.evaluate(() => {
    const g = window.ISL.game;
    const L = g.world.loc('mountain');
    const map = g.world.map();
    // Somewhere on the summit that is clear of the note prop, so the
    // interaction we are testing is unambiguous.
    let spot = null;
    for (let r = 90; r <= 220 && !spot; r += 20) {
      for (let a = 0; a < 6.28 && !spot; a += 0.35) {
        const x = L.x + Math.cos(a) * r, y = L.y + Math.sin(a) * r;
        const t = g.world.defAtPx(map, x, y);
        if (t.solid || t.wet) continue;
        const clutter = map.props.concat(map.structures)
          .some(o => Math.hypot(o.x - x, o.y - y) < 130);
        if (!clutter) spot = { x, y };
      }
    }
    g.debug.teleport(spot.x, spot.y);
    g.debug.place('signal_fire', 0, -46);
    g.debug.give('wood', 30);
  });
  await clearDialogs(page);
  await page.waitForTimeout(300);
  const fuelPrompt = await dbg(page, 'peekInteract');
  check(fuelPrompt && /wood/i.test(fuelPrompt.label), 'an unlit signal fire asks for wood', fuelPrompt && fuelPrompt.label);
  await dbg(page, 'interact');       // add wood
  await page.waitForTimeout(300);
  const fuelled = await page.evaluate(() => window.ISL.game.camp.findAny('signal_fire').fuel);
  check(fuelled > 0, 'wood goes into the signal fire', fuelled.toFixed(1) + 'h of fuel');
  const lightPrompt = await dbg(page, 'peekInteract');
  check(lightPrompt && /light/i.test(lightPrompt.label), 'a fuelled signal fire can be lit', lightPrompt && lightPrompt.label);
  await dbg(page, 'interact');       // light it
  await waitFor(page, () => window.ISL.game.state === 'ending', 12000, 'rescue ending');
  const s = await state(page);
  check(s.ending === 'rescue', 'Ending 2 — radio rescue fires', s.ending);
  await shot(page, '10-ending-rescue');
}

async function endingMystery(page) {
  await startGame(page);
  const setup = await page.evaluate(() => {
    const g = window.ISL.game;
    g.debug.discoverAll();
    g.debug.give('ancient_crystal', 1);
    const ob = g.world.maps.overworld.props.find(p => p.kind === 'obelisk');
    g.debug.teleport(ob.x, ob.y + 44);
    return { secrets: g.story.secretCount() };
  });
  check(setup.secrets === 12, 'all twelve secrets can be collected', setup.secrets + '/12');
  await clearDialogs(page);
  await page.waitForTimeout(300);
  const op = await dbg(page, 'peekInteract');
  check(op && /crystal/i.test(op.label), 'the obelisk accepts the crystal', op && op.label);
  await dbg(page, 'interact');
  await waitFor(page, () => !document.getElementById('dialog').classList.contains('hidden'), 5000, 'obelisk dialog');
  await page.click('#dialog-actions .btn:last-child');
  await waitFor(page, () => window.ISL.game.state === 'ending', 12000, 'mystery ending');
  const s = await state(page);
  check(s.ending === 'mystery', 'Ending 3 — the island mystery fires with 9+ secrets', s.ending);
  const stats = await page.evaluate(() => document.getElementById('ending-stats').textContent);
  check(/12/.test(stats), 'the ending screen reports secrets found', stats.replace(/\s+/g, ' ').trim().slice(0, 90));
  await shot(page, '11-ending-mystery');
}

async function endingLights(page) {
  await startGame(page);
  await page.evaluate(() => {
    const g = window.ISL.game;
    g.story.discover('wreck_log');      // only one secret: not enough to understand
    g.debug.give('ancient_crystal', 1);
    const ob = g.world.maps.overworld.props.find(p => p.kind === 'obelisk');
    g.debug.teleport(ob.x, ob.y + 44);
  });
  await clearDialogs(page);
  await page.waitForTimeout(300);
  await dbg(page, 'interact');
  await waitFor(page, () => !document.getElementById('dialog').classList.contains('hidden'), 5000, 'obelisk dialog');
  await page.click('#dialog-actions .btn:last-child');
  await waitFor(page, () => window.ISL.game.state === 'ending', 12000, 'lights ending');
  const s = await state(page);
  check(s.ending === 'lights', 'Ending 4 — acting without understanding gives the dark ending', s.ending);
  await shot(page, '12-ending-lights');
}

async function endingSurvivedAndDeath(page) {
  section('Endings — day 30 and death');
  await startGame(page);
  await page.evaluate(() => { window.ISL.game.clock.day = 31; });
  await waitFor(page, () => window.ISL.game.state === 'ending', 8000, 'day 30 ending');
  let s = await state(page);
  check(s.ending === 'survived', 'running out of days gives a narrative ending, not "you lose"', s.ending);
  const txt = await page.evaluate(() => document.getElementById('ending-body').textContent);
  check(txt.length > 120 && !/you lose/i.test(txt), 'the day-30 ending is prose, not a fail screen');
  await shot(page, '13-ending-day30');

  await startGame(page);
  await page.evaluate(() => { window.ISL.game.player.hp = 0; window.ISL.game.player.dead = true; });
  await waitFor(page, () => window.ISL.game.state === 'ending', 8000, 'death ending');
  s = await state(page);
  check(s.ending === 'death', 'death produces its own ending', s.ending);
  const kicker = await page.evaluate(() => document.getElementById('ending-kicker').textContent);
  check(kicker === 'GAME OVER', 'death is labelled Game Over', kicker);
}

async function suiteRestart(page) {
  section('Restart & play again');
  const again = await page.evaluate(() => !!document.querySelector('#ending [data-act=again]'));
  check(again, 'the ending screen offers Play Again');
  await page.click('#ending [data-act=again]');
  await waitFor(page, () => window.ISL.game.state === 'playing', 10000, 'restart');
  await page.waitForTimeout(300);
  const s = await state(page);
  check(s.state === 'playing' && s.day === 1, 'Play Again starts a fresh run on day 1', 'day ' + s.day);
  check(s.hp === 100, 'the new run starts at full health');
  await clearDialogs(page);

  // Back to the title screen and start over from there.
  await page.evaluate(() => window.ISL.game.toTitle());
  await page.waitForTimeout(400);
  const t = await page.evaluate(() => ({
    state: window.ISL.game.state,
    titleShown: !document.getElementById('title').classList.contains('hidden')
  }));
  check(t.state === 'title' && t.titleShown, 'you can quit back to the title screen');
}

async function suiteEdgeCases(page) {
  section('Robustness');
  await startGame(page);

  const full = await page.evaluate(() => {
    const g = window.ISL.game;
    // Jam every slot with a non-stacking tool.
    for (let i = 0; i < 24; i++) g.player.inv.slots[i] = { id: 'stone_axe', qty: 1, dur: 10, maxDur: 140 };
    const leftover = g.player.inv.add('wood', 10);
    return { isFull: g.player.inv.isFull(), leftover, free: g.player.inv.freeSlots() };
  });
  check(full.isFull && full.leftover === 10, 'a full inventory refuses items and reports the overflow', 'left ' + full.leftover);

  const neg = await page.evaluate(() => {
    const g = window.ISL.game;
    g.player.inv.slots = new Array(24).fill(null);
    g.player.inv.add('wood', 5);
    g.player.inv.remove('wood', 99);
    g.player.inv.remove('stone', 5);
    const counts = g.player.inv.slots.filter(Boolean).map(s => s.qty);
    return { wood: g.player.inv.count('wood'), anyNegative: counts.some(q => q < 0) };
  });
  check(neg.wood === 0 && !neg.anyNegative, 'inventory counts never go negative');

  const nan = await page.evaluate(() => {
    const g = window.ISL.game;
    g.player.inv.add('wood', NaN);
    g.player.inv.add('wood', -5);
    return g.player.inv.count('wood');
  });
  check(nan === 0, 'nonsense quantities are ignored', 'count ' + nan);

  const stuck = await page.evaluate(() => {
    const g = window.ISL.game;
    // Drop the player into solid rock and confirm they can still move out.
    const map = g.world.map();
    g.player.x = 4; g.player.y = 4;
    for (let i = 0; i < 200; i++) window.ISL.movePlayer(g.player, g.world, map, 3, 3);
    return { x: g.player.x, y: g.player.y, inBounds: g.player.x > 0 && g.player.y > 0 };
  });
  check(stuck.inBounds, 'the player is always kept inside the map bounds');

  const paused = await page.evaluate(async () => {
    const g = window.ISL.game;
    g.debug.teleport(g.world.start.x, g.world.start.y);
    g.setPaused(true, 'test');
    const a = { day: g.clock.day, hours: g.clock.hours, hunger: g.player.hunger };
    await new Promise(r => setTimeout(r, 1200));
    const b = { day: g.clock.day, hours: g.clock.hours, hunger: g.player.hunger };
    g.setPaused(false, 'test');
    return { a, b };
  });
  check(paused.a.hours === paused.b.hours && paused.a.hunger === paused.b.hunger,
    'the world does not advance while paused');

  const escChain = await page.evaluate(async () => {
    const g = window.ISL.game;
    g.ui.openPanel('inventory');
    const opened = !!g.ui.panelOpen;
    g.ui.closePanel();
    return { opened, closed: !g.ui.panelOpen, paused: g.isPaused() };
  });
  check(escChain.opened && escChain.closed && !escChain.paused,
    'opening and closing a panel restores play');

  const cancel = await page.evaluate(() => {
    const g = window.ISL.game;
    g.player.inv.slots = new Array(24).fill(null);
    g.debug.give('wood', 10); g.debug.give('stone', 6);
    const before = g.player.inv.count('wood');
    g.crafting.begin(g.crafting.get('campfire'), g.player.inv, []);
    const during = g.player.inv.count('wood');
    g.crafting.cancel(g.player.inv);
    return { before, during, after: g.player.inv.count('wood') };
  });
  check(cancel.during < cancel.before && cancel.after === cancel.before,
    'cancelling a craft refunds the materials', `${cancel.before} → ${cancel.during} → ${cancel.after}`);
}

async function suiteWinnability(page) {
  section('Winnability audit');
  // The real question is not "does the ending fire" but "could a player
  // legitimately reach it". Count everything obtainable in a fresh world
  // and compare against what each escape route actually costs.
  const NEED = {
    wood: 25 + 15 + 3 + 3 + 2 + 1,   // raft, signal fire, axe, pick, shovel, torch
    fiber: 10 + 25 + 2 + 2 + 2 + 1,  // raft + 5 rope + tools
    stone: 8 + 2 + 3,                // signal fire + axe + pick
    metal_scrap: 4 + 2 + 1,          // raft + radio + shovel
    cloth: 3, resin: 2 + 1, flint: 1,
    mechanical_part: 3, signal_component: 2, ancient_crystal: 1
  };

  const seeds = [];
  for (let run = 0; run < 3; run++) {
    await startGame(page);
    const a = await page.evaluate(() => {
      const g = window.ISL.game, NODES = window.ISL.worldConst.NODES;
      const tot = {};
      const add = (id, n) => { tot[id] = (tot[id] || 0) + n; };
      for (const mid of Object.keys(g.world.maps)) {
        const m = g.world.maps[mid];
        for (const n of m.nodes) {
          const table = n.loot || NODES[n.type].yield;
          for (const row of table) add(row[0], (row[1] + row[2]) / 2);
        }
        for (const pr of m.props) for (const row of (pr.gives || [])) add(row[0], row[1]);
      }
      // Secrets reachable from fixed placements alone — no random events,
      // no radio. This is the floor for the hidden ending's 9-secret gate.
      const fixedSecrets = new Set();
      for (const mid of Object.keys(g.world.maps)) {
        for (const pr of g.world.maps[mid].props) if (pr.secret) fixedSecrets.add(pr.secret);
      }
      return { tot, seed: g.world.seed, fixedSecrets: [...fixedSecrets] };
    });
    seeds.push(a);
  }

  for (const key of Object.keys(NEED)) {
    const worst = Math.min(...seeds.map(s => s.tot[key] || 0));
    check(worst >= NEED[key], `enough ${key.replace(/_/g, ' ')} exists to finish the game`,
      `worst seed has ${worst.toFixed(1)}, needs ${NEED[key]}`);
  }

  const worstSecrets = Math.min(...seeds.map(s => s.fixedSecrets.length));
  check(worstSecrets >= 9, 'nine secrets are reachable without relying on random events',
    worstSecrets + ' from fixed placements');

  // And every location must be walkable from where the player wakes up.
  const reach = await page.evaluate(() => {
    const g = window.ISL.game, WC = window.ISL.worldConst;
    const map = g.world.maps.overworld;
    const st = { x: Math.floor(g.world.start.x / WC.TILE), y: Math.floor(g.world.start.y / WC.TILE) };
    const seen = window.ISL.worldGen.floodReach(map.tiles, st.x, st.y);
    return g.world.locations
      .filter(L => !seen[L.ty * map.w + L.tx])
      .map(L => L.id);
  });
  check(reach.length === 0, 'every location is reachable on foot from the start beach',
    reach.length ? 'unreachable: ' + reach.join(', ') : 'all 12 connected');
}

async function suiteSoak(page) {
  section('Long-run stability');
  await startGame(page, { dayLength: 'short', difficulty: 'survivor' });
  const soak = await page.evaluate(async () => {
    const g = window.ISL.game;
    const errs = [];
    const onErr = e => errs.push(String(e.message || e));
    window.addEventListener('error', onErr);

    let maxAnimals = 0, maxParticles = 0, days = 0, events = 0;
    g.bus.on('randomEvent', () => events++);

    // Drive a full 30-day arc without rendering: 90s days, 0.05s ticks.
    for (let i = 0; i < 58000; i++) {
      // Keep the castaway alive so the run does not simply end in death.
      if (g.player.hunger < 25) g.player.hunger = 95;
      if (g.player.thirst < 25) g.player.thirst = 95;
      if (g.player.hp < 40) g.player.hp = 100;
      if (g.ui.dialogOpen) g.ui.closeDialog();
      try { g.debug.forceUpdate(0.05); } catch (e) { errs.push('update: ' + e.message); break; }

      const m = g.world.map();
      maxAnimals = Math.max(maxAnimals, m.animals.length);
      maxParticles = Math.max(maxParticles, g.renderer.particles.list.length);
      if (g.state !== 'playing') break;
      if (i % 2000 === 0) {
        // Wander so the population manager and chunk cache get exercised.
        const a = Math.random() * 6.28;
        g.debug.teleport(
          Math.max(64, Math.min(g.world.maps.overworld.w * 32 - 64, g.player.x + Math.cos(a) * 900)),
          Math.max(64, Math.min(g.world.maps.overworld.h * 32 - 64, g.player.y + Math.sin(a) * 900)));
      }
    }
    days = g.clock.day;
    window.removeEventListener('error', onErr);
    return {
      errs, days, events, maxAnimals, maxParticles,
      state: g.state, ending: g.endingShown,
      totalAnimals: g.wildlife.animals.length,
      secrets: g.story.secretCount(),
      saveOk: g.state === 'playing' ? g.save() : true
    };
  });

  check(soak.errs.length === 0, 'no errors across a long unattended run', soak.errs.slice(0, 3).join(' | '));
  check(soak.days >= 29 || soak.state === 'ending', 'the simulation runs the whole 30-day arc',
    'day ' + soak.days + (soak.ending ? ' (' + soak.ending + ')' : ''));
  check(soak.state === 'ending' && soak.ending === 'survived',
    'surviving to day 30 without escaping ends the run properly',
    soak.state + (soak.ending ? ' / ' + soak.ending : ''));
  check(soak.events > 0, 'random events fire over a long run', soak.events + ' events');
  check(soak.maxAnimals < 120, 'the wildlife population stays bounded', 'peak ' + soak.maxAnimals);
  check(soak.maxParticles <= 460, 'particles stay capped', 'peak ' + soak.maxParticles);
  check(soak.saveOk, 'saving still works after a long run');

  const mem = await page.evaluate(() => {
    const g = window.ISL.game;
    let nodes = 0, props = 0;
    for (const k of Object.keys(g.world.maps)) {
      nodes += g.world.maps[k].nodes.length;
      props += g.world.maps[k].props.length;
    }
    return { nodes, props };
  });
  check(mem.nodes < 2600, 'node count does not grow without bound', mem.nodes + ' nodes');
  check(mem.props < 200, 'prop count does not grow without bound', mem.props + ' props');
}

async function suitePerformance(page) {
  section('Performance');
  await startGame(page);
  const fps = await page.evaluate(async () => {
    let frames = 0;
    const t0 = performance.now();
    return await new Promise(resolve => {
      function tick() {
        frames++;
        if (performance.now() - t0 > 2200) resolve(frames / ((performance.now() - t0) / 1000));
        else requestAnimationFrame(tick);
      }
      requestAnimationFrame(tick);
    });
  });
  check(fps > 25, 'renders at a playable frame rate', fps.toFixed(0) + ' fps (headless)');

  const genTime = await page.evaluate(() => {
    const t0 = performance.now();
    window.ISL.createWorld(12345);
    return performance.now() - t0;
  });
  check(genTime < 1500, 'world generation is fast', genTime.toFixed(0) + ' ms');
}

/* =================================================================
   Runner
   ================================================================= */
(async () => {
  const browser = await chromium.launch({ headless: !HEADED });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });

  const errors = [];
  page.on('pageerror', e => errors.push('PAGEERROR: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push('CONSOLE: ' + m.text()); });

  console.log(C.b('\n30-DAY ISLAND — automated playthrough'));
  console.log(C.d(PAGE_URL));

  try {
    await suiteBoot(page, errors);
    await suiteNewGame(page);
    await suiteMovement(page);
    await suiteGathering(page);
    await suiteInventoryUI(page);
    await suiteSurvival(page);
    await suiteWaterAndFire(page);
    await suiteCampUtilities(page);
    await suiteSleep(page);
    await suiteDayCycle(page);
    await suiteExploration(page);
    await suiteCaves(page);
    await suiteCombat(page);
    await suiteSaveLoad(page);

    section('Endings — the three escapes');
    await endingRaft(page);
    await endingRescue(page);
    await endingMystery(page);
    await endingLights(page);
    await endingSurvivedAndDeath(page);

    await suiteRestart(page);
    await suiteEdgeCases(page);
    await suiteWinnability(page);
    await suiteSoak(page);
    await suitePerformance(page);

    section('Console health');
    const real = errors.filter(e => !/favicon|ERR_FILE_NOT_FOUND/i.test(e));
    check(real.length === 0, 'no uncaught errors across the whole run',
      real.slice(0, 4).join(' | '));
  } catch (e) {
    fail('harness crashed', e.message);
    console.error(e);
  }

  await browser.close();

  console.log('\n' + C.b('────────────────────────────────'));
  console.log(`${C.g(passed + ' passed')}   ${failed ? C.r(failed + ' failed') : C.d('0 failed')}`);
  if (failures.length) {
    console.log('\n' + C.r('Failures:'));
    failures.forEach(f => console.log('  • ' + f));
  }
  console.log(C.d('screenshots → tests/screenshots/'));
  process.exit(failed ? 1 : 0);
})();
