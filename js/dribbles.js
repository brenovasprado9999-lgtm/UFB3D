// Sistema de dribles: cada drible move o jogador e a bola de verdade
'use strict';
(() => {
  const bell = (k, a, b) => (k <= a || k >= b) ? 0 : Math.sin((k - a) / (b - a) * Math.PI);

  // lat(k,S) = velocidade lateral (m/s, + = esquerda); fwd = fração da velocidade mantida
  // ball(k,S) = posição da bola relativa ao jogador {f: frente, l: esquerda, y}
  FB.DRIBBLES = {
    pedalada: { name: 'Pedalada', input: 'Toque (parado ou para frente)', dur: .7, anim: 'pedalada', fwd: .75, bonus: .02,
      lat: () => 0, ball: k => ({ f: .68, l: Math.sin(k * 12.6) * .07 }) },
    corteE: { name: 'Corte para a esquerda', input: 'Toque + esquerda', dur: .48, anim: 'corte', side: 1, fwd: .6, bonus: .05, turn: .45,
      lat: (k, S) => S * 5.6 * bell(k, 0, .9), ball: (k, S) => ({ f: .55, l: S * (.15 + .5 * bell(k, 0, .9)) }) },
    corteD: { name: 'Corte para a direita', input: 'Toque + direita', dur: .48, anim: 'corte', side: -1, fwd: .6, bonus: .05, turn: .45,
      lat: (k, S) => S * 5.6 * bell(k, 0, .9), ball: (k, S) => ({ f: .55, l: S * (.15 + .5 * bell(k, 0, .9)) }) },
    elastico: { name: 'Elástico', input: 'Segurar + esquerda ou direita', dur: .66, anim: 'elastico', fwd: .55, bonus: .14, turn: .5,
      lat: (k, S) => -S * 2.6 * bell(k, 0, .42) + S * 7.2 * bell(k, .38, 1),
      ball: (k, S) => ({ f: .6, l: -S * .65 * bell(k, 0, .48) + S * .8 * bell(k, .4, 1.1) }) },
    caneta: { name: 'Caneta', input: 'Segurar + para frente', dur: .55, anim: 'caneta', fwd: .7, bonus: .0,
      release: { at: .22, speed: 7.6, vy: 0 }, lat: () => 0, ball: k => ({ f: .55 + k * .4, l: 0 }) },
    giro: { name: 'Giro de 360°', input: 'Segurar + para trás', dur: .78, anim: 'giro', fwd: .7, bonus: .10,
      lat: (k, S) => S * 3.2 * bell(k, .1, .95),
      ball: (k, S) => { const a = S * Math.PI * 2 * FB.smooth(k); return { f: .5 * Math.cos(a), l: .5 * Math.sin(a) }; } },
    chapeu: { name: 'Chapéu', input: 'Toque duplo (parado ou frente)', dur: .62, anim: 'chapeu', fwd: .65, bonus: .02,
      release: { at: .2, speed: 4.6, vy: 5.4 }, lat: () => 0, ball: k => ({ f: .55, l: 0, y: k * 2 }) },
    corteSeco: { name: 'Corte seco', input: 'Toque + para trás', dur: .55, anim: 'corteSeco', fwd: .08, bonus: .10, turn: 1.55,
      lat: (k, S) => S * 5.0 * bell(k, .1, 1), ball: (k, S) => ({ f: .55 - .25 * bell(k, 0, .7), l: S * .55 * FB.smooth(k * 1.6) }) },
    finta: { name: 'Finta de corpo', input: 'Segurar (sem direção)', dur: .64, anim: 'finta', fwd: .55, bonus: .12, turn: .35, flip: true,
      lat: (k, S) => S * 2.0 * bell(k, 0, .5) - S * 6.4 * bell(k, .45, 1),
      ball: (k, S) => ({ f: .62, l: -S * .55 * bell(k, .4, 1.15) }) },
    mudanca: { name: 'Mudança rápida de direção', input: 'Toque duplo + lado ou trás', dur: .4, anim: 'mudanca', fwd: 1.25, bonus: .06,
      lat: () => 0, ball: k => ({ f: .55 + .25 * bell(k, 0, 1), l: 0 }) }
  };

  // traduz o gesto do botão + analógico em um drible
  // rel: direção do analógico em relação ao corpo {f, l}
  FB.chooseDribble = (gesture, rel) => {
    const mag = Math.hypot(rel.f, rel.l);
    let z = 'neutro';
    if (mag > .35) {
      const a = Math.atan2(rel.l, rel.f);
      z = Math.abs(a) < .9 ? 'frente' : Math.abs(a) > 2.25 ? 'tras' : a > 0 ? 'esq' : 'dir';
    }
    if (gesture === 'double') return (z === 'neutro' || z === 'frente') ? 'chapeu' : 'mudanca';
    if (gesture === 'hold') return { neutro: 'finta', frente: 'caneta', tras: 'giro', esq: 'elastico', dir: 'elastico' }[z];
    return { neutro: 'pedalada', frente: 'pedalada', esq: 'corteE', dir: 'corteD', tras: 'corteSeco' }[z];
  };

  // inicia o drible e calcula a reação dos marcadores
  FB.startDribble = (m, p, key, stick) => {
    const d = FB.DRIBBLES[key];
    const f = { x: Math.sin(p.h), z: Math.cos(p.h) }, l = { x: f.z, z: -f.x };
    const foes = m.players.filter(o => o.team !== p.team && !o.off && !o.keeper);
    const near = foes.slice().sort((a, b) => FB.dist(a, p) - FB.dist(b, p))[0];
    const stickL = stick ? stick.x * l.x + stick.z * l.z : 0;
    let side = d.side;
    if (!side) {
      if (Math.abs(stickL) > .3) side = Math.sign(stickL);
      else {                                   // sem direção: sai para o lado livre
        const nl = near ? (near.x - p.x) * l.x + (near.z - p.z) * l.z : 0;
        side = nl > 0 ? -1 : 1;
        if (d.flip) side = -side;
      }
    } else if (d.flip && Math.abs(stickL) > .3) side = -Math.sign(stickL);

    if (key === 'mudanca' && stick && Math.hypot(stick.x, stick.z) > .35) p.h = Math.atan2(stick.x, stick.z);

    p.drib = { key, d, t: 0, side, released: false, speed: Math.max(3.2, Math.hypot(p.vx, p.vz)), h0: p.h, fooled: new Set(), perfect: false };
    p.anim = d.anim; p.animT = 0; p.animDur = d.dur; p.animSide = key === 'finta' ? side : side;

    // antecipação: repetir o mesmo drible deixa a defesa esperta
    const hist = m.dribbleHistory[p.team];
    const repeats = hist.filter(k => k === key).length;
    hist.push(key); if (hist.length > 4) hist.shift();
    const diff = FB.DIFFICULTY[m.difficulty];
    const userDefending = m.userTeam !== null && p.team !== m.userTeam;

    for (const o of foes) {
      const dist = FB.dist(o, p);
      if (dist > 3.6 || o.stun > 0) continue;
      const front = ((o.x - p.x) * Math.sin(p.h) + (o.z - p.z) * Math.cos(p.h)) / (dist || 1);
      if (front < -.35) continue;
      const timing = dist < .9 ? .55 : dist <= 2.7 ? 1 : .65;
      const anticipate = userDefending ? .2 : diff.antecipa;
      const chance = FB.clamp((.82 + d.bonus + (p.ovr - o.ovr) * .012 - anticipate - repeats * .16) * timing, .06, .95);
      if (m.random() < chance) {
        p.drib.fooled.add(o.id);
        if (timing === 1) p.drib.perfect = true;
        const stun = o === m.ctrl ? .5 : .95;
        o.stun = stun; o.anim = 'stumble'; o.animT = 0; o.animDur = stun;
        o.animSide = -side;
        o.vx = -l.x * side * 2.4; o.vz = -l.z * side * 2.4;   // vai para o lado errado
      } else if (o !== m.ctrl && dist < 2.4) {
        o.readDribble = d.dur * .55;          // leu a jogada: vai dar o bote
      }
    }
    if (p.team === m.userTeam || m.mode === 'training') m.emit('dribble', { key, name: d.name, perfect: p.drib.perfect });
  };

  // avança o drible: movimento do corpo e trajetória da bola
  FB.updateDribble = (m, p, dt) => {
    const dr = p.drib, d = dr.d, b = m.ball;
    dr.t += dt;
    const k = Math.min(1, dr.t / d.dur);
    const f = { x: Math.sin(dr.h0), z: Math.cos(dr.h0) }, l = { x: f.z, z: -f.x };
    let hx = f.x, hz = f.z;
    if (d.turn) {
      const h = dr.h0 + dr.side * d.turn * FB.smooth((k - .35) / .65);
      p.h = h; hx = Math.sin(h); hz = Math.cos(h);
    }
    const fwd = dr.speed * d.fwd, lat = d.lat(k, dr.side);
    p.vx = hx * fwd + l.x * lat; p.vz = hz * fwd + l.z * lat;

    if (d.release && !dr.released && k >= d.release.at && b.owner === p) {
      dr.released = true;
      const s = d.release.speed + fwd * .35;
      m.release(p, f.x * s, d.release.vy, f.z * s);
      b.reserved = p; b.target = p; m.passT = 0; b.reserveT = 2; b.kickCool = .22;
      p.boost = 1.6;
    }
    if (b.owner === p) {
      const o = d.ball(k, dr.side);
      b.x = p.x + f.x * o.f + l.x * o.l; b.z = p.z + f.z * o.f + l.z * o.l;
      b.y = .11 + (o.y || 0) * .3; b.vx = p.vx; b.vz = p.vz; b.vy = 0;
    }
    if (k >= 1) {
      p.drib = null; p.anim = null;
      p.boost = Math.max(p.boost, dr.fooled.size ? 1.1 : .35);
      if (dr.fooled.size && (b.owner === p || b.reserved === p)) m.emit('beat', { player: p, name: d.name });
    }
  };
})();
