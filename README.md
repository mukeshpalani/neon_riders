# NEON RIDERS

A neon-soaked, top-down arena game for **1–3 players** — local co-op plus **online 1v1 and 2-players-vs-CPU duels**. Pick a mode from the menu carousel, drive, shoot, survive endless waves, and settle rivalries in first-to-5 takedown duels. Built with plain HTML5 Canvas, WebAudio, and PeerJS (WebRTC) — no build step.

play game : https://neon-riders.netlify.app/

## Modes

The main menu shows **one mode at a time** in a mode switcher. Five modes are available:

| # | Mode | Where | What it is |
|---|---|---|---|
| 1 | **3-Player Co-op** | Local | Three riders share one screen against waves and bosses, with revives. |
| 2 | **2-Player Co-op** | Local | Two riders on one keyboard — P1 and P2 hold the road together. |
| 3 | **2 Players vs CPU** | **Online** | Two humans on separate devices team up against a CPU rival. First side to **5 takedowns** wins the 2v1 duel. |
| 4 | **1v1 Online** | **Online** | Host vs guest head-to-head. First to **5 takedowns** wins. |
| 5 | **1v CPU** | Local | Solo driver against a computer-controlled rival. First to **5 takedowns** wins. |

Destroyed duel riders respawn after a short delay, and supply drops keep the fight moving. Friendly fire is disabled in team modes.

### Playing online modes

Both online modes use **room codes** over PeerJS (WebRTC data channels):

1. Select **2 PLAYERS VS CPU** or **1V1 ONLINE** in the mode switcher.
2. **Host:** press **HOST ROOM** (or `Enter`). A 5-character room code appears.
3. **Guest:** type the code into the CODE box and press **JOIN** (or `Enter` in the box).
4. When the guest connects, the match starts on both devices automatically.

How the netcode works:

- **Host-authoritative:** the host runs the full game simulation. The guest sends its inputs and renders interpolated snapshots of the host's world.
- **Roles:** online host and guest share the same controls: **WASD + Space + Left Shift**, even for 1v1.
- **No pause online:** the run keeps going; `Esc` does not pause an online match.
- **Rematch:** after a result, the host can restart instantly; the guest's **REQUEST REMATCH** button asks the host to start the next round.
- **Disconnects:** if the rival leaves or drops, you return to the menu with a notice so you can host or join a new room.
- **Connection quality:** PeerJS uses the free public PeerJS broker for signaling and WebRTC peer-to-peer for gameplay. Strict/symmetric NATs or firewalls that block WebRTC may prevent a direct link; if that happens, try another network.

## Play

Open `neon-riders.html` in a modern browser (Chrome, Edge, Firefox, Safari).

For local play, any static server works:

```powershell
# from this folder
python -m http.server 8123
# then visit http://127.0.0.1:8123/neon-riders.html
```

For online play, deploy the folder to a public HTTPS site such as Netlify (see below) so both players can load the same game. Local `127.0.0.1` works for testing two tabs/windows on one machine, but other devices must use the deployed URL.

## Deploying to Netlify

This folder is ready for Netlify as a static site:

- `netlify.toml` publishes the project root.
- `/` is rewritten to `/neon-riders.html`.
- No build command or environment variables are needed.

**Option A — connect GitHub (recommended):** in Netlify, choose *Add new site → Import an existing project*, pick the `neo_riders` repository, and deploy with the defaults from `netlify.toml`.

**Option B — drag and drop:** open Netlify Drop and drop this folder. The site goes live at `https://<your-site>.netlify.app`.

**Option C — CLI:**

```powershell
npm install -g netlify-cli
netlify login
netlify deploy --prod
```

After deployment, share the HTTPS URL. Each player opens it on their own device; the host creates a room and shares the 5-character code.

## Controls

| | P1 (Host online) | P2 (Guest online) | P3 (Online CPU) |
|---|---|---|---|
| Drive | `W` `A` `S` `D` | `W` `A` `S` `D` | `W` `A` `S` `D` |
| Fire | `Space` | `Space` | `Space` |
| Boost | `Left Shift` | `Left Shift` | `Left Shift` |

In online modes, the host and guest share the P1 controls, and the CPU also uses those controls (the CPU drives itself via its own AI).

**Menu:** `←` / `→` switch modes · `1`–`5` jump to a mode · `Enter` / `Space` deploys a local mode or hosts an online room · `Enter` in the room-code box joins a room.

