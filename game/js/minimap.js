// Corner survey map: every explored tile in a faint colour, plus gem sites found and the portal.
import { AIR, BLOCKS, GEM, GRASS, ICE, LAVA, PORTAL, STONE, TILE } from './config.js';

const MAP_COLORS = {
  1: '#3d7a2e', 2: '#5f4025', 3: '#4a4e56', 4: '#6b4520', 5: '#7fb8d4', 9: '#43f0ff',
  10: '#c84a18', 11: '#22242a', 12: '#a26cff', 13: '#3a2547', 14: '#1f1f1f', 15: '#dbe9f5', 16: '#2a6b7a',
};

export function createMinimap() {
  const state = { visible: true, scale: 1.5, revealed: new Uint8Array(0), w: 0, h: 0 };

  function bind(world) {
    if (state.revealed.length !== world.width * world.height) {
      state.revealed = new Uint8Array(world.width * world.height);
      state.w = world.width;
      state.h = world.height;
    } else {
      state.revealed.fill(0);
    }
  }

  function revealAround(world, cx, cy, radius = 9) {
    for (let y = cy - radius; y <= cy + radius; y += 1)
      for (let x = cx - radius; x <= cx + radius; x += 1) {
        if (x < 0 || y < 0 || x >= state.w || y >= state.h) continue;
        if ((x - cx) * (x - cx) + (y - cy) * (y - cy) <= radius * radius) state.revealed[y * state.w + x] = 1;
      }
  }

  function draw(g, world, player, font, view) {
    if (!state.visible || !state.w) return;
    const s = state.scale;
    const mw = state.w * s;
    const mh = state.h * s;
    const ox = view.width - mw - 26;
    const oy = view.height - mh - 96;
    g.save();
    g.globalAlpha = 0.9;
    g.fillStyle = 'rgba(8,12,20,0.8)';
    g.fillRect(ox - 6, oy - 6, mw + 12, mh + 12);
    g.strokeStyle = 'rgba(110,200,230,0.5)';
    g.lineWidth = 1;
    g.strokeRect(ox - 6.5, oy - 6.5, mw + 13, mh + 13);

    for (let y = 0; y < state.h; y += 1) {
      for (let x = 0; x < state.w; x += 1) {
        const i = y * state.w + x;
        if (!state.revealed[i]) continue;
        const id = world.cells[i];
        if (id === AIR) continue;
        g.fillStyle = MAP_COLORS[id] || '#333';
        g.fillRect(ox + x * s, oy + y * s, s, s);
      }
    }
    // portal marker always if explored, gems only when explored
    const [px, py] = world.portalPos;
    if (state.revealed[py * state.w + px]) {
      g.fillStyle = '#d0a0ff';
      g.fillRect(ox + px * s - 2, oy + py * s - 2, s + 4, s + 4);
    }
    for (let y = 0; y < state.h; y += 1)
      for (let x = 0; x < state.w; x += 1) {
        const i = y * state.w + x;
        if (state.revealed[i] && world.cells[i] === GEM) {
          g.fillStyle = 'rgba(110,255,255,0.9)';
          g.fillRect(ox + x * s - 1, oy + y * s - 1, s + 2, s + 2);
        }
      }
    // player
    const b = player.body;
    g.fillStyle = '#ffe066';
    g.fillRect(ox + b.x * s - 1, oy + b.y * s - 1, s + 2, s + 3);
    g.restore();
    g.fillStyle = 'rgba(200,225,240,0.75)';
    g.font = `10px ${font}`;
    g.textAlign = 'left';
    g.fillText('SURVEY  M', ox - 1, oy - 12);
  }

  return { state, bind, revealAround, draw, toggle() { state.visible = !state.visible; return state.visible; } };
}
