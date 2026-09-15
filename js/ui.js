/* =============================================================
   30-DAY ISLAND — ui.js
   The DOM layer: HUD, panels, dialogs, title and ending screens.
   Canvas draws the island; everything the player reads is real
   HTML, which keeps it crisp, animatable and easy to restyle.
   ============================================================= */
(function (root) {
  'use strict';
  var ISL = root.ISL;
  var U = ISL.util;

  function $(id) { return document.getElementById(id); }
  function el(tag, cls, html) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (html !== undefined) e.innerHTML = html;
    return e;
  }
  function clear(node) { while (node.firstChild) node.removeChild(node.firstChild); }

  /** A small canvas with an item icon painted into it. */
  function mkIcon(id, size) {
    var c = document.createElement('canvas');
    var dpr = Math.min(root.devicePixelRatio || 1, 2);
    c.width = size * dpr; c.height = size * dpr;
    c.style.width = size + 'px'; c.style.height = size + 'px';
    var g = c.getContext('2d');
    g.scale(dpr, dpr);
    g.imageSmoothingEnabled = false;
    ISL.items.draw(g, id, 0, 0, size);
    return c;
  }

  ISL.createUI = function (game) {
    var UI = {
      panelOpen: null,
      dialogOpen: false,
      selectedSlot: -1,
      craftCat: 'tools',
      craftSel: null,
      openStore: null
    };

    var hud = $('hud');
    var statEls = {};
    ['hp', 'hunger', 'thirst', 'stamina'].forEach(function (k) {
      var row = hud.querySelector('[data-stat="' + k + '"]');
      statEls[k] = { row: row, fill: row.querySelector('.stat-fill'), val: row.querySelector('.stat-val') };
    });

    /* ================================================== HUD ======= */
    var lastLoc = null, locTimer = 0;

    UI.updateHUD = function (dt) {
      var p = game.player, c = game.clock;

      setStat('hp', p.hp, p.maxHp, 30);
      setStat('hunger', p.hunger, p.maxHunger, 25);
      setStat('thirst', p.thirst, p.maxThirst, 25);
      setStat('stamina', p.stamina, p.maxStamina, 20);

      var dayEl = $('day-counter');
      dayEl.innerHTML = 'DAY ' + c.day + ' <span class="dim">/ 30</span>';
      dayEl.className = 'day-counter' + (c.day >= 28 ? ' critical' : c.day >= 25 ? ' urgent' : '');
      $('clock').textContent = c.clockString();

      var w = c.weatherDef();
      var wEl = $('weather');
      wEl.querySelector('.w-glyph').textContent = w.glyph;
      wEl.querySelector('.w-label').textContent = w.label;

      // Effects
      var fx = $('effects');
      var want = [];
      if (p.hasEffect('sick')) want.push(['Sick', 'bad']);
      if (p.hasEffect('poisoned')) want.push(['Poisoned', 'bad']);
      if (p.hasEffect('bleeding')) want.push(['Bleeding', 'bad']);
      if (p.hasEffect('rested')) want.push(['Rested', 'good']);
      if (p.hasEffect('wellfed')) want.push(['Well Fed', 'good']);
      if (p.hunger <= 0) want.push(['Starving', 'bad']);
      if (p.thirst <= 0) want.push(['Dehydrated', 'bad']);
      var sig = want.map(function (x) { return x[0]; }).join('|');
      if (sig !== fx.dataset.sig) {
        fx.dataset.sig = sig;
        clear(fx);
        want.forEach(function (x) { fx.appendChild(el('span', 'effect-chip ' + x[1], x[0])); });
      }

      updateHotbar();
      updateLocationTag(dt);
      updateCraftProgress();
    };

    function setStat(key, v, max, lowAt) {
      var s = statEls[key];
      var pct = U.clamp01(v / max) * 100;
      s.fill.style.width = pct.toFixed(1) + '%';
      s.val.textContent = Math.max(0, Math.round(v));
      s.row.classList.toggle('low', v <= lowAt);
    }

    var hotbarSig = '';
    function updateHotbar() {
      var p = game.player;
      // Show every tool the player carries, in slot order.
      var tools = [];
      for (var i = 0; i < p.inv.slots.length && tools.length < 8; i++) {
        var s = p.inv.slots[i];
        if (!s) continue;
        var d = ISL.items.get(s.id);
        if (d && d.cat === 'tool') tools.push({ slot: i, item: s, def: d });
      }
      var sig = tools.map(function (t) {
        return t.slot + ':' + t.item.id + ':' + Math.round(t.item.dur || 0) + ':' + (t.slot === p.equipped ? 1 : 0);
      }).join(',');
      if (sig === hotbarSig) return;
      hotbarSig = sig;

      var bar = $('hotbar');
      clear(bar);
      tools.forEach(function (t, idx) {
        var slot = el('div', 'hot-slot' + (t.slot === game.player.equipped ? ' active' : ''));
        slot.appendChild(el('span', 'hot-key', String(idx + 1)));
        slot.appendChild(mkIcon(t.item.id, 30));
        if (t.item.maxDur) {
          var frac = U.clamp01(t.item.dur / t.item.maxDur);
          var bar2 = el('div', 'hot-dur');
          var fill = el('i');
          fill.style.width = (frac * 100) + '%';
          fill.className = frac < 0.2 ? 'crit' : frac < 0.45 ? 'warn' : '';
          bar2.appendChild(fill);
          slot.appendChild(bar2);
        }
        slot.title = t.def.name + (t.item.maxDur ? '  ·  Durability: ' + Math.round(100 * t.item.dur / t.item.maxDur) + '%' : '');
        bar.appendChild(slot);
      });
    }

    function updateLocationTag(dt) {
      var tag = $('location-tag');
      var here = game.currentLocation();
      var name = here ? here.name : null;
      if (name !== lastLoc) {
        lastLoc = name;
        locTimer = name ? 4.5 : 0;
        tag.textContent = name || '';
      }
      if (locTimer > 0) {
        locTimer -= dt || 0;
        tag.classList.add('show');
      } else {
        tag.classList.remove('show');
      }
    }

    function updateCraftProgress() {
      // One bar serves crafting and any timed action (fishing, sleeping,
      // repairing), so the player always sees the same feedback.
      var job = game.crafting.job;
      var busy = game.busy;
      var box = $('craft-progress');
      if (!job && !busy) { box.classList.add('hidden'); return; }
      box.classList.remove('hidden');
      var label = job ? 'Crafting ' + job.recipe.name : busy.label;
      var frac = job ? job.t / job.dur : busy.t / busy.dur;
      box.querySelector('.cp-label').textContent = label;
      box.querySelector('.cp-fill').style.width = U.clamp01(frac) * 100 + '%';
      box.querySelector('.cp-hint').textContent = job ? 'ESC to cancel' : '';
    }

    UI.showHUD = function (v) { hud.classList.toggle('hidden', !v); };

    /* ================================================ prompt ====== */
    var promptSig = '';
    UI.showPrompt = function (key, text, sub, blocked) {
      var sig = key + '|' + text + '|' + (sub || '') + '|' + (blocked ? 1 : 0);
      var node = $('prompt');
      if (sig !== promptSig) {
        promptSig = sig;
        node.innerHTML = '<b>' + key + '</b>' + text + (sub ? '<span class="sub">' + sub + '</span>' : '');
        node.className = 'prompt' + (blocked ? ' blocked' : '');
      }
      node.classList.remove('hidden');
    };
    UI.hidePrompt = function () {
      promptSig = '';
      $('prompt').classList.add('hidden');
    };

    /* ================================================= toasts ===== */
    UI.toast = function (text, kind) {
      var box = $('toasts');
      var t = el('div', 'toast' + (kind ? ' ' + kind : ''), text);
      box.appendChild(t);
      // Never let toasts stack off the screen.
      while (box.children.length > 5) box.removeChild(box.firstChild);
      setTimeout(function () {
        t.classList.add('out');
        setTimeout(function () { if (t.parentNode) t.parentNode.removeChild(t); }, 400);
      }, kind === 'secret' ? 5200 : 3200);
    };

    UI.objective = function (kicker, text) {
      var o = $('objective');
      o.innerHTML = '<h4>' + kicker + '</h4><p>' + text + '</p>';
      o.classList.remove('hidden', 'show');
      void o.offsetWidth;            // restart the animation
      o.classList.add('show');
      setTimeout(function () { o.classList.add('hidden'); }, 4400);
    };

    /* ================================================= dialog ===== */
    /**
     * Story text box. `actions` is a list of {label, detail, fn}; with
     * none supplied a single Close button is added, so a dialog can
     * never trap the player.
     */
    UI.dialog = function (opts) {
      UI.dialogOpen = true;
      game.setPaused(true, 'dialog');
      var box = $('dialog');
      $('dialog-kicker').textContent = opts.kicker || '';
      $('dialog-title').textContent = opts.title || '';
      var body = $('dialog-body');
      clear(body);
      (opts.lines || []).forEach(function (line) {
        var isQuote = /^["“]/.test(line);
        body.appendChild(el('p', isQuote ? 'quote' : '', line));
      });
      var acts = $('dialog-actions');
      clear(acts);
      var list = opts.actions && opts.actions.length ? opts.actions : [{ label: 'Close' }];
      list.forEach(function (a) {
        var b = el('button', 'btn' + (a.primary ? ' primary' : ''), a.label + (a.detail ? '<i>' + a.detail + '</i>' : ''));
        b.onclick = function () {
          ISL.audio.play('click');
          UI.closeDialog();
          if (a.fn) a.fn();
        };
        acts.appendChild(b);
      });
      box.classList.remove('hidden');
    };

    UI.closeDialog = function () {
      UI.dialogOpen = false;
      $('dialog').classList.add('hidden');
      game.setPaused(false, 'dialog');
    };

    /* ================================================= panels ===== */
    var panel = $('panel');
    var panelBody = $('panel-body');

    UI.openPanel = function (kind, arg) {
      if (UI.panelOpen === kind && kind !== 'storage') { UI.closePanel(); return; }
      UI.panelOpen = kind;
      UI.openStore = (kind === 'storage') ? arg : null;
      panel.classList.remove('hidden');
      game.setPaused(true, 'panel');
      ISL.input.flush();
      renderPanel();
    };

    UI.closePanel = function () {
      if (!UI.panelOpen) return;
      UI.panelOpen = null;
      UI.openStore = null;
      panel.classList.add('hidden');
      game.setPaused(false, 'panel');
    };

    UI.refreshPanel = function () { if (UI.panelOpen) renderPanel(); };

    function renderPanel() {
      var titles = {
        inventory: 'Inventory', craft: 'Crafting', map: 'Map',
        journal: 'Journal', pause: 'Paused', how: 'How to Play',
        storage: 'Storage'
      };
      $('panel-title').textContent = titles[UI.panelOpen] || '';
      clear(panelBody);
      var fn = PANELS[UI.panelOpen];
      if (fn) fn(panelBody);
    }

    var PANELS = {};

    /* ------------------------------------------------- inventory -- */
    PANELS.inventory = function (body) {
      var inv = game.player.inv;
      var layout = el('div', 'inv-layout');
      var left = el('div');
      var used = inv.size - inv.freeSlots();
      var cap = el('div', 'inv-cap' + (inv.isFull() ? ' full' : ''),
        inv.isFull() ? 'Inventory full.' : used + ' / ' + inv.size + ' slots used');
      left.appendChild(cap);
      left.appendChild(buildGrid(inv, 'player'));
      layout.appendChild(left);
      layout.appendChild(buildDetail(inv, 'player'));
      body.appendChild(layout);
    };

    function buildGrid(inv, owner) {
      var grid = el('div', 'inv-grid');
      for (var i = 0; i < inv.size; i++) {
        (function (i) {
          var s = inv.slots[i];
          var slot = el('div', 'inv-slot' + (s ? '' : ' empty') +
            (UI.selectedSlot === i && UI.selectedOwner === owner ? ' sel' : ''));
          if (s) {
            slot.appendChild(mkIcon(s.id, 34));
            if (s.qty > 1) slot.appendChild(el('span', 'inv-qty', String(s.qty)));
            if (s.maxDur) {
              var frac = U.clamp01(s.dur / s.maxDur);
              var d = el('div', 'inv-dur');
              var f = el('i');
              f.style.width = (frac * 100) + '%';
              f.className = frac < 0.2 ? 'crit' : frac < 0.45 ? 'warn' : '';
              d.appendChild(f);
              slot.appendChild(d);
            }
            slot.title = ISL.items.name(s.id);
            slot.onclick = function () {
              ISL.audio.play('hover');
              UI.selectedSlot = i; UI.selectedOwner = owner;
              renderPanel();
            };
            // Double-click moves an item between player and chest.
            slot.ondblclick = function () {
              if (UI.panelOpen === 'storage') transfer(owner, i);
            };
          }
          grid.appendChild(slot);
        })(i);
      }
      return grid;
    }

    function buildDetail(inv, owner) {
      var box = el('div', 'inv-detail');
      var s = (UI.selectedOwner === owner) ? inv.slots[UI.selectedSlot] : null;
      if (!s) {
        box.appendChild(el('div', 'inv-empty-note', 'Select an item to inspect it.'));
        return box;
      }
      var d = ISL.items.get(s.id) || { name: s.id, desc: '', cat: '' };
      var iconWrap = el('div', 'd-icon');
      iconWrap.appendChild(mkIcon(s.id, 52));
      box.appendChild(iconWrap);
      box.appendChild(el('div', 'd-cat', d.cat || 'item'));
      box.appendChild(el('h3', '', d.name + (s.qty > 1 ? '  ×' + s.qty : '')));
      box.appendChild(el('p', '', d.desc || ''));

      var stats = el('div', 'd-stats');
      if (d.hunger) stats.appendChild(el('span', '', 'Hunger <b>+' + d.hunger + '</b>'));
      if (d.thirst) stats.appendChild(el('span', '', 'Thirst <b>+' + d.thirst + '</b>'));
      if (d.health) stats.appendChild(el('span', '', 'Health <b>+' + d.health + '</b>'));
      if (d.raw) stats.appendChild(el('span', '', 'Raw — may make you ill'));
      if (d.power) stats.appendChild(el('span', '', 'Power <b>' + d.power + '</b>'));
      if (s.maxDur) stats.appendChild(el('span', '', 'Durability <b>' + Math.round(100 * s.dur / s.maxDur) + '%</b>'));
      if (stats.children.length) box.appendChild(stats);

      var actions = el('div', 'inv-actions');
      if (ISL.items.isEdible(s.id)) {
        var eat = el('button', 'btn primary', d.cat === 'drink' ? 'Drink' : d.cat === 'medicine' ? 'Use' : 'Eat');
        eat.onclick = function () { game.consumeSlot(UI.selectedSlot); renderPanel(); };
        actions.appendChild(eat);
      }
      if (d.cat === 'tool') {
        var eq = el('button', 'btn' + (game.player.equipped === UI.selectedSlot ? '' : ' primary'),
          game.player.equipped === UI.selectedSlot ? 'Unequip' : 'Equip');
        eq.onclick = function () {
          game.equipSlot(game.player.equipped === UI.selectedSlot ? -1 : UI.selectedSlot);
          renderPanel();
        };
        actions.appendChild(eq);
      }
      if (UI.panelOpen === 'storage') {
        var mv = el('button', 'btn', owner === 'player' ? 'Store →' : '← Take');
        mv.onclick = function () { transfer(owner, UI.selectedSlot); };
        actions.appendChild(mv);
      }
      var drop = el('button', 'btn danger', 'Drop');
      drop.onclick = function () {
        game.dropSlot(UI.selectedSlot, owner);
        UI.selectedSlot = -1;
        renderPanel();
      };
      actions.appendChild(drop);
      box.appendChild(actions);
      return box;
    }

    /* --------------------------------------------------- storage -- */
    PANELS.storage = function (body) {
      var st = UI.openStore;
      if (!st || !st.store) { body.appendChild(el('p', '', 'Nothing here.')); return; }
      var layout = el('div', 'store-layout');
      var a = el('div', 'store-col');
      a.appendChild(el('h3', '', 'You'));
      a.appendChild(buildGrid(game.player.inv, 'player'));
      var b = el('div', 'store-col');
      b.appendChild(el('h3', '', 'Chest (' + (st.store.size - st.store.freeSlots()) + '/' + st.store.size + ')'));
      b.appendChild(buildGrid(st.store, 'chest'));
      layout.appendChild(a); layout.appendChild(b);
      body.appendChild(layout);
      body.appendChild(el('p', 'map-note', 'Click a slot to select it, or double-click to move it across.'));
      var detailWrap = el('div', 'inv-layout');
      detailWrap.style.marginTop = '16px';
      detailWrap.style.gridTemplateColumns = '1fr';
      detailWrap.appendChild(buildDetail(UI.selectedOwner === 'chest' ? st.store : game.player.inv, UI.selectedOwner || 'player'));
      body.appendChild(detailWrap);
    };

    function transfer(owner, index) {
      var st = UI.openStore;
      if (!st || !st.store) return;
      var from = owner === 'player' ? game.player.inv : st.store;
      var to = owner === 'player' ? st.store : game.player.inv;
      var s = from.slots[index];
      if (!s) return;
      var left = to.add(s.id, s.qty);
      var moved = s.qty - left;
      if (moved <= 0) { UI.toast('No room.', 'warn'); ISL.audio.play('error'); return; }
      // Preserve a tool's durability across the move.
      if (s.maxDur) {
        var dest = to.slots.slice().reverse().find(function (q) { return q && q.id === s.id && q.maxDur; });
        if (dest) { dest.dur = s.dur; dest.maxDur = s.maxDur; }
      }
      from.removeSlot(index, moved);
      if (owner === 'player' && game.player.equipped === index) game.equipSlot(-1);
      ISL.audio.play('pickup');
      UI.selectedSlot = -1;
      renderPanel();
    }

    /* -------------------------------------------------- crafting -- */
    PANELS.craft = function (body) {
      var cr = game.crafting;
      var inv = game.player.inv;
      var stations = game.currentStations();

      var layout = el('div', 'craft-layout');

      // Categories
      var cats = el('div', 'craft-cats');
      cr.cats.forEach(function (c) {
        var known = cr.recipes.filter(function (r) { return r.cat === c.id && cr.isKnown(r.id); }).length;
        var total = cr.recipes.filter(function (r) { return r.cat === c.id; }).length;
        var b = el('button', 'cat-btn' + (UI.craftCat === c.id ? ' sel' : ''),
          c.label + '<span class="n">' + known + '/' + total + '</span>');
        b.onclick = function () {
          ISL.audio.play('hover');
          UI.craftCat = c.id; UI.craftSel = null; renderPanel();
        };
        cats.appendChild(b);
      });
      layout.appendChild(cats);

      // Recipe list
      var list = el('div', 'recipe-list');
      var inCat = cr.recipes.filter(function (r) { return r.cat === UI.craftCat; });
      var knownInCat = inCat.filter(function (r) { return cr.isKnown(r.id); });
      knownInCat.forEach(function (r) {
        var chk = cr.canCraft(r, inv, stations);
        var row = el('div', 'recipe-row' + (chk.ok ? '' : ' cant') + (UI.craftSel === r.id ? ' sel' : ''));
        row.appendChild(mkIcon(r.out.item || structIcon(r.out.structure), 28));
        var txt = el('div');
        txt.appendChild(el('div', 'rr-name', r.name));
        txt.appendChild(el('div', 'rr-cost', r.cost.map(function (c) {
          var have = inv.count(c[0]);
          var s = c[1] + ' ' + ISL.items.name(c[0]);
          return have >= c[1] ? s : '<span class="miss">' + s + '</span>';
        }).join('  ·  ')));
        row.appendChild(txt);
        row.onclick = function () {
          ISL.audio.play('hover');
          UI.craftSel = r.id; renderPanel();
        };
        list.appendChild(row);
      });
      var hidden = inCat.length - knownInCat.length;
      if (hidden > 0) {
        list.appendChild(el('div', 'recipe-locked',
          hidden + ' more ' + (hidden === 1 ? 'recipe' : 'recipes') + ' you have not worked out yet.'));
      }
      if (!knownInCat.length && !hidden) list.appendChild(el('div', 'recipe-locked', 'Nothing here.'));
      layout.appendChild(list);

      // Detail
      var det = el('div', 'craft-detail');
      var sel = UI.craftSel ? cr.get(UI.craftSel) : null;
      if (!sel || !cr.isKnown(sel.id)) {
        det.appendChild(el('div', 'inv-empty-note', 'Select a recipe.'));
      } else {
        det.appendChild(el('h3', '', sel.name));
        det.appendChild(el('p', '', sel.desc || ''));
        var costs = el('div', 'cost-list');
        cr.costStatus(sel, inv).forEach(function (c) {
          var row = el('div', 'cost-row' + (c.ok ? '' : ' miss'));
          row.appendChild(mkIcon(c.id, 20));
          row.appendChild(el('span', 'c-name', ISL.items.name(c.id)));
          row.appendChild(el('span', 'c-have', c.have + ' / ' + c.need));
          costs.appendChild(row);
        });
        det.appendChild(costs);
        if (sel.needs.length) {
          det.appendChild(el('div', 'craft-warn',
            'Requires: ' + sel.needs.join(', ') + (stations.indexOf('fire') >= 0 ? ' ✓' : ' — none nearby')));
        }
        if (sel.out.structure) {
          det.appendChild(el('div', 'craft-warn', 'Builds a structure — you will place it in the world.'));
        }
        var chk = cr.canCraft(sel, inv, stations);
        var btn = el('button', 'btn primary', sel.out.structure ? 'BUILD' : 'CRAFT');
        btn.disabled = !chk.ok || !!cr.job;
        if (!chk.ok) btn.title = chk.reason;
        btn.onclick = function () { game.startCraft(sel); };
        det.appendChild(btn);
        if (!chk.ok) det.appendChild(el('div', 'craft-warn', chk.reason));
      }
      layout.appendChild(det);
      body.appendChild(layout);
    };

    function structIcon(structId) {
      var m = {
        campfire: 'wood', shelter: 'leaf', storage_chest: 'wood',
        water_collector: 'water_clean', water_filter: 'charcoal',
        cooking_station: 'cooked_meat', signal_fire: 'torch', raft: 'raft_plan'
      };
      return m[structId] || 'wood';
    }

    /* ------------------------------------------------------- map -- */
    PANELS.map = function (body) {
      var wrap = el('div', 'map-wrap');
      var cv = el('canvas');
      cv.id = 'map-canvas';
      var W = ISL.worldConst.WW, H = ISL.worldConst.WH;
      var scale = 4;
      cv.width = W * scale; cv.height = H * scale;
      wrap.appendChild(cv);
      body.appendChild(wrap);
      drawMap(cv, scale);

      var legend = el('div', 'map-legend');
      game.world.locations.forEach(function (L) {
        legend.appendChild(el('span', 'legend-item ' + (L.found ? 'found' : 'unfound'),
          L.found ? L.glyph + ' ' + L.name.toUpperCase() : '· ? ? ?'));
      });
      wrap.appendChild(legend);

      var explored = countExplored();
      wrap.appendChild(el('div', 'map-note',
        'Charted: ' + explored + '% of the island  ·  ' +
        game.world.locations.filter(function (L) { return L.found; }).length +
        ' / ' + game.world.locations.length + ' locations found'));
    };

    function countExplored() {
      var map = game.world.maps.overworld;
      var land = 0, seen = 0;
      for (var i = 0; i < map.tiles.length; i++) {
        var def = ISL.worldConst.TILEDEF[map.tiles[i]];
        if (def.biome === 'ocean') continue;
        land++;
        if (map.explored[i]) seen++;
      }
      return land ? Math.round(100 * seen / land) : 0;
    }

    function drawMap(cv, scale) {
      var g = cv.getContext('2d');
      var map = game.world.maps.overworld;
      var W = map.w, H = map.h;
      var TD = ISL.worldConst.TILEDEF;

      g.fillStyle = '#06121c';
      g.fillRect(0, 0, cv.width, cv.height);

      for (var y = 0; y < H; y++) {
        for (var x = 0; x < W; x++) {
          var i = y * W + x;
          if (!map.explored[i]) continue;
          var def = TD[map.tiles[i]];
          var c = def.base;
          g.fillStyle = 'rgb(' + (c[0] | 0) + ',' + (c[1] | 0) + ',' + (c[2] | 0) + ')';
          g.fillRect(x * scale, y * scale, scale, scale);
        }
      }

      // Soften the fog edge so the chart looks drawn, not diffed.
      g.globalCompositeOperation = 'source-over';
      for (var y2 = 0; y2 < H; y2++) {
        for (var x2 = 0; x2 < W; x2++) {
          var j = y2 * W + x2;
          if (map.explored[j]) continue;
          var nearSeen = false;
          for (var d = 0; d < 4 && !nearSeen; d++) {
            var nx = x2 + (d === 0 ? 1 : d === 1 ? -1 : 0);
            var ny = y2 + (d === 2 ? 1 : d === 3 ? -1 : 0);
            if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
            if (map.explored[ny * W + nx]) nearSeen = true;
          }
          if (nearSeen) {
            g.fillStyle = 'rgba(30,48,64,0.55)';
            g.fillRect(x2 * scale, y2 * scale, scale, scale);
          }
        }
      }

      // Locations
      game.world.locations.forEach(function (L) {
        if (!L.found) return;
        var mx = L.tx * scale, my = L.ty * scale;
        g.fillStyle = 'rgba(10,14,18,0.78)';
        g.beginPath(); g.arc(mx, my, 11, 0, U.TAU); g.fill();
        g.strokeStyle = '#e0a04a'; g.lineWidth = 1.6; g.stroke();
        g.font = '13px "Segoe UI", system-ui, sans-serif';
        g.textAlign = 'center'; g.textBaseline = 'middle';
        g.fillStyle = '#fff';
        g.fillText(L.glyph, mx, my + 1);
      });

      // Camp structures the player built
      map.structures.forEach(function (s) {
        var mx = (s.x / ISL.worldConst.TILE) * scale, my = (s.y / ISL.worldConst.TILE) * scale;
        g.fillStyle = s.structureId === 'raft' ? '#7ce6d6' : '#c3b070';
        g.fillRect(mx - 2, my - 2, 4, 4);
      });

      // You
      var p = game.player;
      var px = (p.x / ISL.worldConst.TILE) * scale, py = (p.y / ISL.worldConst.TILE) * scale;
      if (game.world.cur === 'overworld') {
        g.fillStyle = '#ffffff';
        g.beginPath(); g.arc(px, py, 4.5, 0, U.TAU); g.fill();
        g.strokeStyle = '#1a2028'; g.lineWidth = 2; g.stroke();
      }
    }

    /* --------------------------------------------------- journal -- */
    PANELS.journal = function (body) {
      var st = game.story;
      var found = st.secretCount(), total = st.totalSecrets;
      var prog = el('div', 'jr-progress');
      prog.appendChild(el('span', '', 'Secrets ' + found + ' / ' + total));
      var bar = el('div', 'jr-bar');
      var fill = el('i');
      fill.style.width = (100 * found / total) + '%';
      bar.appendChild(fill);
      prog.appendChild(bar);
      prog.appendChild(el('span', '', found >= 9 ? 'Enough to act on.' : (9 - found) + ' more to understand it'));
      body.appendChild(prog);

      var grid = el('div', 'journal-grid');
      ISL.SECRETS.forEach(function (s) {
        var has = st.hasSecret(s.id);
        var card = el('div', 'jr-card' + (has ? '' : ' locked'));
        card.appendChild(el('div', 'jr-where', has ? s.where : 'Undiscovered'));
        card.appendChild(el('h4', '', has ? s.title : '— — —'));
        if (has) {
          card.onclick = function () {
            UI.dialog({ kicker: s.where, title: s.title, lines: s.text });
          };
        }
        grid.appendChild(card);
      });
      body.appendChild(grid);
    };

    /* ----------------------------------------------------- pause -- */
    PANELS.pause = function (body) {
      var c = game.clock;
      body.appendChild(el('div', 'pause-info',
        'Day ' + c.day + ' of 30 · ' + c.clockString() + '<br>' +
        c.difficulty.label + ' · ' + c.dayLength.label + ' days<br>' +
        game.story.secretCount() + ' / ' + game.story.totalSecrets + ' secrets found'));
      var menu = el('div', 'pause-menu');

      var resume = el('button', 'btn primary', 'RESUME');
      resume.onclick = function () { UI.closePanel(); };
      menu.appendChild(resume);

      var save = el('button', 'btn', 'SAVE GAME');
      save.onclick = function () {
        var ok = game.save();
        UI.toast(ok ? 'Game saved.' : 'Could not save.', ok ? 'good' : 'bad');
      };
      menu.appendChild(save);

      var how = el('button', 'btn', 'HOW TO PLAY');
      how.onclick = function () { UI.openPanel('how'); };
      menu.appendChild(how);

      var mute = el('button', 'btn', ISL.audio.muted ? 'UNMUTE SOUND' : 'MUTE SOUND');
      mute.onclick = function () { game.toggleMute(); renderPanel(); };
      menu.appendChild(mute);

      var quit = el('button', 'btn danger', 'SAVE & QUIT TO TITLE');
      quit.onclick = function () {
        game.save();
        UI.closePanel();
        game.toTitle();
      };
      menu.appendChild(quit);

      body.appendChild(menu);
    };

    /* ----------------------------------------------- how to play -- */
    function howCol(title, items) {
      return '<div class="how-col"><h4>' + title + '</h4><ul>' +
        items.map(function (i) { return '<li>' + i + '</li>'; }).join('') +
        '</ul></div>';
    }

    PANELS.how = function (body) {
      body.innerHTML = '<div class="how-grid">' +
        howCol('Controls', [
          '<span class="keycap">W</span><span class="keycap">A</span><span class="keycap">S</span><span class="keycap">D</span> or arrow keys — move',
          '<span class="keycap">Shift</span> — sprint, at the cost of stamina',
          '<span class="keycap">E</span> — interact with whatever is nearest',
          '<span class="keycap">Click</span> — swing the tool you are holding',
          '<span class="keycap">1</span> – <span class="keycap">8</span> — equip a tool',
          '<span class="keycap">I</span> inventory · <span class="keycap">C</span> craft · <span class="keycap">M</span> map · <span class="keycap">J</span> journal',
          '<span class="keycap">N</span> mute · <span class="keycap">Esc</span> pause'
        ]) +
        howCol('Staying Alive', [
          '<b>Thirst</b> falls faster than hunger. Find fresh water on day one.',
          'River and lake water is <b>murky</b> — boil it on a fire, or build a filter.',
          'Raw food can make you ill. Cooking is worth the wood.',
          'Running on empty cripples how fast stamina comes back.',
          'Sleeping in a <b>shelter</b> restores health and skips the night.',
          'The right tool gathers several times as much from the same resource.'
        ]) +
        howCol('Getting Off the Island', [
          'A <b>raft</b> is the straightforward way out — mostly wood, rope and salvaged metal.',
          'A repaired <b>radio</b> and a lit <b>signal fire</b> together bring a ship.',
          'There is a third way out. The island will not offer it; you have to piece it together.',
          'Read everything you find. The <b>journal</b> keeps what you have learned.',
          'You have 30 days, and the last week is considerably worse than the first.'
        ]) +
        '</div>';
    };

    /* ================================================== endings === */
    UI.showEnding = function (ending, stats) {
      var scr = $('ending');
      scr.className = 'ending-screen tone-' + (ending.tone || 'neutral');
      $('ending-kicker').textContent = ending.kind === 'death' ? 'GAME OVER' : 'ENDING';
      $('ending-title').textContent = ending.title;
      var body = $('ending-body');
      clear(body);
      var step = 0.55;
      ending.lines.forEach(function (line, i) {
        var p = el('p', '', line);
        p.style.animationDelay = (0.3 + i * step) + 's';
        body.appendChild(p);
      });
      var box = $('ending-stats');
      clear(box);
      [
        ['Days Survived', stats.days],
        ['Secrets Found', stats.secrets + ' / ' + stats.totalSecrets],
        ['Locations', stats.locations + ' / ' + stats.totalLocations],
        ['Island Charted', stats.explored + '%'],
        ['Items Crafted', stats.crafted]
      ].forEach(function (row) {
        var it = el('div', 'es-item');
        it.appendChild(el('div', 'v', String(row[1])));
        it.appendChild(el('div', 'k', row[0]));
        box.appendChild(it);
      });
      // Stats, then the buttons, after the prose has had its moment.
      var after = 0.3 + ending.lines.length * step;
      box.style.animationDelay = after + 's';
      var actions = scr.querySelector('.ending-actions');
      actions.style.animationDelay = (after + 0.35) + 's';

      var hint = scr.querySelector('.skip-hint');
      if (!hint) {
        hint = el('div', 'skip-hint', 'Click to show everything');
        scr.querySelector('.ending-inner').appendChild(hint);
      }
      scr.classList.remove('hidden');

      // Nobody should have to sit through the reveal twice.
      var reveal = function (e) {
        if (e && e.target.closest('[data-act]')) return;
        scr.classList.add('revealed');
      };
      scr.removeEventListener('click', scr.__reveal || reveal);
      scr.__reveal = reveal;
      scr.addEventListener('click', reveal);
    };
    UI.hideEnding = function () {
      var scr = $('ending');
      scr.classList.add('hidden');
      scr.classList.remove('revealed');
    };

    /* ==================================================== fade ==== */
    UI.fade = function (on, instant) {
      var f = $('fade');
      f.classList.toggle('instant', !!instant);
      if (instant) void f.offsetWidth;
      f.classList.toggle('on', !!on);
    };

    /* ============================================== wiring ======== */
    $('panel-close').onclick = function () { ISL.audio.play('back'); UI.closePanel(); };
    panel.addEventListener('mousedown', function (e) {
      if (e.target === panel) UI.closePanel();
    });
    $('mute-btn').onclick = function () { game.toggleMute(); };
    UI.setMuteIcon = function (muted) { $('mute-btn').textContent = muted ? '🔇' : '🔊'; };

    return UI;
  };

  ISL.uiHelpers = { mkIcon: mkIcon, el: el, $: $, clear: clear };

})(window);