**In game:** `Esc` pause/resume (local only) · `M` mute · `Enter`/`Space` rematch on the results screen.

**Rider assignments:**

- **3P co-op** uses P1, P2, and P3.
- **2P co-op** uses P1 and P2 only.
- **2 Players vs CPU (online)** uses P1 (host) and P2 (guest); the CPU drives VOLT.
- **1v1 Online** uses P1 (host) and P2 (guest).
- **1v CPU** uses the P1 controls; the CPU drives EMBER.

**Gamepads (up to 3):** left stick / D-pad to drive, `RT` or `RB` to fire, `LT` or `A` to boost, `Start` to pause. In online modes the host uses the first connected gamepad and the guest uses their first connected gamepad.

### How firing works

Your car **auto-aims at the nearest valid target with lead prediction** while you hold Fire, so you can concentrate on driving. In co-op it locks onto enemies. In duels it locks onto the opposing side only — teammates cannot damage each other. Fire only happens while the button is held.

## Features

- **Five modes in a single-mode carousel** — local 3P/2P co-op, online 2 Players vs CPU, online 1v1, and local 1v CPU.
- **Online multiplayer with room codes:** host-authoritative simulation, 20 Hz snapshots, 30 Hz guest inputs, entity interpolation, rematch requests, and disconnect detection.
- **Team-aware duels:** shared squad score, friendly fire disabled, side-based respawns, and per-mode HUD labels.
- **A driving, strafing, bullet-dodging AI opponent.**
- **Shooting + driving:** momentum-based cars, drifting, boosts, and auto-aimed cannons.
- **Endless waves** that scale in size and toughness in co-op.
- **Boss every 5th wave** with spread shots and radial bullet bursts.
- **Downed / revive system:** a teammate who stops near a downed rider revives them before their bleed-out timer expires.
- **Pickups:** hull repairs and full boost refills dropped by destroyed enemies, plus supply drops in duels.
- **Duel scoring:** first to 5 takedowns, respawns, and a VICTORY/DEFEAT or P1/P2 WINS results screen with rematch.
- **Shared dynamic camera** with a zoom that keeps riders in view, plus off-screen teammate markers.
- **HUD, minimap, wave banners, score, and a persistent local high score.**
- **Synthesized WebAudio SFX** — no audio files needed.
- **Pause, game over, and instant restart (local).**

## Tips

- Stay close enough to revive each other, but spread out enough not to eat the same bullet spread.
- Save boost for escapes; it also makes you harder to hit.
- Bosses telegraph with a radial burst — keep moving perpendicular to the bullet ring.
- Repair pickups top up the lowest-health rider that reaches them first. Share them.
- Rocks block bullets and cars. Use them as cover, but don't get pinned.
- **Duels:** keep moving sideways at mid range. Standing still makes you an easy target, and the CPU dodges predictable shots.
- **Duels:** grab supply drops even if you don't need them — denying the rival a repair is often worth more than the boost.
- **Duels:** after a takedown, the rival respawns with brief invulnerability. Reposition instead of camping the spawn point.
- **2 Players vs CPU (online):** pressure from two angles. One rider can bait the CPU's dodge while the other holds fire. Talk over a voice call to coordinate.
- **1v1 Online:** your guest controls EMBER with the arrow keys and `Enter` to fire. Keep moving — a stationary target is easy for auto-aim to track.

## Files

| File | Purpose |
|---|---|
| `neon-riders.html` | Page shell, CSS, HUD, mode switcher, lobby UI, and overlays. |
| `neon-riders.js` | Game loop, input, physics, enemies, waves, rendering, audio, mode switcher, and online netcode. |
| `netlify.toml` | Netlify static hosting config. |
| `README.md` | This guide. |

Progress (co-op high score and mute preference) is stored in `localStorage` under `neonRidersBest` and `neonRidersMuted`.

For quick local testing:

- `neon-riders.html?play=1` — 3P co-op
- `neon-riders.html?play=1&players=2` — 2P co-op
- `neon-riders.html?play=1&mode=duel` — 1v1 vs CPU
- `neon-riders.html?play=1&mode=duel&duel=local` — offline P1 vs P2 sandbox duel (not shown in the menu)
- `neon-riders.html?play=1&mode=duel&duel=team` — offline 2 riders vs CPU sandbox duel (not shown in the menu)
- `neon-riders.html?demo=1` — attract/demo autoplay
