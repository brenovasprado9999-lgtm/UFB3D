// Renderização, laço principal, câmera e cenas de fundo
'use strict';
(() => {
  const P = FB.PITCH;
  let renderer, scene, camera, stadium, quality;
  let squad = null, ballMesh, ring, marker, show = null, last = 0, acc = 0, fpsT = 0, frames = 0, hudT = 0;
  const G = FB.game = { match: null, paused: false, cfg: null };
  const camPos = new THREE.Vector3(0, 30, 50), camLook = new THREE.Vector3();
  const want = new THREE.Vector3(), wantLook = new THREE.Vector3();

  function ballTexture() {
    return FB.canvasTex(256, 128, g => {
      g.fillStyle = '#fafafa'; g.fillRect(0, 0, 256, 128);
      g.fillStyle = '#15171c';
      for (let row = 0; row < 3; row++) for (let i = 0; i < 6; i++) {
        const x = i * 43 + (row % 2) * 21 + 10, y = 22 + row * 42;
        g.beginPath();
        for (let k = 0; k < 5; k++) { const a = k * 1.2566 - 1.57; g.lineTo(x + Math.cos(a) * 11, y + Math.sin(a) * 11); }
        g.fill();
      }
    });
  }

  function buildWorld() {
    if (renderer) { renderer.dispose(); renderer.domElement.remove(); }
    quality = FB.settings.quality;
    const Q = FB.QUALITY[quality];
    renderer = new THREE.WebGLRenderer({ antialias: Q.antialias, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, Q.pixelRatio));
    renderer.shadowMap.enabled = Q.shadows;
    document.getElementById('view').appendChild(renderer.domElement);
    scene = new THREE.Scene();
    camera = new THREE.PerspectiveCamera(34, 1, .3, 600);
    stadium = FB.buildStadium(scene, quality);
    ballMesh = new THREE.Mesh(new THREE.SphereGeometry(.15, 16, 12), new THREE.MeshLambertMaterial({ map: ballTexture(), emissive: 0x333333 }));
    ballMesh.castShadow = Q.shadows;
    const sh = new THREE.Mesh(new THREE.CircleGeometry(.17, 16).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0, transparent: true, opacity: .4, depthWrite: false }));
    scene.add(ballMesh, sh); ballMesh.userData.shadow = sh;
    ring = new THREE.Mesh(new THREE.RingGeometry(.55, .75, 28).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffc400, depthWrite: false }));
    marker = new THREE.Mesh(new THREE.ConeGeometry(.22, .4, 4), new THREE.MeshBasicMaterial({ color: 0xffc400 }));
    marker.rotation.x = Math.PI;
    scene.add(ring, marker);
    resize();
  }

  function resize() {
    const w = innerWidth || 800, h = innerHeight || 450;
    renderer.setSize(w, h);
    camera.aspect = w / h; camera.updateProjectionMatrix();
  }

  function clearSquads() {
    if (squad) { squad.dispose(); squad = null; }
    if (show) { show.squad.dispose(); show = null; }
  }

  G.keeperColors = kits => {
    const pool = ['#16a34a', '#f59e0b', '#db2777', '#0891b2', '#7c3aed', '#111827'];
    const out = [];
    for (let t = 0; t < 2; t++)
      out.push(pool.find(c => !out.includes(c) && kits.every(k => FB.colorDist(c, k.shirt) > 120)) || pool[t]);
    return out;
  };
  // uniformes: visitante usa reserva se as cores baterem
  G.autoKits = (a, b) => {
    const k0 = a.home;
    let k1 = b.home;
    if (FB.colorDist(k0.shirt, k1.shirt) < 130) k1 = b.away;
    if (FB.colorDist(k0.shirt, k1.shirt) < 130) k1 = b.home;
    return [k0, k1];
  };

  // ---------- cenas de fundo (menu e escolha de times) ----------
  G.showcase = (kind, teams, kits) => {
    G.match = null; FB.input.active = false;
    clearSquads();
    ring.visible = marker.visible = false;
    if (kind === 'menu') {
      const all = FB.allTeams();
      teams = [all[4 % all.length], all[0]];
      kits = [teams[0].home, teams[1].home];
    }
    const spots = kind === 'menu'
      ? [[0, 'pedalada', 2.6, .6], [0, 'celebrate', 6.2, -2.4], [0, 'run', -5, -6], [1, 'idle', 8.5, -5], [1, 'kick', -1.5, -3], [1, 'idle', -8, 0]]
      : [[0, 'idle', -.8, 0], [1, 'idle', .8, 0]];
    const list = spots.map((s, i) => {
      const t = teams[s[0]], d = t.players[10 - (i % 3)] || t.players[0];
      return { team: s[0], keeper: false, num: d.num, name: d.name, ovr: d.ovr, skin: d.skin, hair: d.hair };
    });
    const sq = FB.createSquadRenderer(scene, list, kits, G.keeperColors(kits), FB.QUALITY[quality].shadows, teams);
    show = {
      kind, squad: sq, t: 0,
      actors: spots.map((s, i) => ({ anim: s[1], x: s[2], z: s[3], h: kind === 'menu' ? Math.PI * .1 * (i - 2) : 0, vx: 0, vz: 0, num: list[i].num, animT: 0, animDur: 1, animSide: 1 }))
    };
    FB.audio.crowd(.03);
  };

  function updateShowcase(dt) {
    const s = show; s.t += dt;
    s.actors.forEach((a, i) => {
      const src = a.anim;
      const p = Object.assign({}, a);
      if (src === 'run') { p.anim = null; p.vx = Math.sin(a.h) * 4; p.vz = Math.cos(a.h) * 4; }
      else if (src === 'idle') p.anim = null;
      else { p.animDur = src === 'celebrate' ? 9 : src === 'kick' ? 1.6 : .8; p.animT = (s.t + i) % p.animDur; }
      if (s.kind === 'teams') p.h = Math.sin(s.t * .6 + i) * .5;
      FB.animate(s.squad.rigs[i], p, dt, s.t);
    });
    s.squad.commit();
    if (s.kind === 'menu') {
      const a = Math.sin(s.t * .12) * .7;
      want.set(Math.sin(a) * 11 - 1, 2.6, Math.cos(a) * 11);
      wantLook.set(-2.2, 1.3, -1);
      ballMesh.position.set(2.6 + Math.sin(s.t * 8) * .12, .16, 1.2);
    } else {
      const portrait = camera.aspect < 1;
      want.set(0, 1.35, portrait ? 11 : 7.2); wantLook.set(0, portrait ? -.6 : .95, 0);
      ballMesh.position.set(0, .15, .5);
    }
    ballMesh.userData.shadow.position.set(ballMesh.position.x, .02, ballMesh.position.z);
    camPos.copy(want); camLook.copy(wantLook);
  }

  // ---------- partida ----------
  G.startMatch = cfg => {
    if (quality !== FB.settings.quality) buildWorld();
    clearSquads();
    G.cfg = cfg;
    const kits = cfg.kits || G.autoKits(cfg.teams[0], cfg.teams[1]);
    const m = new FB.Match(Object.assign({
      minutes: FB.settings.minutes, difficulty: FB.settings.difficulty,
      onEvent: (n, d) => onEvent(m, n, d)
    }, cfg, { onEvent: (n, d) => onEvent(G.match, n, d) }));
    G.match = m; G.paused = false; acc = 0;
    squad = FB.createSquadRenderer(scene, m.players, kits, G.keeperColors(kits), FB.QUALITY[quality].shadows, cfg.teams);
    ring.visible = marker.visible = true;
    FB.input.clear(); FB.input.active = true;
    FB.ui.showHUD(m, kits);
    updateCamera(1, true);
    FB.audio.unlock(); FB.audio.crowd(.12); FB.audio.whistle();
    if (cfg.mode !== 'training' && cfg.mode !== 'penalties') FB.ui.banner({ title: 'COMEÇA O JOGO', sub: `${cfg.teams[0].name} x ${cfg.teams[1].name}` });
  };

  function onEvent(m, name, d) {
    // o construtor da partida pode emitir antes de G.match existir
    switch (name) {
      case 'kick': FB.audio.kick(d.power); break;
      case 'post': FB.audio.post(); break;
      case 'whistle': FB.audio.whistle(d.n || 1); break;
      case 'goal': FB.audio.goal(); FB.audio.whistle(); stadium.cheer(); FB.ui.banner({ title: 'GOOOL!', sub: d.name, goal: true }); break;
      case 'penaltyGoal': FB.audio.goal(); stadium.cheer(); break;
      case 'save': FB.ui.toast('Grande defesa!'); break;
      case 'banner': FB.ui.banner(d); break;
      case 'dribble': FB.ui.toast(d.name + (d.perfect ? ' — perfeito!' : '')); break;
      case 'beat': if (m && d.player.team === m.userTeam) FB.ui.toast('Passou pelo marcador!'); break;
      case 'halftime': setTimeout(() => G.match === m && FB.ui.halftime(m), 900); break;
      case 'fulltime': setTimeout(() => G.match === m && FB.ui.fulltime(m, d), 1400); break;
    }
  }

  G.pause = v => { if (!G.match || G.match.done) return; G.paused = v; FB.input.clear(); FB.input.active = !v; if (v) FB.ui.pause(G.match); else FB.ui.closeOverlay(); };
  G.resumeHalf = () => { FB.ui.closeOverlay(); FB.input.clear(); FB.input.active = true; G.match.secondHalf(); };
  G.stats = () => renderer.info.render;
  G.quit = () => { G.match = null; FB.input.active = false; FB.audio.crowd(.03); };

  // converte direção da tela para o campo, conforme a câmera
  function toWorld(sx, sy) {
    let fx = camLook.x - camPos.x, fz = camLook.z - camPos.z;
    const l = Math.hypot(fx, fz) || 1; fx /= l; fz /= l;
    return { x: -fz * sx + fx * sy, z: fx * sx + fz * sy };
  }

  function updateCamera(dt, snap) {
    const m = G.match, b = m.ball, portrait = camera.aspect < 1;
    const penalty = m.mode === 'penalties' || (m.sp && m.sp.type === 'penalty') || m.state === 'pen_flight' || m.state === 'pen_result';
    if (penalty) {
      const d = m.penDirCam = m.sp ? Math.sign(m.sp.x) : (m.penDirCam || 1);
      want.set(d * (P.HL - 25), 4.6, 0); wantLook.set(d * P.HL, .9, 0);
    } else {
      const C = { tv: [17, 31], perto: [10, 21], alta: [34, 38] }[FB.settings.camera] || [17, 31];
      const far = portrait ? 1.7 : 1;
      let x = FB.clamp(b.x + b.vx * .18, -44, 44), z = FB.clamp(b.z, -28, 28);
      if (m.state === 'goal' && m.celebrant) { x = m.celebrant.x; z = m.celebrant.z; }
      const zoom = m.state === 'goal' ? .55 : 1;
      want.set(x * .9, C[0] * zoom * far, z * .55 + C[1] * zoom * far);
      wantLook.set(x, 0, z * .7);
    }
    const k = snap ? 1 : 1 - Math.exp(-dt * 4.5);
    camPos.lerp(want, k); camLook.lerp(wantLook, k);
  }

  // nome do jogador controlado, logo acima da setinha
  const tagPos = new THREE.Vector3();
  function updateTag(c) {
    const el = document.getElementById('tag');
    if (!marker.visible || !c) { el.hidden = true; return; }
    camera.position.copy(camPos); camera.lookAt(camLook); camera.updateMatrixWorld();
    tagPos.set(c.x, marker.position.y + .35, c.z).project(camera);
    el.hidden = tagPos.z > 1 || Math.abs(tagPos.x) > 1 || Math.abs(tagPos.y) > 1.1;
    if (el.textContent !== c.name) el.textContent = c.name;
    el.style.transform = `translate(${(tagPos.x + 1) / 2 * innerWidth}px, ${(1 - tagPos.y) / 2 * innerHeight}px) translate(-50%, -100%)`;
  }

  function updateMatch(dt, raw) {
    const m = G.match;
    if (!G.paused) {
      const inp = FB.input.read();
      const w = toWorld(inp.sx, inp.sy);
      let cmds = inp.cmds;
      acc = Math.min(acc + dt, .2);
      while (acc >= 1 / 60) {
        m.step(1 / 60, { mx: w.x, mz: w.z, sprint: inp.sprint, drib: inp.drib, charging: inp.charging, cmds });
        cmds = []; acc -= 1 / 60;
        if (G.match !== m) return;
      }
      if (cmds.length) m.step(0, { mx: w.x, mz: w.z, sprint: inp.sprint, drib: inp.drib, charging: inp.charging, cmds });
      updateCamera(raw);
      m.players.forEach((p, i) => FB.animate(squad.rigs[i], p, dt, m.time));
      squad.commit();
      stadium.update(dt);
    }
    const b = m.ball;
    ballMesh.position.set(b.x, b.y + .04, b.z);
    ballMesh.rotation.x += b.vz * dt / .15; ballMesh.rotation.z -= b.vx * dt / .15;
    const sh = ballMesh.userData.shadow;
    sh.position.set(b.x, .03, b.z); sh.scale.setScalar(Math.max(.4, 1 - b.y * .12));
    const c = m.ctrl;
    ring.visible = marker.visible = !!c && !c.off && m.state !== 'goal';
    if (c) { ring.position.set(c.x, .04, c.z); marker.position.set(c.x, 2.6 + Math.sin(m.time * 5) * .07, c.z); marker.rotation.y += dt * 2; }
    updateTag(c);
    hudT += dt;
    if (hudT > .05) { hudT = 0; FB.ui.updateHUD(m, camera); }
  }

  function frame(t) {
    requestAnimationFrame(frame);
    const raw = Math.min(.1, (t - last) / 1000 || .016); last = t;
    if (G.match) updateMatch(raw, raw);
    else if (show) { updateShowcase(raw); stadium.update(raw); }
    camera.position.copy(camPos); camera.lookAt(camLook);
    renderer.render(scene, camera);
    frames++; fpsT += raw;
    if (fpsT > .5) { const el = document.getElementById('fps'); el.textContent = FB.settings.fps ? Math.round(frames / fpsT) + ' FPS' : ''; frames = 0; fpsT = 0; }
  }

  G.start = () => {
    try { buildWorld(); }
    catch (e) {
      document.getElementById('loading').innerHTML = '<p>Este aparelho ou navegador não conseguiu iniciar os gráficos 3D (WebGL). Atualize o Chrome e tente novamente.</p>';
      return;
    }
    FB.input.init(document.getElementById('controls'));
    addEventListener('resize', resize);
    document.addEventListener('visibilitychange', () => { if (document.hidden && G.match && !G.paused && G.match.state !== 'halftime') G.pause(true); });
    FB.ui.init();
    FB.ui.menu();
    document.getElementById('loading').remove();
    requestAnimationFrame(frame);
  };
})();
