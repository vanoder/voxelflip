// Achievement toasts: the small sliding cards that tell the robot it just did a first. They are
// deliberately not banners — the banner in the middle of the screen is for the run's own voice, so
// these live at the right edge, stack downward and leave on their own.
//
// A toast is data, never a timer callback, so the whole stack survives a pause and can be staged
// for a screenshot: age it past its slide-in and the shot shows the settled card.
import { VIEW } from './config.js';

const ENTER = 0.32;
const EXIT = 0.55;
const LIFE = 4.2;
const MAX = 3;

const STYLES = {
  gem: { accent: '#43e0e0', title: '#d8ffff' },
  flip: { accent: '#ff9de2', title: '#ffe0ff' },
  torch: { accent: '#ffc46a', title: '#fff0c8' },
  lantern: { accent: '#a9ffff', title: '#e0ffff' },
  win: { accent: '#8dffcf', title: '#eafff5' },
  weather: { accent: '#9ecbe8', title: '#e6f4ff' },
  craft: { accent: '#b9a4e8', title: '#efe6ff' },
  quest: { accent: '#ffd36b', title: '#fff4d6' },
};

export function createToasts() {
  return [];
}

export function resetToasts(toasts) {
  toasts.length = 0;
}

/**
 * Queue one card. The array is capped so a burst of milestones cannot bury the play area; the
 * oldest card leaves early when a fourth arrives.
 */
export function pushToast(game, title, sub = '', kind = 'gem') {
  const toasts = game.toasts;
  if (!toasts) return;
  toasts.push({ title, sub, kind, age: 0 });
  if (toasts.length > MAX) toasts.shift();
  if (typeof game.sound === 'function') game.sound('toast');
}

export function updateToasts(game, dt) {
  const toasts = game.toasts;
  if (!toasts) return;
  for (let i = toasts.length - 1; i >= 0; i -= 1) {
    toasts[i].age += dt;
    if (toasts[i].age > LIFE + EXIT) toasts.splice(i, 1);
  }
}

/** Where a card sits and how transparent it is, given its age. Shared with the drawing code. */
function stateOf(toast, index) {
  const enter = Math.min(1, toast.age / ENTER);
  const leaving = Math.min(1, Math.max(0, toast.age - LIFE) / EXIT);
  // `slide` is how far the card still is off the right edge: 1.08 hidden, 0 settled, negative on
  // the small overshoot that reads as a card being dealt onto the table.
  const eased = 1 - (1 - enter) ** 3;
  const overshoot = Math.sin(enter * Math.PI) * 0.05;
  const slide = (1 - eased) * 1.08 - overshoot + leaving * 1.08;
  const alpha = Math.min(1, enter * 1.4) * (1 - leaving);
  return { slide, alpha, settled: 1 - leaving };
}

export function drawToasts(ctx, game, clock) {
  const toasts = game.toasts;
  if (!toasts || toasts.length === 0) return;
  const baseX = VIEW.width - 26;
  const baseY = 140;
  const w = 296;
  const h = 54;

  ctx.save();
  for (let i = 0; i < toasts.length; i += 1) {
    const toast = toasts[i];
    const { slide, alpha } = stateOf(toast, i);
    const style = STYLES[toast.kind] ?? STYLES.gem;
    const x = baseX - w + slide * w;
    const y = baseY + i * (h + 10);

    ctx.globalAlpha = Math.max(0, alpha);

    const grad = ctx.createLinearGradient(x, y, x + w, y);
    grad.addColorStop(0, 'rgba(6,13,24,0.94)');
    grad.addColorStop(1, 'rgba(9,22,32,0.94)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(x + 6, y);
    ctx.lineTo(x + w, y);
    ctx.lineTo(x + w, y + h);
    ctx.lineTo(x + 6, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - 6);
    ctx.lineTo(x, y + 6);
    ctx.quadraticCurveTo(x, y, x + 6, y);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = 'rgba(140,190,210,0.22)';
    ctx.lineWidth = 1;
    ctx.stroke();

    // The accent bar and a soft bloom behind it.
    ctx.fillStyle = style.accent;
    ctx.fillRect(x, y + 8, 3, h - 16);
    const glow = ctx.createRadialGradient(x + 3, y + h / 2, 1, x + 3, y + h / 2, 46);
    glow.addColorStop(0, `${style.accent}44`);
    glow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(x - 40, y - 10, 90, h + 20);

    // A diamond mark, matching the game's gem icon language.
    ctx.save();
    ctx.translate(x + 26, y + h / 2);
    ctx.rotate(Math.PI / 4 + Math.sin(clock * 2 + i) * 0.08);
    ctx.fillStyle = style.accent;
    ctx.fillRect(-6, -6, 12, 12);
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.fillRect(-2, -2, 4, 4);
    ctx.restore();

    // Keep a long subtitle inside the card: the card is a fixed size and text has no ellipsis.
    ctx.save();
    ctx.beginPath();
    ctx.rect(x + 40, y, w - 52, h);
    ctx.clip();
    ctx.textAlign = 'left';
    ctx.fillStyle = style.title;
    ctx.font = 'bold 13px "Courier New", monospace';
    ctx.fillText(toast.title, x + 46, y + 24);
    if (toast.sub) {
      ctx.fillStyle = 'rgba(175,205,220,0.66)';
      ctx.font = '9px "Courier New", monospace';
      ctx.fillText(toast.sub, x + 46, y + 39);
    }
    ctx.restore();

    ctx.textAlign = 'right';
    ctx.fillStyle = 'rgba(130,170,190,0.4)';
    ctx.font = '8px "Courier New", monospace';
    ctx.fillText('ACHIEVEMENT', x + w - 12, y + 15);
    ctx.textAlign = 'left';
  }
  ctx.restore();
}

/**
 * The milestone book. game.js asks `milestone()` before announcing anything, so a rule that fires
 * every frame can never toast twice.
 */
export function milestone(game, key, title, sub, kind) {
  if (!game.milestones) game.milestones = {};
  if (game.milestones[key]) return false;
  game.milestones[key] = true;
  pushToast(game, title, sub, kind);
  return true;
}
