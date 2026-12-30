// Partida: estados, física da bola, ações dos jogadores e regras
'use strict';
(() => {
  const P = FB.PITCH, G = 9.81, R = 0.11;
  const hyp = Math.hypot, clamp = FB.clamp;

  class Match {
    constructor(o) {
      this.teams = o.teams;                  // [mandante, visitante]
      this.userTeam = o.userTeam === undefined ? 0 : o.userTeam;
      this.mode = o.mode || 'match';         // match | training | penalties
      this.minutes = o.minutes || 4;
      this.difficulty = o.difficulty || 'normal';
      this.knockout = !!o.knockout;
      this.listener = o.onEvent || (() => {});
      this.random = Math.random;
      this.players = [];
      for (let t = 0; t < 2; t++) {
        const team = this.teams[t], form = FB.FORMATIONS[team.formation] || FB.FORMATIONS['4-4-2'];
        for (let i = 0; i < 11; i++) {
          const d = team.players[i] || { name: 'Jogador ' + (i + 1), num: i + 1, ovr: 70, skin: 1, hair: 0 };
          this.players.push({
            id: this.players.length, team: t, idx: i, role: form[i][0], keeper: i === 0,
            hx: form[i][1], hz: form[i][2], name: d.name, num: d.num, ovr: d.ovr, skin: d.skin, hair: d.hair,
            x: 0, y: 0, z: 0, vx: 0, vz: 0, h: 0, anim: null, animT: 0, animDur: 1, animSide: 1,
            stun: 0, touchCool: 0, stamina: 1, boost: 0, off: false, yellow: 0, drib: null, think: 0, readDribble: 0, tackleWait: 0
          });
        }
      }
      this.ball = { x: 0, y: R, z: 0, vx: 0, vy: 0, vz: 0, owner: null, lastTouch: null, spin: 0, reserved: null, reserveT: 0, kickCool: 0, shot: null, target: null };
      this.score = [0, 0];
      this.stats = { shots: [0, 0], onTarget: [0, 0], fouls: [0, 0], corners: [0, 0], possession: [0.001, 0.001], passes: [0, 0], dribbles: [0, 0] };
      this.scorers = [];
      this.dribbleHistory = [[], []];
      this.half = 1; this.clock = 0; this.time = 0; this.stateT = 0;
      this.ctrl = this.userTeam === null ? null : this.players[this.userTeam * 11 + 10];
      this.charge = 0; this.sp = null; this.pens = null; this.done = false;
      if (this.mode === 'penalties') this.startShootout();
      else if (this.mode === 'training') this.setupTraining(o.drill || 'dribles');
      else this.setPiece('kickoff', 0, 0, 0);
    }

    emit(name, data) { this.listener(name, data || {}); }
    dir(t) {                                        // sentido de ataque (+1 ou -1)
      const h = this.half === 1 ? 1 : -1;
      if (this.pens) return (t === this.pens.turn ? 1 : -1) * h;   // disputa usa um só gol
      return (t === 0 ? 1 : -1) * h;
    }
    keeper(t) { return this.players[t * 11]; }
    active(t) { return this.players.filter(p => p.team === t && !p.off); }
    goalX(t) { return this.dir(t) * P.HL; }          // gol que o time t ataca
    inBox(x, z, t) {                                 // área defendida pelo time t
      return Math.abs(z) < P.BOX_W / 2 && x * -this.dir(t) > P.HL - P.BOX_D && Math.abs(x) < P.HL + 1;
    }
    nearest(list, x, z) {
      let best = null, bd = 1e9;
      for (const p of list) { const d = hyp(p.x - x, p.z - z); if (d < bd) { bd = d; best = p; } }
      return best;
    }

    // ---------- posse e chutes ----------
    give(p) {
      const b = this.ball;
      b.owner = p; b.lastTouch = p; b.shot = null; b.spin = 0; b.reserved = null; b.target = null; p.think = .12 + this.random() * .15; p.holdT = 0;
      if (p.team === this.userTeam && !p.keeper) this.ctrl = p;
      if (p.team === this.userTeam && p.keeper) this.ctrl = p;
    }
    release(p, vx, vy, vz, spin) {
      const b = this.ball;
      if (b.owner === p) b.owner = null;
      b.lastTouch = p; b.vx = vx; b.vy = vy; b.vz = vz; b.spin = spin || 0; b.kickCool = .12; b.reserved = null; b.shot = null; b.target = null;
      p.touchCool = .4;
      if (this.ctrl && this.ctrl.keeper && this.ctrl === p) this.pickControl(true);
    }
    action(p, anim, dur, side) { p.anim = anim; p.animT = 0; p.animDur = dur; p.animSide = side || 1; p.drib = null; }

    // velocidade inicial para um passe rasteiro chegar com vEnd
    groundSpeed(d, vEnd) {
      let v = vEnd, s = 0; const h = .03;
      for (let i = 0; i < 200 && s < d; i++) { v += (1.8 + .012 * v * v) * h; s += v * h; }
      return Math.min(v, 32);
    }
    bestReceiver(p, dirx, dirz, long) {
      let best = null, bs = -1e9;
      const dl = hyp(dirx, dirz) || 1;
      for (const o of this.players) {
        if (o.team !== p.team || o === p || o.off) continue;
        const dx = o.x - p.x, dz = o.z - p.z, d = hyp(dx, dz);
        if (d < 2.5 || d > (long ? 60 : 38)) continue;
        const cos = (dx * dirx + dz * dirz) / d / dl;
        if (cos < .35) continue;
        const s = cos * 34 - Math.abs(d - (long ? 30 : 13)) * .45 + this.openness(o) * 1.3 + (o.keeper ? -12 : 0);
        if (s > bs) { bs = s; best = o; }
      }
      return best;
    }
    openness(p) {
      let m = 12;
      for (const o of this.players) if (o.team !== p.team && !o.off) m = Math.min(m, hyp(o.x - p.x, o.z - p.z));
      return m;
    }
    pass(p, kind, aimX, aimZ, forced) {
      const b = this.ball;
      if (b.owner !== p) return false;
      const dx = aimX || Math.sin(p.h), dz = aimZ || Math.cos(p.h);
      const dir = this.dir(p.team);
      let long = kind === 'long';
      let cross = long && p.x * dir > 24 && Math.abs(p.z) > 15;
      let target = forced || null;
      if (cross && !target) {
        const mates = this.active(p.team).filter(o => o !== p && !o.keeper && o.x * dir > 34 && Math.abs(o.z) < 16);
        target = mates.sort((a, c) => this.openness(c) - this.openness(a))[0] || null;
      }
      if (!target) target = this.bestReceiver(p, dx, dz, long);
      let tx, tz;
      if (target) { tx = target.x; tz = target.z; }
      else if (cross) { tx = dir * (P.HL - 9); tz = -Math.sign(p.z) * 2; }
      else { const d = long ? 32 : 13, l = hyp(dx, dz) || 1; tx = p.x + dx / l * d; tz = p.z + dz / l * d; }
      let d = hyp(tx - b.x, tz - b.z);
      const eta = long ? .6 + d / 36 : d / 14;
      if (target) { tx += target.vx * eta * .8; tz += target.vz * eta * .8; }
      if (kind === 'through' && target) { tx += dir * 7; }
      if (cross && !target) { tx = dir * (P.HL - 9); tz = -Math.sign(p.z) * 2; }
      tx = clamp(tx, -P.HL + 1.5, P.HL - 1.5); tz = clamp(tz, -P.HW + 1.5, P.HW - 1.5);
      const err = (100 - p.ovr) * .0016;
      const ang = Math.atan2(tx - b.x, tz - b.z) + FB.rand(-err, err);
      d = hyp(tx - b.x, tz - b.z);
      if (long) {
        const T = cross ? .55 + d / 45 : .55 + d / 34;
        const h = d / T * (1 + d * .0042);
        this.release(p, Math.sin(ang) * h, G * T / 2 * 1.02, Math.cos(ang) * h);
        this.action(p, 'kick', .42, 1);
      } else {
        const v = this.groundSpeed(d, kind === 'through' ? 6 : 9);
        this.release(p, Math.sin(ang) * v, 0, Math.cos(ang) * v);
        this.action(p, 'pass', .3, 1);
      }
      p.h = ang;
      b.target = target; this.passT = 0;
      this.stats.passes[p.team]++;
      this.emit('kick', { power: long ? .6 : .3 });
      if (target && target.team === this.userTeam && !target.keeper) this.ctrl = target;
      return true;
    }

    shoot(p, power, aimZ) {
      const b = this.ball;
      if (b.owner !== p) return false;
      const dir = this.dir(p.team), gx = dir * P.HL, k = this.keeper(1 - p.team);
      let zt = aimZ && Math.abs(aimZ) > .25 ? aimZ * 3.25 : (k.z > 0 ? -1 : 1) * FB.rand(1.6, 3.1);
      const d = hyp(gx - b.x, zt - b.z);
      const press = this.openness(p) < 1.8 ? 1.4 : 1;
      const skill = (105 - p.ovr) / 100;
      zt += FB.rand(-1, 1) * skill * (d * .11) * press * (.6 + power);
      let yt = .25 + power * 1.75 + FB.rand(-.25, .5) * skill * 2;
      if (power > .9) yt += FB.rand(.2, 1.7);
      const speed = 17 + power * 15;
      const t = d / speed * (1 + d * .0055);
      let vy = clamp((yt - b.y + .5 * G * t * t) / t, -1, 13);
      const h = d / t * (1 + d * .006);
      const ang = Math.atan2(gx - b.x, zt - b.z);
      this.release(p, Math.sin(ang) * h, vy, Math.cos(ang) * h, 0);
      this.action(p, 'kick', .45, p.num % 4 === 0 ? -1 : 1);
      p.h = ang;
      b.shot = { team: p.team, by: p, rolled: false, counted: false };
      this.stats.shots[p.team]++;
      this.emit('kick', { power }); this.emit('shot', { player: p });
      return true;
    }

    // ---------- desarme ----------
    tackle(p, slide) {
      if (p.anim === 'slide' || p.anim === 'tackle' || p.anim === 'fall' || p.stun > 0 || p.keeper && this.ball.owner === p) return;
      const b = this.ball;
      if (hyp(b.x - p.x, b.z - p.z) < 4) p.h = Math.atan2(b.x + b.vx * .2 - p.x, b.z + b.vz * .2 - p.z);
      this.action(p, slide ? 'slide' : 'tackle', slide ? .95 : .45, 1);
      p.tackleDone = false;
      if (slide) { p.vx = Math.sin(p.h) * 9.5; p.vz = Math.cos(p.h) * 9.5; }
    }
    resolveTackle(p) {
      const slide = p.anim === 'slide', b = this.ball, o = b.owner;
      if (p.tackleDone || p.animT < (slide ? .12 : .1) || p.animT > (slide ? .6 : .3)) return;
      const fx = p.x + Math.sin(p.h) * (slide ? .9 : .6), fz = p.z + Math.cos(p.h) * (slide ? .9 : .6);
      const dBall = hyp(b.x - fx, b.z - fz);
      if (o && o.team === p.team) return;
      if (o && o.keeper && this.inBox(o.x, o.z, o.team)) return;
      const protectedByDribble = o && o.drib && o.drib.fooled.has(p.id);
      if (dBall < (slide ? 1.05 : .95) && b.y < .9 && !protectedByDribble) {
        p.tackleDone = true;
        let chance = o ? (slide ? .86 : .62) + (p.ovr - o.ovr) * .01 : 1;
        if (o && o.drib) chance *= p.readDribble > 0 ? 1.15 : .6;
        if (o && p.team !== this.userTeam) chance *= FB.DIFFICULTY[this.difficulty].tackle;
        if (this.random() < chance) {
          if (o) {
            o.drib = null; o.touchCool = .7;
            if (slide) { o.stun = .8; this.action(o, 'fall', .9); }
            else { o.stun = .35; o.anim = 'stumble'; o.animT = 0; o.animDur = .35; }
          }
          if (slide) {
            b.owner = null; b.lastTouch = p;
            b.vx = Math.sin(p.h) * 9 + FB.rand(-2, 2); b.vz = Math.cos(p.h) * 9 + FB.rand(-2, 2); b.vy = 1; b.kickCool = .15; b.reserved = null; b.shot = null;
          } else this.give(p);
          this.emit('tackle', { player: p });
          return;
        }
      }
      // errou a bola e acertou o adversário?
      const victim = this.players.find(v => v.team !== p.team && !v.off && hyp(v.x - fx, v.z - fz) < .7);
      if (victim && !p.tackleDone && (slide || victim === o)) {
        p.tackleDone = true;
        const behind = Math.abs(FB.angDiff(p.h, victim.h)) < 1.0;
        const chance = slide ? (behind ? .95 : .65) : (behind ? .4 : .12);
        if (this.random() < chance && !(victim.drib && victim.drib.fooled.has(p.id))) this.foul(p, victim, slide && behind);
      }
    }
    foul(off, victim, hard) {
      if (this.state !== 'play') return;
      this.stats.fouls[off.team]++;
      this.action(victim, 'fall', 1.3); victim.stun = 1.3;
      if (this.ball.owner) this.ball.owner = null;
      this.ball.vx *= .2; this.ball.vz *= .2;
      let card = null;
      const r = this.random();
      if (hard ? r < .55 : r < .12) {
        off.yellow++; card = 'amarelo';
        if ((off.yellow >= 2 || (hard && r < .04)) && !off.keeper && this.mode === 'match') { card = 'vermelho'; off.off = true; }
      }
      const pen = this.inBox(victim.x, victim.z, off.team);
      this.state = 'stopped'; this.stateT = 1.6;
      const x = victim.x, z = victim.z, team = victim.team;
      this.next = () => pen ? this.setPiece('penalty', team, this.goalX(team) - this.dir(team) * 11, 0) : this.setPiece('freekick', team, x, z);
      this.emit('whistle', {});
      this.emit('banner', { title: pen ? 'PÊNALTI!' : 'FALTA', sub: card ? `Cartão ${card}: ${off.name}` : off.name, card });
      if (off === this.ctrl && off.off) this.pickControl(true);
    }

    // ---------- bolas paradas ----------
    setPiece(type, team, x, z) {
      const b = this.ball, dir = this.dir(team);
      b.owner = null; b.shot = null; b.reserved = null; b.target = null; b.vx = b.vy = b.vz = 0; b.spin = 0;
      if (type === 'corner') this.stats.corners[team]++;
      for (const p of this.players) { p.vx = p.vz = 0; p.anim = null; p.stun = 0; p.drib = null; p.boost = 0; p.y = 0; }
      const place = (p, px, pz) => { p.x = clamp(px, -P.HL - 1, P.HL + 1); p.z = clamp(pz, -P.HW - 1, P.HW + 1); p.h = Math.atan2(x - p.x, z - p.z); };
      // formação base
      for (const p of this.players) {
        const d = this.dir(p.team);
        if (p.keeper) { place(p, -d * (P.HL - 1), 0); continue; }
        if (type === 'kickoff') place(p, d * (-P.HL + Math.min(p.hx, .7) * 72), p.hz * 27);
        else {
          const att = p.team === team;
          place(p, x * .6 + d * (p.hx - (att ? .42 : .6)) * 55, p.hz * 25 + z * .25);
        }
      }
      let taker;
      const outs = this.active(team).filter(p => !p.keeper);
      if (type === 'goalkick') taker = this.keeper(team);
      else if (type === 'kickoff') taker = outs[outs.length - 1];
      else if (type === 'penalty') taker = outs.slice().sort((a, c) => c.ovr - a.ovr)[0];
      else taker = this.nearest(outs, x, z);
      let support = outs.filter(p => p !== taker);

      if (type === 'kickoff') {
        const mate = support[support.length - 1];
        for (const p of this.players) {       // fora do círculo central
          if (p.team !== team && hyp(p.x, p.z) < 10) { p.x = -this.dir(p.team) * 10.5; }
        }
        place(mate, -dir * 1.2, 5);
      }
      if (type === 'corner') {
        const spots = [[7, 1.5], [9, -3], [11, 4], [6, -6], [14, 0]];
        support.slice(-5).forEach((p, i) => place(p, dir * (P.HL - spots[i][0]), spots[i][1]));
        const def = this.active(1 - team).filter(p => !p.keeper);
        def.slice(0, 6).forEach((p, i) => place(p, dir * (P.HL - (i < 5 ? spots[i][0] - 1.3 : 3)), i < 5 ? spots[i][1] + .7 : 2.5));
        const s = support[0]; place(s, x - dir * 7, z - Math.sign(z) * 7);
      }
      if (type === 'penalty') {
        for (const p of this.players) {
          if (p === taker || p.keeper) continue;
          const d = this.dir(team);
          place(p, d * (P.HL - 20 - (p.id % 3) * 1.8), ((p.id % 11) - 5) * 3.6 + (p.team ? 1.4 : 0));
        }
        place(this.keeper(1 - team), dir * (P.HL - .3), 0);
      }
      if (type === 'freekick') {
        const gx = this.goalX(team), d = hyp(gx - x, z);
        const def = this.active(1 - team).filter(p => !p.keeper);
        for (const p of def) if (hyp(p.x - x, p.z - z) < 9.5) place(p, p.x + dir * 10, p.z);
        if (d < 30) {                       // barreira
          const ux = (gx - x) / d, uz = -z / d;
          def.slice(0, 4).forEach((p, i) => place(p, x + ux * 9.15 - uz * (i - 1.5) * .62, z + uz * 9.15 + ux * (i - 1.5) * .62));
          support.slice(-3).forEach((p, i) => place(p, dir * (P.HL - 10 - i), (i - 1) * 7 + 2));
        }
      }
      if (type === 'throw' || type === 'freekick') {
        const s = this.nearest(support, x, z);
        if (s) place(s, x + dir * 2, z - Math.sign(z || 1) * 7);
        for (const p of this.active(1 - team)) if (!p.keeper && hyp(p.x - x, p.z - z) < 3) place(p, p.x + dir * 4, p.z - Math.sign(z || 1) * 3);
      }

      // cobrador atrás da bola, virado para o lado certo
      let fx = dir, fz = 0;
      if (type === 'kickoff') { fx = -dir * .25; fz = 1; }
      if (type === 'throw') { fx = 0; fz = -Math.sign(z); }
      if (type === 'corner') { fx = -dir * .25; fz = -Math.sign(z); }
      if (type === 'freekick' || type === 'penalty') { fx = this.goalX(team) - x; fz = -z; }
      const l = hyp(fx, fz) || 1; fx /= l; fz /= l;
      const back = type === 'throw' ? .25 : type === 'penalty' ? 1.5 : .65;
      taker.x = x - fx * back; taker.z = z - fz * back; taker.h = Math.atan2(fx, fz);
      b.x = x; b.z = z; b.y = type === 'throw' ? 1.95 : R;
      if (type === 'throw') { this.action(taker, 'throw', 1); taker.throwing = false; }

      this.sp = { type, team, taker, x, z, t: 0 };
      this.state = 'setpiece'; this.charge = 0;
      if (team === this.userTeam) this.ctrl = taker;
      else if (this.userTeam !== null) this.ctrl = type === 'penalty' ? this.keeper(this.userTeam) : this.nearest(this.active(this.userTeam).filter(p => !p.keeper), x, z);
      this.emit('setpiece', { type, team, user: team === this.userTeam });
    }

    takeSetPiece(kind, power, aimX, aimZ) {
      const sp = this.sp, p = sp.taker, b = this.ball, dir = this.dir(sp.team);
      if (sp.type === 'throw') {
        if (kind === 'shoot') kind = 'pass';
        const target = this.bestReceiver(p, aimX || 0, aimZ || -Math.sign(sp.z), false) || this.nearest(this.active(sp.team).filter(o => o !== p), p.x, p.z);
        const dx = target.x - b.x, dz = target.z - b.z, d = Math.min(hyp(dx, dz), kind === 'long' ? 28 : 18), l = hyp(dx, dz) || 1;
        const T = .5 + d / 30;
        b.owner = null; b.lastTouch = p; b.vx = dx / l * d / T; b.vz = dz / l * d / T; b.vy = G * T / 2 - 1.95 / T; b.kickCool = .15; b.target = target; this.passT = 0;
        p.throwing = true; p.animT = 0; p.animDur = .35; p.touchCool = 1;
        if (target.team === this.userTeam) this.ctrl = target;
      } else {
        b.owner = p; b.y = R;
        if (kind === 'shoot') {
          if (sp.type === 'penalty') {
            this.shootPenalty(p, power, aimZ);
          } else if (sp.type === 'freekick') {
            this.shoot(p, Math.min(power, .85), aimZ);
            const d = Math.abs(dir * P.HL - sp.x);
            if (d < 32) { b.vy += 2.2; b.vx *= .9; b.vz *= .9; }
          } else if (sp.type === 'kickoff') this.pass(p, 'pass', aimX, aimZ);
          else this.pass(p, 'long', aimX || dir, aimZ);
        } else if (sp.type === 'penalty') this.shootPenalty(p, .45, aimZ);
        else if (sp.type === 'kickoff') this.pass(p, kind, aimX || -dir * .3, aimZ || 1);
        else this.pass(p, kind, aimX || dir * (sp.type === 'corner' ? -.2 : 1), aimZ || (sp.type === 'corner' ? -Math.sign(sp.z) : 0));
      }
      this.emit('kick', { power: .5 });
      if (this.state === 'setpiece') { this.state = 'play'; this.sp = null; }
    }

    shootPenalty(p, power, aimZ) {
      const b = this.ball, dir = this.dir(p.team), gx = dir * P.HL, k = this.keeper(1 - p.team);
      const skill = (100 - p.ovr) / 100;
      let zt = clamp(aimZ || 0, -1, 1) * 3.2 + FB.rand(-1, 1) * (skill + power * .25);
      const yt = .2 + power * power * 2.5 + FB.rand(-.15, .25);
      const d = hyp(gx - b.x, zt - b.z), speed = 19 + power * 8, t = d / speed * 1.08;
      const vy = (yt - b.y + .5 * G * t * t) / t;
      const ang = Math.atan2(gx - b.x, zt - b.z), h = d / t * 1.04;
      b.owner = p; this.release(p, Math.sin(ang) * h, vy, Math.cos(ang) * h);
      p.h = ang; this.action(p, 'kick', .45, 1);
      b.shot = { team: p.team, by: p, rolled: false, counted: false, penalty: true };
      this.stats.shots[p.team]++;
      this.emit('kick', { power }); this.emit('shot', { player: p });
      // goleiro escolhe o lado
      if (k.team === this.userTeam) { k.penWait = .3; }
      else {
        const guess = this.random() < FB.DIFFICULTY[this.difficulty].antecipa ? clamp(zt / 3, -1, 1) : FB.pick([-.85, 0, .85]);
        this.dive(k, guess * 2.7);
      }
      this.state = this.pens ? 'pen_flight' : 'play'; this.stateT = 2.4; this.sp = null;
    }

    dive(k, z) {
      const dz = z - k.z;
      if (Math.abs(dz) < .7) { this.action(k, 'catch', .7); return; }
      const facing = Math.atan2(this.dir(k.team), 0);
      k.h = facing;                        // lado = esquerda(+1) ou direita(-1) do goleiro
      this.action(k, 'dive', .95, -Math.sign(dz) * Math.sign(Math.sin(facing)));
      k.diveV = clamp(dz / .42, -6.6, 6.6); k.diveDir = Math.sign(dz);
    }
    keeperMotion(k, dt) {
      if (k.anim === 'dive') k.z += k.diveV * Math.max(0, 1 - k.animT / .7) * dt;
    }

    // ---------- disputa de pênaltis ----------
    startShootout() {
      this.pens = { score: [0, 0], shots: [[], []], turn: 0 };
      this.nextPenalty();
    }
    nextPenalty() {
      const t = this.pens.turn, order = this.active(t).filter(p => !p.keeper).sort((a, b) => b.ovr - a.ovr);
      const taker = order[this.pens.shots[t].length % order.length];
      // todos batem no mesmo gol
      const gx = this.goalX(t), d = Math.sign(gx);
      this.setPiece('penalty', t, gx - d * 11, 0);
      for (const p of this.players) if (!p.keeper) { p.x = d * (14 + (p.idx % 5) * 1.6); p.z = (p.team ? 1 : -1) * (2 + p.idx * 1.1); p.h = d * Math.PI / 2; }
      const k = this.keeper(1 - t), other = this.keeper(t);
      k.x = gx - d * .3; k.z = 0; k.h = -d * Math.PI / 2;
      other.x = gx - d * 16; other.z = 18;
      this.sp.taker = taker; this.sp.x = gx - d * 11;
      this.ball.x = this.sp.x; this.ball.z = 0;
      taker.x = gx - d * 12.6; taker.z = .35; taker.h = d * Math.PI / 2;
      if (this.userTeam !== null) this.ctrl = t === this.userTeam ? taker : k;
      this.penDir = d;
    }
    penaltyResult(goal) {
      const s = this.pens, t = s.turn;
      s.shots[t].push(goal); if (goal) s.score[t]++;
      this.state = 'pen_result'; this.stateT = 2.2;
      this.emit('banner', { title: goal ? 'GOL!' : 'PERDEU!', sub: `${this.teams[0].short} ${s.score[0]} x ${s.score[1]} ${this.teams[1].short}` });
      this.emit(goal ? 'penaltyGoal' : 'penaltyMiss', {});
      const n = [s.shots[0].length, s.shots[1].length], rem = [Math.max(0, 5 - n[0]), Math.max(0, 5 - n[1])];
      let over = s.score[0] > s.score[1] + rem[1] || s.score[1] > s.score[0] + rem[0];
      if (n[0] >= 5 && n[0] === n[1] && s.score[0] !== s.score[1]) over = true;
      s.over = over; s.turn = 1 - t;
    }

    // ---------- treino ----------
    setupTraining(drill) {
      this.drill = drill;
      const keep = { dribles: [3, 3], livre: [4, 0], faltas: [6, 5], escanteios: [7, 7] }[drill] || [3, 3];
      for (const p of this.players) p.off = !(p.keeper && p.team === 1) && !(!p.keeper && p.team === this.userTeam && p.idx > 10 - keep[0]) && !(!p.keeper && p.team !== this.userTeam && p.idx >= 1 && p.idx <= keep[1]);
      this.resetTraining();
    }
    resetTraining() {
      const t = this.userTeam, d = this.dir(t);
      for (const p of this.players) { p.vx = p.vz = 0; p.anim = null; p.stun = 0; p.drib = null; p.touchCool = 0; }
      this.ball.spin = 0;
      if (this.drill === 'faltas') { this.setPiece('freekick', t, d * (P.HL - FB.rand(19, 27)), FB.rand(-14, 14)); return; }
      if (this.drill === 'escanteios') { this.setPiece('corner', t, d * P.HL, (this.random() < .5 ? -1 : 1) * P.HW); return; }
      const mates = this.active(t).filter(p => !p.keeper);
      mates.forEach((p, i) => { p.x = d * (i ? 16 + i * 3 : 12); p.z = i ? (i % 2 ? 1 : -1) * (8 + i * 3) : 0; p.h = d * Math.PI / 2; });
      this.active(1 - t).filter(p => !p.keeper).forEach((p, i) => { p.x = d * (21 + i * 7); p.z = (i - 1) * 5; p.h = -d * Math.PI / 2; });
      const k = this.keeper(1 - t); k.x = d * (P.HL - 1); k.z = 0;
      const a = mates[mates.length - 1] && mates[0];
      this.state = 'play'; this.sp = null;
      this.ball.x = a.x + d * .6; this.ball.z = a.z; this.ball.y = R; this.ball.vx = this.ball.vy = this.ball.vz = 0;
      this.give(a);
    }

    pickControl(auto) {
      if (this.userTeam === null) return;
      const b = this.ball;
      const list = this.active(this.userTeam).filter(p => !p.keeper);
      if (!list.length) return;
      if (b.owner && b.owner.team === this.userTeam) { this.ctrl = b.owner; return; }
      const tx = b.x + b.vx * .5, tz = b.z + b.vz * .5;
      const sorted = list.slice().sort((a, c) => hyp(a.x - tx, a.z - tz) - hyp(c.x - tx, c.z - tz));
      this.ctrl = !auto && sorted[0] === this.ctrl ? sorted[1] || sorted[0] : sorted[0];
      this.switchCool = 1;
    }

    // ---------- comandos do usuário ----------
    command(c, input) {
      const p = this.ctrl, b = this.ball;
      if (!p) return;
      const ax = input.mx, az = input.mz;
      if (this.state === 'setpiece') {
        if (this.sp.team === this.userTeam && this.sp.t > .5 && (c.c === 'pass' || c.c === 'long' || c.c === 'shoot' || c.c === 'through'))
          this.takeSetPiece(c.c, c.power === undefined ? .6 : c.power, ax, az);
        return;
      }
      if (this.state !== 'play') return;
      if (c.c === 'switch') { if (!(b.owner && b.owner.team === this.userTeam)) this.pickControl(false); return; }
      if (p.stun > 0 || p.off) return;
      if (b.owner === p) {
        if (p.drib && c.c === 'dribble') {   // toque duplo troca o drible em andamento
          if (c.gesture === 'double' && !p.drib.released) { p.h = p.drib.h0; FB.startDribble(this, p, this.dribbleKey(p, c, input), { x: ax, z: az }); }
          return;
        }
        if (c.c === 'pass' || c.c === 'through' || c.c === 'long') this.pass(p, c.c, ax, az);
        else if (c.c === 'shoot') {
          if (p.keeper) this.pass(p, 'long', this.dir(p.team), az);
          else this.shoot(p, c.power === undefined ? .6 : c.power, Math.abs(az) > .2 ? az : 0);
        } else if (c.c === 'dribble' && !p.keeper) {
          this.stats.dribbles[p.team]++;
          FB.startDribble(this, p, this.dribbleKey(p, c, input), hyp(ax, az) > .2 ? { x: ax, z: az } : null);
        }
      } else {
        if (c.c === 'tackle') this.tackle(p, input.sprint);
        else if ((c.c === 'shoot' || c.c === 'pass' || c.c === 'long') && hyp(b.x - p.x, b.z - p.z) < 2.6) {
          p.buffer = { c, t: .5, ax, az };    // chute/passe de primeira
        }
      }
    }
    dribbleKey(p, c, input) {
      const f = { x: Math.sin(p.h), z: Math.cos(p.h) };
      return FB.chooseDribble(c.gesture, { f: input.mx * f.x + input.mz * f.z, l: input.mx * f.z - input.mz * f.x });
    }

    // ---------- atualização ----------
    step(dt, input) {
      input = input || { mx: 0, mz: 0, sprint: false, cmds: [] };
      this.input = input;
      this.time += dt;
      const b = this.ball;
      if (this.done) return;
      // ao apertar DRIBLE o jogador mantém a frente que tinha antes de mexer no analógico
      const c0 = this.ctrl, cmds = input.cmds || [];
      const pressing = input.drib || cmds.some(c => c.c === 'dribble');
      if (pressing && !this.wasDrib && c0 && b.owner === c0 && !c0.drib && c0.refH !== undefined) c0.h = c0.refH;
      this.wasDrib = !!input.drib;
      for (const c of cmds) this.command(c, input);
      if (this.switchCool > 0) this.switchCool -= dt;

      for (const p of this.players) {
        if (p.anim) { p.animT += dt; if (p.animT >= p.animDur && !p.drib && !(p.anim === 'throw' && this.state === 'setpiece')) { if (p.anim !== 'celebrate') p.anim = null; } }
        if (p.stun > 0) p.stun -= dt;
        if (p.touchCool > 0) p.touchCool -= dt;
        if (p.boost > 0) p.boost -= dt;
        if (p.readDribble > 0) p.readDribble -= dt;
      }

      if (this.state === 'setpiece') return this.stepSetPiece(dt, input);
      if (this.state === 'stopped') { this.stateT -= dt; this.physics(dt); if (this.stateT <= 0) this.next(); return; }
      if (this.state === 'goal') return this.stepGoal(dt);
      if (this.state === 'halftime' || this.state === 'fulltime') return;
      if (this.state === 'pen_flight') {
        this.stateT -= dt;
        const k = this.keeper(1 - this.pens.turn);
        if (k.team === this.userTeam && k.penWait > 0) {
          k.penWait -= dt;
          if (Math.abs(input.mz) > .35) { this.dive(k, Math.sign(input.mz) * 2.8); k.penWait = 0; }
        }
        this.keeperMotion(k, dt);
        this.physics(dt);
        if (this.state === 'pen_flight') {
          const missed = b.x * this.penDir > P.HL + .2 || this.stateT <= 0 || b.owner || (b.shot && b.shot.saved) || b.vx * this.penDir < -1;
          if (missed) this.penaltyResult(false);
        }
        return;
      }
      if (this.state === 'pen_result') {
        this.stateT -= dt; this.physics(dt);
        if (this.stateT <= 0) {
          if (this.pens.over) this.finish(); else this.nextPenalty();
        }
        return;
      }

      // --- jogo rolando ---
      if (this.mode === 'match') {
        this.clock += dt * 45 / (this.minutes * 30);
        if (b.owner) this.stats.possession[b.owner.team] += dt;
        const limit = this.half * 45;
        if (this.clock >= limit && (Math.abs(b.x) < 28 || this.clock >= limit + 3)) return this.endHalf();
      }
      if (this.userTeam !== null) this.autoSwitch(dt);

      for (const p of this.players) {
        if (p.off) continue;
        this.movePlayer(p, dt, input);
      }
      this.separate();
      for (const p of this.players) if (!p.off && (p.anim === 'slide' || p.anim === 'tackle')) { this.resolveTackle(p); if (this.state !== 'play') return; }
      this.physics(dt);
      if (this.state !== 'play') return;
      this.touches(dt);
    }

    autoSwitch(dt) {
      const b = this.ball;
      if (b.owner && b.owner.team === this.userTeam) { this.ctrl = b.owner; return; }
      if (this.passT !== undefined) this.passT += dt;
      const c = this.ctrl;
      if (!c || c.off || c.keeper) { this.pickControl(true); return; }
      if (this.switchCool > 0 || (b.target && b.target.team === this.userTeam && this.passT < 2)) return;
      const best = this.nearest(this.active(this.userTeam).filter(p => !p.keeper), b.x + b.vx * .4, b.z + b.vz * .4);
      if (best && best !== c && hyp(c.x - b.x, c.z - b.z) > hyp(best.x - b.x, best.z - b.z) + 9) { this.ctrl = best; this.switchCool = 1.2; }
    }

    stepSetPiece(dt, input) {
      const sp = this.sp, p = sp.taker;
      sp.t += dt;
      if (sp.team === this.userTeam) {
        if (hyp(input.mx, input.mz) > .3 && sp.type !== 'penalty') p.h = Math.atan2(input.mx, input.mz);
        this.charge = input.charging || 0;
      }
      const user = sp.team === this.userTeam;
      const wait = user ? 12 : sp.type === 'penalty' ? 2.6 : 1.5;
      if (sp.t > wait) {
        const d = Math.abs(this.goalX(sp.team) - sp.x);
        if (sp.type === 'penalty') this.takeSetPiece('shoot', FB.rand(.3, .75), 0, FB.pick([-.85, -.6, .6, .85, 0]));
        else if (sp.type === 'freekick' && d < 30 && Math.abs(sp.z) < 22) this.takeSetPiece('shoot', FB.rand(.55, .8), 0, FB.pick([-.8, .8]));
        else if (sp.type === 'corner' || sp.type === 'goalkick') this.takeSetPiece(sp.type === 'goalkick' && this.random() < .5 ? 'pass' : 'long', .6, 0, 0);
        else this.takeSetPiece('pass', .5, 0, 0);
      }
    }

    movePlayer(p, dt, input) {
      let want = { x: 0, z: 0, sprint: false, face: null };
      const isCtrl = p === this.ctrl;
      if (p.keeper && !(isCtrl && this.ball.owner === p)) FB.AI.keeper(this, p, dt, want);
      else if (p.keeper) { this.holdBall(p, dt, want, input); }
      else if (isCtrl) {
        const m = hyp(input.mx, input.mz);
        want.x = input.mx; want.z = input.mz; want.sprint = input.sprint;
        const b = this.ball;
        if (input.drib && b.owner === p) {        // analógico vira só o modificador do drible
          const s = hyp(p.vx, p.vz) > .5 ? 1 : 0;
          want.x = Math.sin(p.h) * s; want.z = Math.cos(p.h) * s; want.face = p.h;
        }
        if (m < .15 && b.target === p && !b.owner) FB.AI.chase(this, p, want);
        this.charge = input.charging || 0;
      } else FB.AI.outfield(this, p, dt, want);

      if (!input.drib || !isCtrl) p.refH = p.refH === undefined ? p.h : p.refH + FB.angDiff(p.h, p.refH) * Math.min(1, dt * 3.5);
      if (p.drib) { FB.updateDribble(this, p, dt); }
      else if (p.anim === 'slide') { const f = Math.exp(-dt * 2.6); p.vx *= f; p.vz *= f; }
      else if (p.anim === 'dive') { p.vz = p.diveV * Math.max(0, 1 - p.animT / .7); p.vx = 0; }
      else if (p.stun > 0 || p.anim === 'fall') { const f = Math.exp(-dt * 3); p.vx *= f; p.vz *= f; }
      else {
        const has = this.ball.owner === p;
        const sprint = want.sprint && p.stamina > .08;
        let max = (sprint ? 8.1 : 5.7) * (.86 + p.ovr / 600);
        if (has) max *= .9;
        if (p.boost > 0) max *= 1.2;
        if (p.anim === 'kick' || p.anim === 'pass' || p.anim === 'tackle') max *= .45;
        if (this.userTeam !== null && p.team !== this.userTeam) max *= FB.DIFFICULTY[this.difficulty].speed;
        const m = hyp(want.x, want.z), k = m > 1 ? 1 / m : 1;
        const rate = Math.min(1, dt * (m > .1 ? 7.5 : 10));
        p.vx += (want.x * k * max - p.vx) * rate; p.vz += (want.z * k * max - p.vz) * rate;
        p.stamina = clamp(p.stamina + dt * (sprint && m > .3 ? -.09 : .055), 0, 1);
        let face = want.face;
        if (face === null) face = m > .12 ? Math.atan2(want.x, want.z) : (has ? p.h : Math.atan2(this.ball.x - p.x, this.ball.z - p.z));
        if (p.anim !== 'kick' && p.anim !== 'pass' && p.anim !== 'tackle')
          p.h += FB.angDiff(face, p.h) * Math.min(1, dt * (has ? 9 : 13));
      }
      p.x = clamp(p.x + p.vx * dt, -P.HL - 2.5, P.HL + 2.5);
      p.z = clamp(p.z + p.vz * dt, -P.HW - 2, P.HW + 2);
    }

    holdBall(k, dt, want, input) {
      k.holdT = (k.holdT || 0) + dt;
      want.x = input.mx * .4; want.z = input.mz * .4;
      if (k.holdT > 5) this.pass(k, 'pass', this.dir(k.team), 0);
    }

    separate() {
      const a = this.players;
      for (let i = 0; i < a.length; i++) for (let j = i + 1; j < a.length; j++) {
        const p = a[i], q = a[j];
        if (p.off || q.off) continue;
        let dx = q.x - p.x, dz = q.z - p.z; const d2 = dx * dx + dz * dz;
        if (d2 > .36 || d2 === 0) continue;
        if ((p.drib && p.drib.fooled.has(q.id)) || (q.drib && q.drib.fooled.has(p.id))) continue;
        const d = Math.sqrt(d2), push = (.6 - d) / 2; dx /= d; dz /= d;
        p.x -= dx * push; p.z -= dz * push; q.x += dx * push; q.z += dz * push;
      }
    }

    physics(dt) {
      const b = this.ball;
      if (b.kickCool > 0) b.kickCool -= dt;
      if (b.reserveT > 0) { b.reserveT -= dt; if (b.reserveT <= 0) b.reserved = null; }
      const o = b.owner;
      if (o) {
        if (o.keeper && this.inBox(o.x, o.z, o.team)) {
          b.x = o.x + Math.sin(o.h) * .35; b.z = o.z + Math.cos(o.h) * .35; b.y = 1.15;
          b.vx = o.vx; b.vz = o.vz; b.vy = 0;
        } else if (!o.drib) {
          const s = hyp(o.vx, o.vz), phase = (o.rigPhase = (o.rigPhase || 0) + dt * (4 + s * 1.3));
          const d = .5 + Math.abs(Math.sin(phase * .5)) * Math.min(.55, s * .075);
          const tx = o.x + Math.sin(o.h) * d, tz = o.z + Math.cos(o.h) * d, k = Math.min(1, dt * 16);
          b.x += (tx - b.x) * k + o.vx * dt * .7; b.z += (tz - b.z) * k + o.vz * dt * .7; b.y += (R - b.y) * k;
          b.vx = o.vx; b.vz = o.vz; b.vy = 0;
        }
        this.checkLines(b.x, b.z);
        return;
      }
      const N = 4, h = dt / N;
      for (let i = 0; i < N; i++) {
        const px = b.x;
        const sp = hyp(b.vx, b.vy, b.vz);
        const drag = .0115 * sp * h;
        b.vx -= b.vx * drag; b.vy -= b.vy * drag; b.vz -= b.vz * drag;
        if (b.spin) { const vx = b.vx; b.vx += -b.vz * b.spin * h; b.vz += vx * b.spin * h; b.spin *= 1 - h * .6; }
        if (b.y > R + .005 || b.vy > .3) b.vy -= G * h;
        else {
          b.y = R; b.vy = 0;
          const s = hyp(b.vx, b.vz);
          if (s > 0) { const n = Math.max(0, s - 1.8 * h) / s; b.vx *= n; b.vz *= n; }
        }
        b.x += b.vx * h; b.y += b.vy * h; b.z += b.vz * h;
        if (b.y < R) { b.y = R; if (b.vy < -1.2) { b.vy *= -.56; b.vx *= .84; b.vz *= .84; } else b.vy = 0; }
        this.posts(b);
        if (this.keeperSave(b)) return;
        this.net(b, px);
        if (this.checkLines(b.x, b.z, px)) return;
      }
    }

    posts(b) {
      if (Math.abs(Math.abs(b.x) - P.HL) > .5) return;
      const gx = Math.sign(b.x) * P.HL, min = .07 + R;
      const bounce = (nx, ny, nz) => {
        const dot = b.vx * nx + b.vy * ny + b.vz * nz;
        if (dot < 0) { b.vx -= 1.65 * dot * nx; b.vy -= 1.65 * dot * ny; b.vz -= 1.65 * dot * nz; if (dot < -3) this.emit('post', {}); }
      };
      for (const pz of [-P.GOAL_W / 2, P.GOAL_W / 2]) {
        const dx = b.x - gx, dz = b.z - pz, d = hyp(dx, dz);
        if (d < min && d > 0 && b.y < P.GOAL_H + .1) { bounce(dx / d, 0, dz / d); b.x = gx + dx / d * min; b.z = pz + dz / d * min; }
      }
      if (Math.abs(b.z) < P.GOAL_W / 2) {
        const dx = b.x - gx, dy = b.y - P.GOAL_H, d = hyp(dx, dy);
        if (d < min && d > 0) { bounce(dx / d, dy / d, 0); b.x = gx + dx / d * min; b.y = P.GOAL_H + dy / d * min; }
      }
    }
    net(b, px) {
      const hw = P.GOAL_W / 2, ax = Math.abs(b.x);
      if (ax <= P.HL || ax > P.HL + 3) return;
      const inside = Math.abs(b.z) < hw && b.y < P.GOAL_H && Math.abs(px) > P.HL - .05;
      if (inside) {
        if (ax > P.HL + 2.05) { b.x = Math.sign(b.x) * (P.HL + 2.05); b.vx *= -.1; b.vz *= .4; }
        if (Math.abs(b.z) > hw - .15) { b.z = Math.sign(b.z) * (hw - .15); b.vz *= -.2; }
      } else if (Math.abs(b.z) < hw + .1 && Math.abs(b.z) > hw - .2 && b.y < P.GOAL_H && ax < P.HL + 2.2) { b.vz *= -.2; }
    }

    keeperSave(b) {
      const s = b.shot;
      if (!s || s.rolled) return false;
      const k = this.keeper(1 - s.team);
      if (k.off) return false;
      const diving = k.anim === 'dive';
      const reach = diving ? 1.55 * Math.min(1, k.animT / .25) + .35 : .95;
      const cz = k.z + (diving ? k.diveDir * .7 * Math.min(1, k.animT / .3) : 0);
      if (Math.abs(b.x - k.x) > .65 || Math.abs(b.z - cz) > reach || b.y > (diving ? 2.45 : 2.35)) return false;
      s.rolled = true;
      const speed = hyp(b.vx, b.vy, b.vz);
      let skill = .62 + (k.ovr - 70) * .011;
      if (k.team !== this.userTeam) skill *= FB.DIFFICULTY[this.difficulty].keeper + .08;
      const chance = clamp(skill + .25 - Math.max(0, speed - 18) * .022 - Math.abs(b.z - k.z) * .05, .15, .97) * (s.penalty ? .6 : 1);
      if (this.random() > chance) return false;
      s.saved = true;
      this.stats.onTarget[s.team]++; s.counted = true;
      b.lastTouch = k;
      this.emit('save', { player: k });
      if (speed < 21 && Math.abs(b.z - k.z) < 1.1 && !s.penalty) { this.give(k); if (!diving) this.action(k, 'catch', .6); }
      else {
        b.vx = -Math.sign(b.vx) * FB.rand(3, 8); b.vz = (b.z - k.z >= 0 ? 1 : -1) * FB.rand(5, 10); b.vy = FB.rand(1, 5);
        b.kickCool = .25; k.touchCool = .8;
      }
      return true;
    }

    checkLines(x, z, px) {
      if (this.state !== 'play' && this.state !== 'pen_flight') return false;
      const b = this.ball, ax = Math.abs(x);
      if (ax > P.HL + R) {
        const side = Math.sign(x);
        if (Math.abs(z) < P.GOAL_W / 2 && b.y < P.GOAL_H && (px === undefined || Math.abs(px) <= P.HL + .6)) {
          this.goal(this.dir(0) === side ? 0 : 1); return true;
        }
        if (this.state === 'pen_flight') return false;
        if (Math.abs(z) < P.GOAL_W / 2 + .2 && b.y < P.GOAL_H + .2 && ax < P.HL + 2.3) { if (!b.owner) return false; }
        const def = this.dir(0) === side ? 1 : 0;          // quem defende essa linha de fundo
        const last = b.lastTouch ? b.lastTouch.team : 1 - def;
        this.out(last === def ? 'corner' : 'goalkick', last === def ? 1 - def : def, side * (last === def ? P.HL - .2 : P.HL - 5.5), last === def ? Math.sign(z || 1) * (P.HW - .2) : Math.sign(z || 1) * 5);
        return true;
      }
      if (Math.abs(z) > P.HW + R && this.state === 'play') {
        const last = b.lastTouch ? b.lastTouch.team : 0;
        this.out('throw', 1 - last, clamp(x, -P.HL + .5, P.HL - .5), Math.sign(z) * P.HW);
        return true;
      }
      return false;
    }
    out(type, team, x, z) {
      if (this.mode === 'training') { this.state = 'stopped'; this.stateT = .9; this.next = () => this.resetTraining(); return; }
      this.ball.owner = null;
      this.state = 'stopped'; this.stateT = .9;
      this.next = () => this.setPiece(type, team, x, z);
      this.emit('whistle', {});
      this.emit('banner', { title: { corner: 'ESCANTEIO', goalkick: 'TIRO DE META', throw: 'LATERAL' }[type], sub: this.teams[team].name, small: true });
    }

    goal(team) {
      if (this.state === 'pen_flight') {
        this.ball.shot = null; this.penaltyResult(true); return;
      }
      const b = this.ball, by = b.lastTouch;
      b.owner = null;
      this.score[team]++;
      if (b.shot && b.shot.team === team && !b.shot.counted) this.stats.onTarget[team]++;
      b.shot = null;
      const own = by && by.team !== team;
      let scorer = by && !own ? by : this.nearest(this.active(team).filter(p => !p.keeper), b.x, b.z);
      this.scorers.push({ team, name: own ? by.name + ' (contra)' : scorer.name, minute: Math.max(1, Math.ceil(this.clock)) });
      this.state = 'goal'; this.stateT = 4.2; this.celebrant = scorer; this.kickoffTeam = 1 - team;
      for (const p of this.active(team)) if (!p.keeper) this.action(p, 'celebrate', 9);
      this.emit('goal', { team, name: own ? by.name + ' (contra)' : scorer.name });
    }
    stepGoal(dt) {
      this.stateT -= dt;
      const s = this.celebrant, sx = Math.sign(this.goalX(s.team)) * 44, sz = s.z >= 0 ? 26 : -26;
      for (const p of this.players) {
        if (p.off) continue;
        let tx = p.x, tz = p.z, v = 0;
        if (p === s) { tx = sx; tz = sz; v = 6.5; }
        else if (p.team === s.team && !p.keeper) { tx = s.x - Math.sign(s.x) * (1 + p.idx % 3); tz = s.z + (p.idx - 5) * .5; v = 6; }
        const dx = tx - p.x, dz = tz - p.z, d = hyp(dx, dz);
        if (d > 1.2 && v) { p.vx = dx / d * v; p.vz = dz / d * v; p.h = Math.atan2(dx, dz); } else { p.vx = p.vz = 0; }
        p.x += p.vx * dt; p.z += p.vz * dt;
      }
      const b = this.ball, px = b.x;
      b.vx *= 1 - dt * 2; b.vz *= 1 - dt * 2; if (b.y > R) b.vy -= G * dt;
      b.x += b.vx * dt; b.y = Math.max(R, b.y + b.vy * dt); b.z += b.vz * dt; this.net(b, px);
      if (this.stateT <= 0) {
        for (const p of this.players) p.anim = null;
        if (this.mode === 'training') this.resetTraining();
        else this.setPiece('kickoff', this.kickoffTeam, 0, 0);
      }
    }

    endHalf() {
      const b = this.ball; b.owner = null; b.vx = b.vz = b.vy = 0;
      for (const p of this.players) { p.vx = p.vz = 0; p.anim = null; p.drib = null; }
      if (this.half === 1) {
        this.state = 'halftime'; this.clock = 45;
        this.emit('whistle', { n: 2 }); this.emit('halftime', {});
      } else {
        this.clock = 90; this.emit('whistle', { n: 3 });
        if (this.knockout && this.score[0] === this.score[1]) {
          this.mode = 'penalties';
          this.emit('banner', { title: 'PÊNALTIS', sub: 'Empate no tempo normal' });
          this.startShootout();
        } else this.finish();
      }
    }
    secondHalf() { if (this.state !== 'halftime') return; this.half = 2; this.clock = 45; this.setPiece('kickoff', 1, 0, 0); this.emit('whistle', {}); }
    finish() {
      this.state = 'fulltime'; this.done = true;
      this.emit('fulltime', { score: this.score.slice(), pens: this.pens ? this.pens.score.slice() : null });
    }

    // disputa de bola solta
    touches() {
      const b = this.ball, o = b.owner;
      if (o) return;
      if (b.kickCool > 0) return;
      let best = null, bd = 1e9;
      for (const p of this.players) {
        if (p.off || p.touchCool > 0 || p.stun > 0 || p.anim === 'fall' || p.anim === 'dive') continue;
        if (b.reserved && p !== b.reserved && b.y < 1.2) {
          if (b.reserved.team !== p.team && b.reserved.drib && b.reserved.drib.fooled.has(p.id)) continue;
          if (hyp(p.x - b.x, p.z - b.z) > .45) continue;
        }
        const hands = p.keeper && this.inBox(b.x, b.z, p.team) && !(b.lastTouch && b.lastTouch.team === p.team && b.lastTouch !== p);
        const reach = hands ? 1.25 : b.reserved === p ? 1.3 : b.target === p ? 1.2 : .7;
        const top = hands ? 2.5 : b.reserved === p ? .9 : 2.25;   // no chapéu/caneta, espera a bola descer
        const d = hyp(p.x + p.vx * .05 - b.x, p.z + p.vz * .05 - b.z);
        if (d < reach && b.y < top && d < bd) { bd = d; best = p; }
      }
      if (!best) return;
      const p = best, speed = hyp(b.vx - p.vx, b.vz - p.vz);
      const hands = p.keeper && this.inBox(b.x, b.z, p.team) && !(b.lastTouch && b.lastTouch.team === p.team && b.lastTouch !== p);
      if (b.shot && b.shot.team !== p.team && p.keeper) return;       // defesa tratada em keeperSave
      if (b.shot && !b.shot.counted && p.keeper) { b.shot.counted = true; }
      if (hands) { this.give(p); this.action(p, 'catch', .5); return; }
      if (b.y > 1.25) return this.header(p);
      const intended = b.target === p || b.reserved === p;
      if (speed > (intended ? 27 : 17) && this.random() < (intended ? .35 : .7)) {   // desvio
        b.vx *= -.18; b.vz *= .3; b.vx += FB.rand(-3, 3); b.vz += FB.rand(-3, 3); b.vy = FB.rand(0, 3);
        b.lastTouch = p; b.shot = null; b.kickCool = .15; p.touchCool = .3; return;
      }
      this.give(p);
      const buf = p.buffer;
      if (buf && buf.t > 0 && p === this.ctrl) {
        p.buffer = null;
        b.x = p.x + Math.sin(p.h) * .5; b.z = p.z + Math.cos(p.h) * .5;
        if (buf.c.c === 'shoot') this.shoot(p, buf.c.power === undefined ? .6 : buf.c.power, buf.az);
        else this.pass(p, buf.c.c, buf.ax, buf.az);
      }
    }
    header(p) {
      const b = this.ball, dir = this.dir(p.team);
      this.action(p, 'header', .5);
      p.touchCool = .5; b.lastTouch = p; b.kickCool = .2; b.reserved = null; b.target = null; b.shot = null;
      const gx = dir * P.HL, dg = hyp(gx - p.x, p.z);
      if (dg < 15) {
        const zt = FB.rand(-3.4, 3.4), a = Math.atan2(gx - b.x, zt - b.z), v = FB.rand(13, 18);
        const t = dg / v; b.vx = Math.sin(a) * v; b.vz = Math.cos(a) * v; b.vy = (FB.rand(.2, 1.9) - b.y + .5 * G * t * t) / t;
        b.shot = { team: p.team, by: p, rolled: false, counted: false };
        this.stats.shots[p.team]++;
      } else {
        const mate = this.bestReceiver(p, dir, 0, false);
        const a = mate ? Math.atan2(mate.x - b.x, mate.z - b.z) : Math.atan2(dir, FB.rand(-1, 1));
        b.vx = Math.sin(a) * 11; b.vz = Math.cos(a) * 11; b.vy = 3; b.target = mate;
      }
      this.emit('kick', { power: .35 });
    }
  }
  FB.Match = Match;
})();
