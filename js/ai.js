// Inteligência artificial: posicionamento, marcação, passes, finalização e goleiro
'use strict';
(() => {
  const P = FB.PITCH, hyp = Math.hypot, clamp = FB.clamp;

  function moveTo(p, want, x, z, sprint, stop = .4) {
    const dx = x - p.x, dz = z - p.z, d = hyp(dx, dz);
    if (d < stop) return;
    const k = Math.min(1, d / 2.5) / d;
    want.x = dx * k; want.z = dz * k; want.sprint = sprint && d > 3;
  }

  // ponto onde o jogador consegue alcançar a bola
  function intercept(p, b) {
    let x = b.x, z = b.z, vx = b.vx, vz = b.vz, y = b.y, vy = b.vy;
    for (let t = 0; t < 3; t += .1) {
      if (hyp(x - p.x, z - p.z) <= 7 * t + .7 && y < 2) break;
      x += vx * .1; z += vz * .1; y += vy * .1;
      if (y > .12) vy -= .981; else { y = .11; vy = vy < -1.5 ? -vy * .55 : 0; vx *= .93; vz *= .93; }
    }
    return { x: clamp(x, -P.HL, P.HL), z: clamp(z, -P.HW, P.HW) };
  }

  // jogadores de cada time mais próximos da bola (recalculado algumas vezes por segundo)
  function roles(m) {
    if (m.rolesT > m.time) return m.roles;
    m.rolesT = m.time + .2;
    m.roles = [0, 1].map(t => {
      const list = m.players.filter(p => p.team === t && !p.off && !p.keeper && p.stun <= 0);
      const b = m.ball;
      list.forEach(p => { const i = intercept(p, b); p.ballD = hyp(i.x - p.x, i.z - p.z); });
      return list.sort((a, c) => a.ballD - c.ballD);
    });
    return m.roles;
  }

  // distância do adversário mais próximo da linha de passe
  function lane(m, a, b) {
    let min = 8;
    const dx = b.x - a.x, dz = b.z - a.z, l2 = dx * dx + dz * dz || 1;
    for (const o of m.players) {
      if (o.team === a.team || o.off) continue;
      const k = ((o.x - a.x) * dx + (o.z - a.z) * dz) / l2;
      if (k < .08 || k > .95) continue;
      min = Math.min(min, hyp(o.x - a.x - dx * k, o.z - a.z - dz * k));
    }
    return min;
  }

  function withBall(m, p, want) {
    const dir = m.dir(p.team), gx = dir * P.HL, dg = hyp(gx - p.x, p.z), pressure = m.openness(p);
    p.think -= 1 / 60;
    if (p.think <= 0 && !p.drib) {
      p.think = FB.DIFFICULTY[m.difficulty].react + m.random() * .25 + (pressure > 4 ? .45 : 0);
      const angleOk = Math.abs(p.z) < 17 || Math.abs(p.z) < Math.abs(gx - p.x);
      if (dg < 20 && angleOk) return m.shoot(p, FB.rand(.4, .85), 0);
      if (dg < 30 && angleOk && m.random() < (pressure > 3 ? .35 : .2)) return m.shoot(p, FB.rand(.6, .9), 0);
      const foe = m.nearest(m.players.filter(o => o.team !== p.team && !o.off && !o.keeper), p.x, p.z);
      if (foe && FB.dist(foe, p) < 3.2 && (foe.x - p.x) * dir > 0 && m.random() < .3) {
        m.stats.dribbles[p.team]++;
        FB.startDribble(m, p, FB.pick(['pedalada', 'corteE', 'corteD', 'finta', 'elastico', 'giro', 'corteSeco']), null);
        return;
      }
      if (p.x * dir > 30 && Math.abs(p.z) > 15 && m.random() < .6) return m.pass(p, 'long', dir * .3, -Math.sign(p.z));
      let best = null, bs = -1e9;
      for (const o of m.players) {
        if (o.team !== p.team || o === p || o.off || o.keeper) continue;
        const d = hyp(o.x - p.x, o.z - p.z);
        if (d < 5 || d > 45) continue;
        const progress = (o.x - p.x) * dir, l = lane(m, p, o), open = m.openness(o);
        const s = progress * .8 + open * 1.5 + l * 2.2 - d * .12 - (l < 1.2 && d < 25 ? 14 : 0) - (open < 2 ? 6 : 0);
        if (s > bs) { bs = s; best = o; }
      }
      const threshold = pressure < 2.2 ? -2 : pressure < 4.5 ? 14 : 24;
      if (best && bs > threshold) {
        const d = hyp(best.x - p.x, best.z - p.z);
        const kind = (d > 27 || (lane(m, p, best) < 1.3 && d > 16)) ? 'long' : (best.x - p.x) * dir > 9 && m.random() < .4 ? 'through' : 'pass';
        return m.pass(p, kind, best.x - p.x, best.z - p.z, best);
      }
    }
    // conduz em direção ao gol, desviando de quem está na frente
    let tx = gx - p.x, tz = -p.z * .6;
    let l = hyp(tx, tz) || 1; tx /= l; tz /= l;
    for (const o of m.players) {
      if (o.team === p.team || o.off) continue;
      const dx = p.x - o.x, dz = p.z - o.z, d = hyp(dx, dz);
      if (d < 5 && (o.x - p.x) * dir > -1) { tx += dx / d * (5 - d) * .28; tz += dz / d * (5 - d) * .38; }
    }
    if (Math.abs(p.z) > P.HW - 3) tz -= Math.sign(p.z) * 1.2;
    l = hyp(tx, tz) || 1;
    want.x = tx / l; want.z = tz / l; want.sprint = pressure > 6 && p.stamina > .4;
  }

  function support(m, p, want, owner) {
    const dir = m.dir(p.team), b = m.ball;
    if (!p.spot || m.time > p.spotT) {
      p.spotT = m.time + .45 + m.random() * .5;
      let bx = b.x * .7 + dir * (p.hx - .33) * 68, bz = p.hz * 28 + b.z * .18;
      if ((p.role === 'ATA' || p.role === 'PD' || p.role === 'PE' || p.role === 'MEI') && b.x * dir > -8) {
        const line = m.players.filter(o => o.team !== p.team && !o.off).map(o => o.x * dir).sort((a, c) => c - a)[1] || 30;
        bx = dir * Math.min(P.HL - 7, Math.max(line - .8, b.x * dir + 13));
      }
      // procura espaço livre em volta do ponto tático
      let best = null, bs = -1e9;
      for (let i = 0; i < 7; i++) {
        const a = i * 1.05 + p.id, r = i ? 6 : 0;
        const c = { x: clamp(bx + Math.cos(a) * r, -P.HL + 2, P.HL - 4), z: clamp(bz + Math.sin(a) * r, -P.HW + 2, P.HW - 2), team: p.team };
        let free = 12;
        for (const o of m.players) if (o.team !== p.team && !o.off) free = Math.min(free, hyp(o.x - c.x, o.z - c.z));
        const mate = m.players.some(o => o !== p && o.team === p.team && !o.off && hyp(o.x - c.x, o.z - c.z) < 6);
        const s = free + lane(m, owner, c) * 1.1 + c.x * dir * .06 - (mate ? 7 : 0) - r * .15;
        if (s > bs) { bs = s; best = c; }
      }
      p.spot = best;
    }
    moveTo(p, want, p.spot.x, p.spot.z, hyp(p.spot.x - p.x, p.spot.z - p.z) > 6, .8);
  }

  function defend(m, p, want) {
    const dir = m.dir(p.team), b = m.ball, r = roles(m)[p.team];
    const rank = r.indexOf(p), gx = -dir * P.HL;
    const o = b.owner;
    // o jogador do usuário já pressiona: a IA só ajuda com um segundo homem
    if (rank === 0 || (p.team === m.userTeam && rank === 1 && r[0] === m.ctrl && o && Math.abs(b.x - gx) < 35)) {
      let tx = b.x, tz = b.z;
      if (o) {
        const d = hyp(o.x - p.x, o.z - p.z);
        tx = o.x + o.vx * Math.min(.45, d / 14) - dir * (d > 3 ? .8 : 0); tz = o.z + o.vz * Math.min(.45, d / 14);
        const dBall = hyp(b.x - p.x, b.z - p.z);
        if (p.readDribble > 0 && p.readDribble < .25 && dBall < 1.9) m.tackle(p, false);
        else if (p.tackleWait <= m.time && dBall < 1.25 && !o.drib && m.random() < (p.team === m.userTeam ? .007 : .014 * FB.DIFFICULTY[m.difficulty].tackle)) { p.tackleWait = m.time + 1.2; m.tackle(p, false); }
        else if (dBall > 1.6 && dBall < 3 && m.random() < .0012 && !m.inBox(p.x, p.z, p.team)) m.tackle(p, true);
      }
      moveTo(p, want, tx, tz, true, .15);
      return;
    }
    if (rank === 1) { moveTo(p, want, b.x + (gx - b.x) * .22, b.z * .82, Math.abs(b.x - gx) < 40); return; }
    // zona + marcação
    let x = b.x * .66 + dir * (p.hx - .58) * 50, z = p.hz * 21 + b.z * .34;
    x = dir * clamp(x * dir, -P.HL + 6, 34);
    let mark = null, md = 10;
    for (const a of m.players) {
      if (a.team === p.team || a.off || a.keeper || a === o) continue;
      const d = hyp(a.x - x, a.z - z);
      if (d < md) { md = d; mark = a; }
    }
    if (mark) { x = mark.x + (gx - mark.x) * .08 - dir * .4; z = mark.z + (b.z - mark.z) * .12; }
    moveTo(p, want, x, z, hyp(x - p.x, z - p.z) > 8, .5);
  }

  FB.AI = {
    chase(m, p, want) {
      const i = intercept(p, m.ball);
      moveTo(p, want, i.x, i.z, true, .1);
    },
    outfield(m, p, dt, want) {
      const b = m.ball, o = b.owner;
      if (m.mode === 'training' && p.team !== m.userTeam && m.drill === 'dribles') {
        // no treino os marcadores esperam na posição e reagem de perto
        if (o && o.team !== p.team && FB.dist(o, p) < 8) return defend(m, p, want);
        if (!o && FB.dist(b, p) < 6) return this.chase(m, p, want);
        return;
      }
      if (o === p) return withBall(m, p, want);
      if (!o) {
        const r = roles(m)[p.team];
        // marcadores demoram um instante para reagir a um passe
        const late = b.lastTouch && b.lastTouch.team !== p.team && m.passT < FB.DIFFICULTY[m.difficulty].react + .15;
        if (b.reserved === p || b.target === p || (r[0] === p && !late)) return this.chase(m, p, want);
        if (b.lastTouch && b.lastTouch.team === p.team) return support(m, p, want, b.lastTouch);
        return defend(m, p, want);
      }
      if (o.team === p.team) return support(m, p, want, o);
      return defend(m, p, want);
    },

    keeper(m, k, dt, want) {
      const b = m.ball, dir = m.dir(k.team), gx = -dir * P.HL, o = b.owner;
      want.face = Math.atan2(b.x - k.x, b.z - k.z);
      if (k.anim === 'dive') return;
      if (o === k) {
        k.holdT = (k.holdT || 0) + dt; want.face = Math.atan2(dir, 0);
        if (k.holdT > 1.4) m.pass(k, m.random() < .45 ? 'long' : 'pass', dir, FB.rand(-.8, .8));
        return;
      }
      const s = b.shot;
      if (s && s.team !== k.team && !o && b.vx * -dir > 6) {
        const t = (gx - b.x) / b.vx;
        if (t > 0 && t < 1.6) {
          const t2 = Math.max(0, (k.x - b.x) / b.vx);
          const z = b.z + b.vz * t2 * .97, y = b.y + b.vy * t2 - 4.9 * t2 * t2;
          if (Math.abs(b.z + b.vz * t) < 5 && y < 3) {
            if (s.seen === undefined) s.seen = m.time + FB.DIFFICULTY[m.difficulty].react * .7 + (90 - k.ovr) * .003;
            if (m.time >= s.seen && !s.dived) {
              if (Math.abs(z - k.z) > .75 && t2 < .75) { s.dived = true; m.dive(k, z); }
              else moveTo(k, want, k.x, z, true, .1);
              return;
            }
          }
        }
      }
      if (!o && m.inBox(b.x, b.z, k.team) && hyp(b.vx, b.vz) < 13 && !(s && s.team !== k.team && hyp(b.vx, b.vz) > 9)) {
        const foe = m.nearest(m.players.filter(a => a.team !== k.team && !a.off), b.x, b.z);
        if (hyp(k.x - b.x, k.z - b.z) < hyp(foe.x - b.x, foe.z - b.z) + 2) { moveTo(k, want, b.x + b.vx * .2, b.z + b.vz * .2, true, .1); want.face = null; return; }
      }
      // sai nos pés do atacante livre
      if (o && o.team !== k.team && m.inBox(o.x, o.z, k.team) && Math.abs(o.z) < 12) {
        const d = hyp(o.x - k.x, o.z - k.z);
        const cover = m.players.some(a => a.team === k.team && !a.off && !a.keeper && hyp(a.x - o.x, a.z - o.z) < 2.5);
        if (!cover && d < 9) {
          moveTo(k, want, b.x, b.z, true, .2);
          if (hyp(b.x - k.x, b.z - k.z) < 1.5 && !(o.drib && o.drib.fooled.has(k.id)) && m.random() < .06) { m.give(k); m.action(k, 'catch', .5); o.touchCool = 1; m.emit('save', { player: k }); }
          return;
        }
      }
      const dx = b.x - gx, dz = b.z, d = hyp(dx, dz) || 1;
      const out = clamp(d * .11, .8, 4.5);
      moveTo(k, want, gx + dx / d * out, clamp(dz / d * out * 1.6, -3.2, 3.2), d < 20, .12);
    }
  };
})();
