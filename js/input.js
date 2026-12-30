// Controles: analógico e botões na tela (multitoque) + teclado
'use strict';
(() => {
  const state = { sx: 0, sy: 0, sprint: false, cmds: [] };
  const held = {};                    // ação -> instante em que foi apertada
  const keys = new Set();
  let stick = { x: 0, y: 0 }, stickId = null, lastDribbleTap = -9, root, base, knob;
  const now = () => performance.now() / 1000;
  const push = c => { if (state.cmds.length < 8) state.cmds.push(c); };

  function down(act) {
    if (held[act] !== undefined) return;
    held[act] = now();
    FB.audio.unlock();
    if (act === 'long') push({ c: 'long' });
    if (act === 'tackle') push({ c: 'tackle' });
    if (act === 'switch') push({ c: 'switch' });
    paint(act, true);
  }
  function up(act, cancel) {
    const t0 = held[act];
    if (t0 === undefined) return;
    delete held[act];
    paint(act, false);
    if (cancel) return;
    const dur = now() - t0;
    if (act === 'pass') push({ c: dur > .28 ? 'through' : 'pass' });
    if (act === 'shoot') push({ c: 'shoot', power: FB.clamp(dur / .85, .12, 1) });
    if (act === 'dribble' && t0 !== -1) {
      const t = now(), dbl = t - lastDribbleTap < .32;
      push({ c: 'dribble', gesture: dbl ? 'double' : 'tap' });
      lastDribbleTap = dbl ? -9 : t;
    }
  }
  function paint(act, on) {
    const el = root && root.querySelector(`[data-btn="${act}"]`);
    if (el) el.classList.toggle('on', on);
  }

  function setStick(x, y) {
    const r = base.getBoundingClientRect(), max = r.width * .42;
    let dx = x - (r.left + r.width / 2), dy = y - (r.top + r.height / 2);
    const d = Math.hypot(dx, dy);
    if (d > max) { dx *= max / d; dy *= max / d; }
    stick = { x: dx / max, y: -dy / max };
    knob.style.transform = `translate(${dx}px,${dy}px)`;
  }
  function resetStick() { stickId = null; stick = { x: 0, y: 0 }; if (knob) knob.style.transform = ''; }

  const KEYMAP = { KeyJ: 'pass', KeyK: 'shoot', KeyL: 'long', KeyI: 'tackle', KeyQ: 'switch', Space: 'dribble' };

  FB.input = {
    init(el) {
      root = el; base = el.querySelector('#stick'); knob = base.firstElementChild;
      const zone = el.querySelector('#stickZone');
      zone.addEventListener('pointerdown', e => {
        if (stickId !== null) return;
        e.preventDefault(); FB.audio.unlock();
        stickId = e.pointerId; try { zone.setPointerCapture(e.pointerId); } catch (x) { /* ok */ }
        setStick(e.clientX, e.clientY);
      });
      zone.addEventListener('pointermove', e => { if (e.pointerId === stickId) setStick(e.clientX, e.clientY); });
      for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture'])
        zone.addEventListener(ev, e => { if (e.pointerId === stickId) resetStick(); });
      el.querySelectorAll('[data-btn]').forEach(b => {
        const act = b.dataset.btn;
        b.addEventListener('pointerdown', e => { e.preventDefault(); try { b.setPointerCapture(e.pointerId); } catch (x) { /* ok */ } down(act); });
        b.addEventListener('pointerup', e => { e.preventDefault(); up(act); });
        b.addEventListener('pointercancel', () => up(act, true));
      });
      el.addEventListener('contextmenu', e => e.preventDefault());
      addEventListener('keydown', e => {
        if (!FB.input.active || /INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) return;
        keys.add(e.code);
        if (KEYMAP[e.code]) { e.preventDefault(); if (!e.repeat) down(KEYMAP[e.code]); }
        if (e.code.startsWith('Arrow')) e.preventDefault();
      });
      addEventListener('keyup', e => { keys.delete(e.code); if (KEYMAP[e.code]) up(KEYMAP[e.code]); });
      addEventListener('blur', () => FB.input.clear());
    },
    active: false,
    clear() {
      for (const a of Object.keys(held)) up(a, true);
      keys.clear(); resetStick(); state.cmds.length = 0;
    },
    // lido uma vez por quadro
    read() {
      const t = now();
      // drible segurado
      if (held.dribble > 0 && t - held.dribble > .26) { push({ c: 'dribble', gesture: 'hold' }); held.dribble = -1; }
      if (held.shoot !== undefined && t - held.shoot > 1.1) up('shoot');
      let x = stick.x, y = stick.y;
      if (Math.hypot(x, y) < .12) x = y = 0;
      const k = c => keys.has(c) ? 1 : 0;
      const kx = k('KeyD') + k('ArrowRight') - k('KeyA') - k('ArrowLeft');
      const ky = k('KeyW') + k('ArrowUp') - k('KeyS') - k('ArrowDown');
      if (kx || ky) { const l = Math.hypot(kx, ky); x = kx / l; y = ky / l; }
      const out = {
        sx: x, sy: y,
        drib: held.dribble !== undefined,
        sprint: held.sprint !== undefined || keys.has('ShiftLeft') || keys.has('ShiftRight'),
        charging: held.shoot !== undefined ? FB.clamp((t - held.shoot) / .85, 0, 1) : 0,
        cmds: state.cmds.splice(0)
      };
      return out;
    }
  };
})();
