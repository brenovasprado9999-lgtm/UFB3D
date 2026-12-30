// Sons sintetizados (torcida, apito, chute) — sem arquivos externos
'use strict';
(() => {
  let ctx = null, crowdGain = null;
  function noiseBuffer(sec) {
    const b = ctx.createBuffer(1, ctx.sampleRate * sec, ctx.sampleRate), d = b.getChannelData(0);
    let last = 0;
    for (let i = 0; i < d.length; i++) { last = (last + 0.04 * (Math.random() * 2 - 1)) / 1.04; d[i] = last * 3.2; }
    return b;
  }
  const A = FB.audio = {
    unlock() {
      if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
      const C = window.AudioContext || window.webkitAudioContext;
      if (!C) return;
      ctx = new C();
      const src = ctx.createBufferSource(), f = ctx.createBiquadFilter();
      src.buffer = noiseBuffer(4); src.loop = true;
      f.type = 'bandpass'; f.frequency.value = 600; f.Q.value = 0.5;
      crowdGain = ctx.createGain(); crowdGain.gain.value = 0;
      src.connect(f); f.connect(crowdGain); crowdGain.connect(ctx.destination); src.start();
    },
    crowd(level) {
      if (crowdGain) crowdGain.gain.setTargetAtTime(FB.settings.sound ? level : 0, ctx.currentTime, 0.4);
    },
    tone(freq, dur, vol, type, delay = 0) {
      if (!ctx || !FB.settings.sound) return;
      const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime + delay;
      o.type = type; o.frequency.setValueAtTime(freq, t);
      g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
      o.connect(g); g.connect(ctx.destination); o.start(t); o.stop(t + dur);
    },
    whistle(n = 1) { for (let i = 0; i < n; i++) { A.tone(2350, 0.28, 0.12, 'square', i * 0.34); A.tone(2480, 0.28, 0.08, 'square', i * 0.34); } },
    kick(power = 0.5) { A.tone(110 + power * 50, 0.11, 0.25 + power * 0.3, 'sine'); },
    post() { A.tone(520, 0.4, 0.2, 'triangle'); },
    click() { A.tone(700, 0.05, 0.08, 'triangle'); },
    goal() { A.crowd(0.75); setTimeout(() => A.crowd(0.12), 3500); }
  };
})();
