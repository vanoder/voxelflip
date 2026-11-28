// Achievement toasts: a small stack of cards that slide in at the top right and fade.
export function createToasts() {
  const list = [];
  let queue = 0;

  function push(title, detail = '', color = '#6cf0ff') {
    list.unshift({ title, detail, color, life: 4.2, max: 4.2, id: (queue += 1) });
    if (list.length > 5) list.pop();
  }

  function update(dt) {
    for (let i = list.length - 1; i >= 0; i -= 1) {
      list[i].life -= dt;
      if (list[i].life <= 0) list.splice(i, 1);
    }
  }

  function draw(g, width, font) {
    for (let i = 0; i < list.length; i += 1) {
      const t = list[i];
      const appear = Math.min(1, (t.max - t.life) * 4);
      const fade = Math.min(1, t.life * 1.6);
      const alpha = Math.min(appear, fade);
      const w = 300;
      const h = 56;
      const x = width / 2 - w / 2 + (1 - appear) * 50;
      const y = 20 + i * (h + 8);
      g.save();
      g.globalAlpha = alpha;
      g.fillStyle = 'rgba(10,14,24,0.85)';
      roundRect(g, x, y, w, h, 8);
      g.fill();
      g.fillStyle = t.color;
      g.fillRect(x, y, 4, h);
      g.fillStyle = '#ffffff';
      g.font = `bold 15px ${font}`;
      g.textAlign = 'left';
      g.fillText(t.title, x + 16, y + 23);
      if (t.detail) {
        g.fillStyle = 'rgba(200,220,240,0.8)';
        g.font = `12px ${font}`;
        g.fillText(t.detail, x + 16, y + 41);
      }
      g.restore();
    }
  }

  function roundRect(g, x, y, w, h, r) {
    g.beginPath();
    g.moveTo(x + r, y);
    g.arcTo(x + w, y, x + w, y + h, r);
    g.arcTo(x + w, y + h, x, y + h, r);
    g.arcTo(x, y + h, x, y, r);
    g.arcTo(x, y, x + w, y, r);
    g.closePath();
  }

  function clear() { list.length = 0; }
  return { list, push, update, draw, clear, roundRect };
}
