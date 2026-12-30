// Constantes, utilidades, configurações salvas
'use strict';
const FB = window.FB = {};

FB.PITCH = { L: 105, W: 68, HL: 52.5, HW: 34, GOAL_W: 7.32, GOAL_H: 2.44, BOX_D: 16.5, BOX_W: 40.32 };

FB.clamp = (v, a, b) => v < a ? a : v > b ? b : v;
FB.lerp = (a, b, t) => a + (b - a) * t;
FB.rand = (a, b) => a + Math.random() * (b - a);
FB.pick = arr => arr[Math.floor(Math.random() * arr.length)];
FB.dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
FB.angDiff = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
FB.smooth = t => { t = FB.clamp(t, 0, 1); return t * t * (3 - 2 * t); };

FB.store = {
  get(k, def) { try { const v = localStorage.getItem('fb3d_' + k); return v ? JSON.parse(v) : def; } catch (e) { return def; } },
  set(k, v) { try { localStorage.setItem('fb3d_' + k, JSON.stringify(v)); } catch (e) { /* sem armazenamento */ } },
  del(k) { try { localStorage.removeItem('fb3d_' + k); } catch (e) { /* idem */ } }
};

FB.settings = Object.assign({
  quality: 'media', minutes: 4, difficulty: 'normal', camera: 'tv', sound: true, fps: false, btnScale: 1
}, FB.store.get('settings', {}));
FB.saveSettings = () => FB.store.set('settings', FB.settings);

FB.QUALITY = {
  baixa: { pixelRatio: 1,   shadows: false, crowd: 1400, antialias: false },
  media: { pixelRatio: 1.5, shadows: false, crowd: 3500, antialias: true },
  alta:  { pixelRatio: 2,   shadows: true,  crowd: 7000, antialias: true }
};

FB.DIFFICULTY = {
  facil:  { speed: 0.91, react: 0.40, tackle: 0.55, keeper: 0.75, antecipa: 0.15 },
  normal: { speed: 0.97, react: 0.24, tackle: 0.80, keeper: 0.86, antecipa: 0.30 },
  dificil:{ speed: 1.02, react: 0.14, tackle: 1.00, keeper: 1.00, antecipa: 0.46 }
};
