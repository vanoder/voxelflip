// Weather cycles every ~90 seconds between clear, rain, and snow.
export function createWeather() {
  const state = { mode: 'clear', timer: 0, duration: 45, drops: [], tint: 0, wind: 0 };
  const MODES = ['clear', 'rain', 'snow'];
  let modeIndex = 0;

  function reset() {
    state.mode = 'clear'; state.timer = 0; state.duration = 45; state.drops.length = 0; modeIndex = 0;
  }

  function cycleDuration(mode) {
    return mode === 'clear' ? 60 : 45;
  }

  function update(dt, camera) {
    state.timer += dt;
    if (state.timer >= state.duration) {
      state.timer = 0;
      modeIndex = (modeIndex + 1) % MODES.length;
      state.mode = MODES[modeIndex];
      state.duration = cycleDuration(state.mode);
    }
    state.tint = state.mode === 'rain' ? 0.35 : state.mode === 'snow' ? 0.15 : 0;
    // drops follow camera
    const target = state.mode === 'rain' ? 160 : state.mode === 'snow' ? 120 : 0;
    while (state.drops.length < target) {
      state.drops.push({
        x: camera.x + Math.random() * 1280,
        y: camera.y - 20 - Math.random() * 400,
        vx: state.mode === 'snow' ? (Math.random() - 0.5) * 20 : -80,
        vy: state.mode === 'snow' ? 40 + Math.random() * 40 : 700 + Math.random() * 200,
        life: 1,
      });
    }
    while (state.drops.length > target) state.drops.pop();
    for (const d of state.drops) {
      d.x += d.vx * dt; d.y += d.vy * dt;
      if (d.y > camera.y + 760) { d.y = camera.y - 40; d.x = camera.x + Math.random() * 1280; }
      if (d.x < camera.x - 100) d.x = camera.x + 1380;
    }
  }

  function draw(g, camera, groundDraw) {
    if (state.mode === 'clear') return;
    if (state.mode === 'rain') {
      g.strokeStyle = 'rgba(180,210,255,0.5)';
      g.lineWidth = 1;
      for (const d of state.drops) {
        g.beginPath();
        g.moveTo(d.x - camera.x, d.y - camera.y);
        g.lineTo(d.x - camera.x - 2, d.y - camera.y + 12);
        g.stroke();
      }
    } else {
      g.fillStyle = 'rgba(240,248,255,0.8)';
      for (const d of state.drops) {
        g.beginPath();
        g.arc(d.x - camera.x, d.y - camera.y, 2, 0, Math.PI * 2);
        g.fill();
      }
    }
  }

  return { state, update, draw, reset };
}
