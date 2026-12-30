// Jogadores 3D articulados (InstancedMesh) e animações procedurais
'use strict';
(() => {
  const SKINS = ['#f3cba8', '#e0a97c', '#b9804f', '#8d5a36', '#5e3b25'];
  const HAIRS = ['#17120f', '#3b2416', '#6b4423', '#c9a45c', '#222222'];
  const O = () => new THREE.Object3D();

  // esqueleto: cada junta é um Object3D; as "peças" são preenchidas por instâncias
  function skeleton() {
    const s = { root: O(), body: O(), hips: O(), spine: O(), head: O(), arm: [], leg: [], slots: [] };
    s.root.add(s.body); s.body.add(s.hips); s.hips.position.y = .93;
    s.hips.add(s.spine); s.spine.add(s.head); s.head.position.y = .62;
    const part = (joint, type, x, y, z, sx, sy, sz) => {
      const o = O(); o.position.set(x, y, z); o.scale.set(sx, sy, sz); joint.add(o); s.slots.push({ type, o });
    };
    part(s.hips, 'pelvis', 0, -.02, 0, .35, .19, .23);
    part(s.hips, 'belt', 0, .085, 0, .325, .035, .215);
    part(s.spine, 'torso', 0, .33, 0, .47, .54, .28);
    part(s.spine, 'collar', 0, .595, .005, .15, .15, .14);
    part(s.head, 'skin', 0, .02, 0, .115, .13, .115);       // pescoço
    part(s.head, 'ball', 0, .165, 0, .225, .265, .24);      // cabeça
    part(s.head, 'eye', .048, .18, .112, .03, .022, .02);
    part(s.head, 'eye', -.048, .18, .112, .03, .022, .02);
    part(s.head, 'ball', .112, .16, 0, .035, .065, .045);   // orelhas
    part(s.head, 'ball', -.112, .16, 0, .035, .065, .045);
    part(s.head, 'ball', 0, .14, .12, .035, .055, .04);     // nariz
    part(s.head, 'hair', 0, .165, -.008, .242, .282, .258);
    for (const side of [1, -1]) {                 // 0 = esquerda (+x), 1 = direita
      const sh = O(), el = O(), th = O(), kn = O(), ft = O();
      s.spine.add(sh); sh.position.set(side * .27, .52, 0); sh.add(el); el.position.y = -.29;
      part(sh, 'sleeve', -side * .025, -.025, 0, .14, .14, .145);      // ombro
      part(sh, 'sleeve', 0, -.09, 0, .13, .2, .13);
      part(sh, 'cuff', 0, -.18, 0, .122, .03, .122);
      part(sh, 'upper', 0, -.23, 0, .105, .17, .11);
      part(el, 'forearm', 0, -.12, 0, .092, .27, .092);
      part(el, 'hand', 0, -.295, .005, .075, .12, .06);
      if (side === 1) part(sh, 'armband', 0, -.125, 0, .14, .045, .14);
      s.hips.add(th); th.position.set(side * .11, -.06, 0); th.add(kn); kn.position.y = -.42; kn.add(ft); ft.position.y = -.4;
      part(th, 'shorts', 0, -.11, 0, .19, .28, .21);
      part(th, 'stripe', side * .091, -.11, 0, .012, .2, .045);
      part(th, 'thigh', 0, -.28, 0, .15, .3, .16);
      part(kn, 'skin', 0, -.005, .005, .115, .12, .12);                  // joelho
      part(kn, 'socks', 0, -.2, -.008, .14, .4, .155);                   // panturrilha
      part(kn, 'band', 0, -.075, -.004, .14, .045, .153);
      part(ft, 'boot', 0, -.015, .06, .125, .095, .27);
      part(ft, 'sole', 0, -.058, .062, .108, .022, .25);
      s.arm.push({ sh, el, side }); s.leg.push({ th, kn, ft, side });
    }
    return s;
  }

  // peça arredondada de altura 1 a partir de um perfil [raio, altura]
  const lathe = (pts, seg = 10, phi = 0) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg, phi);

  // camisa: u = 0,5 é o peito; as bordas da imagem são as costas
  function shirtTexture(team, kit) {
    return FB.canvasTex(512, 256, (g, w, h) => {
      g.fillStyle = kit.shirt; g.fillRect(0, 0, w, h);
      g.fillStyle = kit.shirt2;
      if (kit.pattern === 'listras') for (let x = 16; x < w; x += 64) g.fillRect(x, 0, 30, h);
      if (kit.pattern === 'aros') for (let y = 34; y < h; y += 72) g.fillRect(0, y, w, 32);
      if (kit.pattern === 'faixa') g.fillRect(0, 96, w, 52);
      for (const x of [w * .25 - 7, w * .75 - 7]) g.fillRect(x, 0, 14, h);   // recortes laterais
      g.fillRect(0, h - 10, w, 10);
      const sh = g.createLinearGradient(0, 0, 0, h);                          // volume
      sh.addColorStop(0, 'rgba(255,255,255,.12)'); sh.addColorStop(.45, 'rgba(0,0,0,0)'); sh.addColorStop(1, 'rgba(0,0,0,.18)');
      g.fillStyle = sh; g.fillRect(0, 0, w, h);
      // escudo no peito e patrocinador
      const c = team.crest;
      g.fillStyle = c.c1; g.strokeStyle = c.c2; g.lineWidth = 5;
      g.beginPath(); g.moveTo(270, 50); g.lineTo(304, 50); g.lineTo(304, 72); g.quadraticCurveTo(302, 88, 287, 96); g.quadraticCurveTo(272, 88, 270, 72); g.closePath(); g.fill(); g.stroke();
      g.font = 'bold 26px Arial'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.lineWidth = 6; g.strokeStyle = 'rgba(0,0,0,.55)'; g.strokeText('UF3D', 256, 132);
      g.fillStyle = '#ffffff'; g.fillText('UF3D', 256, 132);
    });
  }

  // nome e número nas costas
  function backTexture(name, num, color) {
    return FB.canvasTex(256, 256, g => {
      const full = String(name || '').trim();
      const label = (full.length <= 12 ? full : full.split(' ').pop()).toUpperCase();
      g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
      const dark = color !== '#ffffff';
      const text = (t, y, size, max) => {
        g.font = `900 ${size}px Arial`; g.lineWidth = size * .14;
        g.strokeStyle = dark ? 'rgba(255,255,255,.8)' : 'rgba(0,0,0,.65)'; g.strokeText(t, 128, y, max);
        g.fillStyle = color; g.fillText(t, 128, y, max);
      };
      text(label, 46, 46, 240);
      text(num, 158, 168, 220);
    });
  }

  // cria o conjunto de modelos para uma lista de jogadores [{team, keeper, num, name, skin, hair}]
  FB.createSquadRenderer = (scene, list, kits, keeperColors, shadows, teams) => {
    const group = new THREE.Group(); scene.add(group);
    const rigs = list.map(() => skeleton());
    const box = new THREE.BoxGeometry(1, 1, 1);
    const limb = lathe([[0, -.5], [.3, -.48], [.37, -.3], [.47, .1], [.5, .3], [.4, .46], [0, .5]]);
    const calf = lathe([[0, -.5], [.28, -.48], [.3, -.28], [.47, .12], [.5, .28], [.38, .46], [0, .5]]);
    const sph = new THREE.SphereGeometry(.5, 12, 10);
    const torsoGeo = lathe([[0, -.5], [.35, -.49], [.36, -.28], [.41, -.04], [.49, .2], [.49, .3], [.43, .41], [.22, .49], [0, .5]], 18, Math.PI);
    const boot = sph.clone().scale(1.08, 1.05, 1.05);
    const ring = new THREE.CylinderGeometry(.5, .5, 1, 12, 1, true);
    const collar = new THREE.TorusGeometry(.42, .09, 6, 14).rotateX(Math.PI / 2);
    // cabelos: curto, moicano, black power, longo e raspado
    const cap = (r, a) => new THREE.SphereGeometry(r, 12, 8, 0, Math.PI * 2, 0, a).rotateX(-.45);
    const join = geos => {
      const pos = [], nor = [];
      for (const g0 of geos) { const g = g0.toNonIndexed(); pos.push(...g.attributes.position.array); nor.push(...g.attributes.normal.array); }
      const out = new THREE.BufferGeometry();
      out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
      return out;
    };
    const HAIR_GEO = [
      cap(.52, 1.35),
      join([cap(.512, 1.05), new THREE.BoxGeometry(.2, .2, .72).translate(0, .46, -.04)]),
      new THREE.SphereGeometry(.66, 12, 9, 0, Math.PI * 2, 0, 1.45).rotateX(-.6).translate(0, .02, -.03),
      join([cap(.54, 1.45), new THREE.SphereGeometry(.42, 12, 10).scale(1.05, 1.1, .5).translate(0, -.18, -.33)]),
      cap(.505, 1.15)
    ];
    const leg = lathe([[0, -.5], [.44, -.5], [.48, -.1], [.5, .3], [.4, .47], [0, .5]], 12);   // calção com barra reta
    const GEO = { pelvis: leg, belt: ring, collar, shorts: leg, stripe: box, torso: torsoGeo, skin: limb, thigh: limb, upper: limb,
      ball: sph, eye: sph, sleeve: limb, cuff: ring, forearm: calf, hand: sph, armband: ring, socks: calf, band: ring, boot, sole: box };
    // capitão: melhor jogador de linha de cada time
    const captain = {};
    list.forEach((p, i) => { if (!p.keeper && (captain[p.team] === undefined || (p.ovr || 0) > (list[captain[p.team]].ovr || 0))) captain[p.team] = i; });
    const buckets = {};
    rigs.forEach((r, i) => r.slots.forEach(sl => {
      if (sl.type === 'armband' && captain[list[i].team] !== i) return;
      const hs = (list[i].hair + list[i].num) % 5;
      const key = sl.type === 'torso' ? (list[i].keeper ? 'torsoGK' : 'torso' + list[i].team) : sl.type === 'hair' ? 'hair' + hs : sl.type;
      (buckets[key] = buckets[key] || []).push({ i, o: sl.o, type: sl.type, hs });
    }));
    const col = new THREE.Color();
    const contrast = (a, b, c) => FB.colorDist(a, b) > 90 ? b : c;
    const colorOf = (i, type) => {
      const p = list[i], k = kits[p.team], gk = p.keeper ? keeperColors[p.team] : null;
      const skin = SKINS[p.skin % 5];
      const shorts = gk ? '#15171c' : k.shorts, socks = gk || k.socks;
      switch (type) {
        case 'pelvis': case 'shorts': return shorts;
        case 'belt': case 'stripe': return gk || contrast(shorts, k.shirt2, k.shirt);
        case 'collar': return gk ? '#15171c' : contrast(k.shirt, k.shirt2, k.shorts);
        case 'cuff': return gk ? '#15171c' : contrast(k.shirt, k.shirt2, k.shorts);
        case 'skin': case 'ball': case 'thigh': return skin;
        case 'eye': return '#1b120e';
        case 'hair': return HAIRS[p.hair % 5];
        case 'sleeve': return gk || k.shirt;
        case 'upper': case 'forearm': return gk || skin;
        case 'hand': return gk ? '#e8ff3a' : skin;
        case 'armband': return FB.colorDist(k.shirt, '#ffd60a') > 110 ? '#ffd60a' : '#111111';
        case 'socks': return socks;
        case 'band': return contrast(socks, k.shirt2, k.shirt);
        case 'boot': return ['#e8ff3a', '#111111', '#f5f5f5', '#ff4d5a', '#27c4ff'][p.num % 5];
        case 'sole': return p.num % 5 === 1 ? '#e5e7eb' : '#15171c';
        default: return '#ffffff';
      }
    };
    const meshes = Object.entries(buckets).map(([key, items]) => {
      const type = items[0].type, t = list[items[0].i].team;
      let mat;
      if (type === 'torso' && key !== 'torsoGK') mat = new THREE.MeshLambertMaterial({ map: shirtTexture(teams[t], kits[t]) });
      else mat = new THREE.MeshLambertMaterial({ side: type === 'hair' || type === 'cuff' || type === 'band' || type === 'belt' || type === 'armband' ? THREE.DoubleSide : THREE.FrontSide });
      const mesh = new THREE.InstancedMesh(type === 'hair' ? HAIR_GEO[items[0].hs] : GEO[type], mat, items.length);
      mesh.frustumCulled = false; mesh.castShadow = shadows;
      items.forEach((it, n) => {
        const c = key === 'torsoGK' ? keeperColors[list[it.i].team] : type === 'torso' ? '#ffffff' : colorOf(it.i, type);
        mesh.setColorAt(n, col.set(c));
      });
      group.add(mesh);
      return { mesh, items };
    });
    const numGeo = new THREE.PlaneGeometry(.31, .31);
    // sombra simples sob cada jogador
    const blob = FB.canvasTex(64, 64, g => {
      const gr = g.createRadialGradient(32, 32, 4, 32, 32, 30);
      gr.addColorStop(0, 'rgba(0,0,0,.45)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    });
    const blobGeo = new THREE.PlaneGeometry(1.4, 1.4).rotateX(-Math.PI / 2);
    const blobs = new THREE.InstancedMesh(blobGeo, new THREE.MeshBasicMaterial({ map: blob, transparent: true, depthWrite: false }), list.length);
    blobs.frustumCulled = false; group.add(blobs);
    const numbers = new THREE.Group(); group.add(numbers);
    const local = rigs.map((r, i) => {
      const p = list[i], k = kits[p.team];
      const shirt = p.keeper ? keeperColors[p.team] : k.shirt;
      const m = new THREE.Mesh(numGeo, new THREE.MeshBasicMaterial({ map: backTexture(p.name, p.num, FB.colorDist(shirt, '#ffffff') < 160 ? '#14213d' : '#ffffff'), transparent: true }));
      m.matrixAutoUpdate = false; numbers.add(m); r.number = m;
      // porte: altura e largura variam de jogador para jogador; goleiro é maior
      const height = 1.08 + ((p.num * 7) % 9 - 4) * .011 + (p.keeper ? .04 : 0);
      const wide = height * (1 + ((p.num * 5) % 7 - 3) * .016);
      r.root.scale.set(wide, height, wide); r.height = height;
      const o = O(); o.position.set(0, .36, -.152); o.rotation.y = Math.PI; r.spine.add(o); return o;
    });
    const m4 = new THREE.Matrix4();
    return {
      rigs, group,
      commit() {
        rigs.forEach((r, i) => {
          r.root.updateMatrixWorld(true);
          r.number.matrix.copy(local[i].matrixWorld); r.number.matrixWorldNeedsUpdate = true;
          r.number.visible = r.root.visible;
          m4.makeTranslation(r.root.position.x, .015 + i * .0002, r.root.position.z);
          blobs.setMatrixAt(i, m4);
        });
        blobs.instanceMatrix.needsUpdate = true;
        for (const { mesh, items } of meshes) {
          items.forEach((it, n) => mesh.setMatrixAt(n, rigs[it.i].root.visible ? it.o.matrixWorld : m4.makeScale(0, 0, 0)));
          mesh.instanceMatrix.needsUpdate = true;
        }
      },
      dispose() {
        scene.remove(group);
        group.traverse(o => { if (o.isMesh) { if (o.material.map) o.material.map.dispose(); o.material.dispose(); if (o.dispose) o.dispose(); } });
      }
    };
  };

  // ---------- animação ----------
  const TAU = Math.PI * 2;
  const bell = (t, a, b) => (t <= a || t >= b) ? 0 : Math.sin((t - a) / (b - a) * Math.PI);

  // p: estado do jogador; a: animador persistente
  FB.animate = (rig, p, dt, time) => {
    const speed = Math.hypot(p.vx, p.vz);
    const a = rig.anim || (rig.anim = { phase: Math.random() * TAU, cur: null });
    a.phase += dt * (speed > .3 ? 3.2 + speed * 1.45 : 0);
    const run = FB.clamp(speed / 8, 0, 1), sw = Math.sin(a.phase);
    // pose alvo: [rotX coxa E, rotX joelho E, coxa D, joelho D, coxa Z E, coxa Z D, ombro X E, ombro X D, ombro Z E, ombro Z D, cotovelo E, cotovelo D, tronco X, tronco Y, tronco Z, quadril Y(altura), corpo X, corpo Z, corpo Y(giro)]
    const amp = FB.clamp(speed / 5, 0, 1.15);
    const idle = Math.sin(time * 2 + p.num) * .03;
    const P = [
      -sw * .85 * amp - run * .15, (Math.max(0, Math.cos(a.phase)) * 1.6 * amp) + .06,
      sw * .85 * amp - run * .15, (Math.max(0, -Math.cos(a.phase)) * 1.6 * amp) + .06,
      .02, -.02,
      sw * .8 * amp, -sw * .8 * amp, .14 + idle, -.14 - idle,
      -.25 - run * .9, -.25 - run * .9,
      .04 + run * .28, sw * .12 * amp, 0,
      .93 + Math.abs(Math.cos(a.phase)) * .05 * amp, 0, 0, 0
    ];
    const t = p.animT || 0, d = p.animDur || 1, k = FB.clamp(t / d, 0, 1);
    const S = p.animSide || 1;                 // 1 = perna esquerda, -1 = direita
    const hipX = S > 0 ? 0 : 2, knee = S > 0 ? 1 : 3, hipZ = S > 0 ? 4 : 5;
    const oHipX = S > 0 ? 2 : 0, oKnee = S > 0 ? 3 : 1;
    let hard = false;
    switch (p.anim) {
      case 'kick': case 'pass': {
        const f = p.anim === 'kick' ? 1 : .55;
        const back = bell(k, 0, .45), fwd = bell(k, .3, 1);
        P[hipX] = (.9 * back - 1.45 * fwd) * f; P[knee] = 1.7 * back * f + .1;
        P[oHipX] = -.15; P[oKnee] = .3; P[12] = -.08 * fwd + .2 * back; P[13] = -S * .35 * (back - fwd) * f;
        P[8] = .9 * f; P[9] = -.9 * f; hard = true; break;
      }
      case 'slide': {
        const e = FB.smooth(k / .2) * (1 - FB.smooth((k - .8) / .2));
        P[16] = -1.25 * e; P[15] = .93 - .68 * e; P[0] = -.35 * e; P[1] = .1; P[2] = .25 * e; P[3] = 1.4 * e;
        P[8] = 1.1 * e; P[9] = -1.1 * e; P[12] = .35 * e; hard = true; break;
      }
      case 'tackle': {
        const e = bell(k, 0, 1);
        P[hipX] = -1.15 * e; P[knee] = .15; P[oHipX] = .35 * e; P[oKnee] = .6 * e; P[12] = .3 * e; P[15] = .93 - .14 * e; hard = true; break;
      }
      case 'fall': {
        const e = FB.smooth(k / .3) * (1 - FB.smooth((k - .75) / .25));
        P[16] = 1.45 * e; P[15] = .93 - .7 * e; P[6] = P[7] = -2.4 * e; P[1] = .8 * e; P[3] = .4 * e; hard = true; break;
      }
      case 'stumble': {
        const e = bell(k, 0, 1);
        P[17] = .5 * e * S; P[12] = .45 * e; P[8] = 1.4 * e; P[9] = -1.4 * e; P[hipZ] = S * .5 * e; P[15] = .93 - .2 * e; break;
      }
      case 'dive': {
        const e = FB.smooth(k / .35) * (1 - FB.smooth((k - .8) / .2));
        P[17] = -S * 1.35 * e; P[6] = P[7] = -2.9 * e; P[8] = .25; P[9] = -.25; P[10] = P[11] = -.1; P[0] = P[2] = .1; P[1] = P[3] = .25 * e; hard = true; break;
      }
      case 'catch': P[6] = P[7] = -1.35; P[10] = P[11] = -.6; break;
      case 'throw': {
        const e = FB.smooth(k);
        P[6] = P[7] = -3.0 + e * 2.0 * (p.throwing ? 1 : 0); P[10] = P[11] = -.7 + .5 * e; P[12] = p.throwing ? .4 * e - .2 : -.2; hard = true; break;
      }
      case 'header': { const e = bell(k, 0, 1); P[12] = -.4 * bell(k, 0, .5) + .7 * bell(k, .4, 1); P[8] = 1.1 * e; P[9] = -1.1 * e; P[1] = P[3] = .7 * e; break; }
      case 'celebrate': {
        const s = Math.sin(time * 9 + p.num);
        if (speed < 1) { P[1] = P[3] = .3 + .3 * s; P[15] = .93 + Math.max(0, s) * .22; }
        P[8] = 2.5 + .25 * s; P[9] = -2.5 - .25 * s; P[6] = P[7] = -.1; P[10] = P[11] = -.4; P[12] = -.15; break;
      }
      // ----- dribles -----
      case 'pedalada': {                        // pernas circulam alternadas sobre a bola
        const c1 = bell(k, 0, .5), c2 = bell(k, .5, 1);
        P[0] = -.9 * c1; P[4] = .65 * Math.sin(k * 2 * TAU) * (k < .5 ? 1 : 0); P[1] = .7 * c1 + .2;
        P[2] = -.9 * c2; P[5] = .65 * Math.sin(k * 2 * TAU) * (k >= .5 ? 1 : 0); P[3] = .7 * c2 + .2;
        P[14] = .22 * Math.sin(k * TAU * 2); P[15] = .86; P[8] = .7; P[9] = -.7; break;
      }
      case 'corte': case 'corteSeco': {
        const e = bell(k, 0, .75), deep = p.anim === 'corteSeco' ? 1.35 : 1;
        P[hipZ] = -S * .55 * e * deep; P[hipX] = -.7 * e; P[knee] = .5 * e; P[oKnee] = .7 * e;
        P[17] = -S * .22 * e * deep; P[14] = S * .2 * e; P[15] = .93 - .14 * e * deep; P[8] = .8; P[9] = -.8; break;
      }
      case 'elastico': {                        // empurra para fora e puxa para dentro
        const out = bell(k, 0, .5), inn = bell(k, .38, .95);
        P[hipX] = -.75 * Math.max(out, inn); P[hipZ] = S * .7 * out - S * .6 * inn; P[knee] = .45;
        P[17] = -S * .2 * out + S * .25 * inn; P[14] = -S * .3 * out + S * .3 * inn; P[15] = .84; P[8] = 1; P[9] = -1; break;
      }
      case 'caneta': {
        const e = bell(k, 0, .55); P[hipX] = -1.0 * e; P[knee] = .1; P[12] = .25; P[15] = .93 - .1 * e; P[8] = .5; P[9] = -.5; break;
      }
      case 'giro': {                             // roleta: corpo completa 360°
        P[18] = -S * TAU * FB.smooth(k); P[0] = -.5 * bell(k, 0, .55); P[2] = -.5 * bell(k, .4, 1);
        P[1] = P[3] = .55; P[8] = 1.2; P[9] = -1.2; P[15] = .87; hard = true; break;
      }
      case 'chapeu': {
        const up = bell(k, 0, .4);
        P[hipX] = -1.5 * up; P[knee] = .9 * up; P[12] = -.18 * up + .2 * bell(k, .4, 1); P[15] = .93 + .12 * bell(k, .35, .75);
        P[8] = 1.1; P[9] = -1.1; P[6] = P[7] = -.4 * up; break;
      }
      case 'finta': {                            // corpo vai para um lado e sai para o outro
        const fake = bell(k, 0, .55), go = bell(k, .45, 1);
        P[14] = -S * .55 * fake + S * .25 * go; P[17] = -S * .18 * fake; P[hipZ] = S * .45 * fake; P[13] = S * .4 * fake - S * .3 * go;
        P[15] = .93 - .16 * fake; P[1] = P[3] = .5; P[8] = .8; P[9] = -.8; break;
      }
      case 'mudanca': {
        const e = bell(k, 0, .8);
        P[12] = .45 * e; P[15] = .93 - .2 * e; P[hipX] = -.9 * e; P[knee] = .9 * e; P[oHipX] = .6 * e; P[8] = 1.1; P[9] = -1.1; break;
      }
    }
    // transição suave entre poses
    if (!a.cur) a.cur = P.slice();
    const blend = 1 - Math.exp(-dt * (hard ? 40 : 18));
    for (let i = 0; i < P.length; i++) {
      if (i === 18) a.cur[i] = P[i];
      else a.cur[i] += (P[i] - a.cur[i]) * blend;
    }
    const c = a.cur, L = rig.leg, A = rig.arm;
    L[0].th.rotation.set(c[0], 0, c[4]); L[0].kn.rotation.x = c[1];
    L[1].th.rotation.set(c[2], 0, c[5]); L[1].kn.rotation.x = c[3];
    L[0].ft.rotation.x = -c[1] * .25; L[1].ft.rotation.x = -c[3] * .25;
    A[0].sh.rotation.set(c[6], 0, c[8]); A[1].sh.rotation.set(c[7], 0, c[9]);
    A[0].el.rotation.x = c[10]; A[1].el.rotation.x = c[11];
    rig.spine.rotation.set(c[12], c[13], c[14]);
    rig.hips.position.y = c[15];
    rig.body.rotation.set(c[16], c[18], c[17]);
    rig.root.position.set(p.x, p.y || 0, p.z);
    rig.root.rotation.y = p.h;
    rig.root.visible = !p.off;
  };
})();
