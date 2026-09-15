# 30-Day Island

A complete 2D survival/adventure game that runs entirely in the browser.
You wake on a beach with a wrecked boat and thirty days to find a way off.

**No build step, no dependencies, no backend.** Open `index.html` and play.

```
git clone https://github.com/freddiewilson100-ui/Island-Game.git
cd Island-Game
open index.html          # macOS · or just double-click the file
```

Works from `file://` in any modern desktop browser. If you'd rather serve it:
`python3 -m http.server` then visit `http://localhost:8000`.

---

## The game

You have thirty in-game days, four needs that fall at different rates, and an
island that does not explain itself. There are **four ways the story can end**,
and which one you get depends on what you went looking for.

| | Escape | What it takes |
|---|---|---|
| 1 | **The Open Water** | Build a raft. The straightforward way out. |
| 2 | **Contact** | Repair the survivor's radio, then light a signal fire big enough to steer for. |
| 3 | **The Seventh Stone** | Work out what the island is actually for. Needs 9 of the 12 secrets, and a crystal from the deep cave. |
| 4 | **Don't Trust the Lights** | Do what ending 3 does, without having understood it first. |

Plus a narrative ending if day 30 arrives and you're still here, and another if
you don't make it that far. Neither is a "YOU LOSE" screen.

### Controls

| Key | Action |
|---|---|
| `W` `A` `S` `D` / arrows | Move |
| `Shift` | Sprint (costs stamina) |
| `E` | Interact with whatever is nearest |
| Left click | Swing the tool you're holding |
| `1`–`8` | Equip a tool |
| `I` `C` `M` `J` | Inventory · Craft · Map · Journal |
| `N` | Mute |
| `Esc` | Pause, or back out of whatever's open |

### Setting the pace

The title screen exposes **day length** and **difficulty** independently, so a
run can be long and gentle or short and vicious without one implying the other:

- **Day length** — Short (90s/day, ~45 min run) · Normal (150s, ~75 min) · Long (240s, ~2 hr)
- **Difficulty** — Relaxed · Survivor · Castaway (scales need decay, damage, night danger, tool wear)

---

## What's in it

**The island** is a fixed 150×150-tile landmass — the same shape every run, so
it becomes learnable — carrying twelve named locations across beach, forest,
deep jungle, rocky flats, a lake and river, a mountain, standing stones, an
abandoned camp and a hidden northern beach, plus two hand-built cave interiors.

**What lives on it is not fixed.** Resource placement, animals, weather and
random events are driven by a per-run seed. Every item an ending depends on is
placed deliberately rather than randomly, and a connectivity pass after
generation guarantees you can walk to all twelve locations from the beach you
wake up on — so a run can never generate itself into an unwinnable state.

**Survival** runs on health, hunger, thirst and stamina. Thirst falls fastest;
fresh water is murky until you boil or filter it; raw food is a gamble. Running
on empty doesn't kill you quickly — it strangles your stamina recovery, which is
worse. Sleeping in a shelter skips the night and restores some, not all, of what
you've spent.

**Tools change what the world offers you.** A tree without an axe is bark to
strip; with one it's timber. Rock needs a pickaxe, buried caches need a shovel,
the dark needs a torch. Tools wear out.

**Crafting starts nearly empty.** You know three recipes. The rest arrive
through play — picking up an unfamiliar material, reaching somewhere new,
reading someone else's notes — so the crafting screen doubles as a record of
what you've worked out.

**The story is told by the place, not at you.** Twelve secrets, found in
fragments: a logbook, a pinned page, markings on a cave wall, a grave with no
name, a ledger of forty-one entries. Nothing states the truth outright. Nine of
the twelve are reachable from fixed placements alone; the last two reward being
somewhere specific at a particular hour.

**Light and weather carry the tone.** Daytime on the coast is saturated and
tropical. Push into the canopy and it desaturates and closes in. After dark the
whole palette goes cold, your torch cuts a real hole in the darkness, and things
that only come out at night keep to the edge of it.

---

## Project layout

```
index.html          entry point — open this
style.css           all UI chrome
js/
  core.js           namespace, math, seeded RNG, value noise, input
  items.js          item database + procedural icon painters
  world.js          island generation, biomes, resource nodes, caves, portals
  survival.js       clock, day/night light curve, weather
  entities.js       inventory, player, wildlife AI
  crafting.js       recipes and the unlock ladder
  camp.js           placeable structures
  story.js          secrets, environmental storytelling, events, endings
  audio.js          Web Audio synthesis — every sound generated at runtime
  render.js         chunk-baked terrain, camera, lighting, weather, particles
  sprites.js        every object in the world, drawn from shapes
  ui.js             HUD, panels, dialogs, title and ending screens
  save.js           localStorage persistence
  game.js           the loop, interaction model, state machine
tests/
  playthrough.mjs   automated playthrough harness
```

Everything is drawn: there are no image files, and no audio files. Sprites are
built from canvas primitives; sound effects are synthesised through the Web
Audio API on first interaction.

### A few implementation notes

- **Terrain** bakes into 16×16-tile chunks once and is reused; only water,
  entities, light and weather redraw each frame.
- **Island shape** comes from a radial shore ramp *multiplied* by noise rather
  than noise *minus* a falloff — which is what keeps it one connected island
  instead of an archipelago.
- **Lighting** is three passes: a gentle hue multiply, a darkness sheet with
  light sources cut *out* of it, and a small additive bloom. Cutting holes
  rather than painting glow on top is why a torch reveals real rock instead of
  washing the screen orange.
- **Interaction** is tiered: things you built or came to find beat water you're
  standing in, which beats scenery, which beats anything currently blocked. An
  equipped tool counts as a statement of intent, so a fishing rod makes the sea
  the target instead of the palm tree beside you.
- **Fog of war** is run-length encoded before it hits localStorage; 22,500 tiles
  compress to a few hundred characters.

---

## Tests

```
node tests/playthrough.mjs            # add --headed to watch it play
```

Drives the real page in Chromium through the same code paths a player uses.
168 assertions covering movement and collision, gathering and tool tiers, the
inventory and crafting UI, needs and starvation, fire and cooking, storage,
water collection and filtering, fishing, sleeping, the day/night curve and
weather, exploration and the map, both caves and the brazier puzzle, combat,
save/load round-tripping, and **all four endings plus the day-30 and death
endings fired through their real triggers**.

It also runs two checks that matter more than the rest:

- a **winnability audit** across several fresh worlds that counts every
  obtainable resource against what the endings actually cost (this is what
  caught a shipped-blocker where only one of the two signal components the radio
  needs existed anywhere in the world), and
- a **30-day soak** that simulates a complete arc without rendering, watching
  for leaks in the animal, particle, node and prop pools.

Screenshots land in `tests/screenshots/`.

---

## Known limitations

- Desktop browsers only. There are no touch controls, and the layout assumes a
  keyboard.
- The title screen offers **New Game** and **Continue**; *Save* lives in the
  pause menu, where there's actually something to save. The game also autosaves
  every 40 seconds and on each new day.
- Combat is deliberately shallow — it exists so the island can be dangerous, not
  so you can get good at it.
