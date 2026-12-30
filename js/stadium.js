// Estádio 3D: gramado, linhas, traves, redes, arquibancadas, torcida, refletores
'use strict';
(() => {
  const P = FB.PITCH;

  function canvasTex(w, h, draw) {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    draw(c.getContext('2d'), w, h);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
    return t;
  }
  FB.canvasTex = canvasTex;

  function pitchTexture() {
    const MX = 6, MZ = 5, S = 16;              // margem (m) e pixels por metro
    const W = (P.L + MX * 2) * S, H = (P.W + MZ * 2) * S;
    return canvasTex(W, H, g => {
      const X = x => (x + P.HL + MX) * S, Z = z => (z + P.HW + MZ) * S;
      g.fillStyle = '#2c7a32'; g.fillRect(0, 0, W, H);
      const n = 18, sw = P.L / n;
      for (let i = -1; i <= n; i++) {
        g.fillStyle = i % 2 ? '#2f8736' : '#38973e';
        g.fillRect(X(-P.HL + i * sw), 0, sw * S + 1, H);
      }
      for (let i = 0; i < 26000; i++) {          // textura da grama
        g.fillStyle = Math.random() < .5 ? 'rgba(0,0,0,.07)' : 'rgba(255,255,190,.07)';
        g.fillRect(Math.random() * W, Math.random() * H, 2, 5);
      }
      g.strokeStyle = g.fillStyle = 'rgba(255,255,255,.93)'; g.lineWidth = 0.14 * S;
      const rect = (x, z, w, h) => g.strokeRect(X(x), Z(z), w * S, h * S);
      const arc = (x, z, r, a, b) => { g.beginPath(); g.arc(X(x), Z(z), r * S, a, b); g.stroke(); };
      const dot = (x, z) => { g.beginPath(); g.arc(X(x), Z(z), 0.22 * S, 0, 7); g.fill(); };
      rect(-P.HL, -P.HW, P.L, P.W);
      g.beginPath(); g.moveTo(X(0), Z(-P.HW)); g.lineTo(X(0), Z(P.HW)); g.stroke();
      arc(0, 0, 9.15, 0, 7); dot(0, 0);
      for (const s of [-1, 1]) {
        rect(s > 0 ? P.HL - 16.5 : -P.HL, -20.16, 16.5, 40.32);
        rect(s > 0 ? P.HL - 5.5 : -P.HL, -9.16, 5.5, 18.32);
        dot(s * (P.HL - 11), 0);
        const a = Math.acos(5.5 / 9.15);
        if (s > 0) arc(P.HL - 11, 0, 9.15, Math.PI - a, Math.PI + a); else arc(-P.HL + 11, 0, 9.15, -a, a);
      }
      arc(-P.HL, -P.HW, 1, 0, Math.PI / 2); arc(P.HL, -P.HW, 1, Math.PI / 2, Math.PI);
      arc(P.HL, P.HW, 1, Math.PI, Math.PI * 1.5); arc(-P.HL, P.HW, 1, Math.PI * 1.5, Math.PI * 2);
    });
  }

  function goal(side) {
    const g = new THREE.Group(), hw = P.GOAL_W / 2, h = P.GOAL_H, depth = 2.2;
    const white = new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: 0x333333 });
    const post = (len, x, y, z, rx) => {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(.07, .07, len, 8), white);
      m.position.set(x, y, z); m.rotation.x = rx || 0; g.add(m);
    };
    post(h, 0, h / 2, -hw); post(h, 0, h / 2, hw); post(P.GOAL_W + .14, 0, h, 0, Math.PI / 2);
    const net = canvasTex(64, 64, c => {
      c.strokeStyle = 'rgba(255,255,255,.75)'; c.lineWidth = 3;
      c.strokeRect(0, 0, 64, 64);
    });
    net.wrapS = net.wrapT = THREE.RepeatWrapping;
    const panel = (w, ph, pos, rx, ry) => {
      const t = net.clone(); t.repeat.set(w * 4, ph * 4); t.needsUpdate = true;
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, ph),
        new THREE.MeshBasicMaterial({ map: t, transparent: true, side: THREE.DoubleSide, depthWrite: false, opacity: .7 }));
      m.position.set(...pos); m.rotation.order = 'YXZ'; m.rotation.set(rx, ry, 0); g.add(m);
    };
    panel(P.GOAL_W, h, [side * depth, h / 2, 0], 0, Math.PI / 2);            // fundo
    panel(P.GOAL_W, depth, [side * depth / 2, h, 0], -Math.PI / 2, Math.PI / 2); // teto
    panel(depth, h, [side * depth / 2, h / 2, -hw], 0, 0);
    panel(depth, h, [side * depth / 2, h / 2, hw], 0, 0);
    g.position.x = side * P.HL;
    return g;
  }

  function adTexture() {
    const ads = [['AURORA BANK', '#0b3d91'], ['VOLT ENERGIA', '#111111'], ['KICK+ SPORTS', '#b3122e'], ['NUVEM TELECOM', '#5b21b6'], ['BOLA DE OURO', '#8a6100'], ['SERRA ÁGUAS', '#046a5c']];
    return canvasTex(2048, 64, g => {
      const w = 2048 / ads.length;
      ads.forEach(([t, c], i) => {
        g.fillStyle = c; g.fillRect(i * w, 0, w, 64);
        g.fillStyle = '#fff'; g.font = 'bold 34px Arial'; g.textAlign = 'center'; g.textBaseline = 'middle';
        g.fillText(t, i * w + w / 2, 34, w - 24);
      });
    });
  }

  FB.buildStadium = (scene, quality) => {
    const root = new THREE.Group(); scene.add(root);
    const Q = FB.QUALITY[quality];

    scene.background = new THREE.Color(0x0a1226);
    scene.fog = new THREE.Fog(0x0a1226, 160, 340);
    root.add(new THREE.HemisphereLight(0xdfeaff, 0x335533, 1.35));
    const sun = new THREE.DirectionalLight(0xffffff, 1.9);
    sun.position.set(30, 60, 35);
    if (Q.shadows) {
      sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
      Object.assign(sun.shadow.camera, { left: -62, right: 62, top: 45, bottom: -45, near: 10, far: 160 });
      sun.shadow.bias = -0.0005;
    }
    root.add(sun);

    const ground = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), new THREE.MeshLambertMaterial({ color: 0x1b2130 }));
    ground.rotation.x = -Math.PI / 2; ground.position.y = -0.05; root.add(ground);
    const pitch = new THREE.Mesh(new THREE.PlaneGeometry(P.L + 12, P.W + 10), new THREE.MeshLambertMaterial({ map: pitchTexture() }));
    pitch.rotation.x = -Math.PI / 2; pitch.receiveShadow = true; root.add(pitch);

    root.add(goal(-1), goal(1));

    // bandeirinhas
    const flagMat = new THREE.MeshBasicMaterial({ color: 0xffcc00, side: THREE.DoubleSide });
    for (const x of [-P.HL, P.HL]) for (const z of [-P.HW, P.HW]) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(.03, .03, 1.5, 5), flagMat); pole.position.set(x, .75, z);
      const flag = new THREE.Mesh(new THREE.PlaneGeometry(.45, .3), flagMat); flag.position.set(x - Math.sign(x) * .23, 1.35, z);
      root.add(pole, flag);
    }

    // placas de publicidade
    const adTex = adTexture();
    const board = (len, x, z, ry) => {
      const t = adTex.clone(); t.needsUpdate = true; t.wrapS = THREE.RepeatWrapping; t.repeat.x = len / 60;
      const m = new THREE.Mesh(new THREE.PlaneGeometry(len, 1), new THREE.MeshBasicMaterial({ map: t }));
      m.position.set(x, .5, z); m.rotation.y = ry; root.add(m);
    };
    board(P.L + 10, 0, -P.HW - 4.6, 0);
    board(P.W + 8, -P.HL - 5.6, 0, Math.PI / 2);
    board(P.W + 8, P.HL + 5.6, 0, -Math.PI / 2);

    // arquibancadas + torcida (InstancedMesh = poucas chamadas de desenho)
    const concrete = new THREE.MeshLambertMaterial({ color: 0x39435a });
    const seats = [];
    const stand = (len, cx, cz, ry, rows) => {
      const g = new THREE.Group(); g.position.set(cx, 0, cz); g.rotation.y = ry;
      for (let r = 0; r < rows; r++) {
        const step = new THREE.Mesh(new THREE.BoxGeometry(len, 1.2 + r * .75, 1.3), concrete);
        step.position.set(0, (1.2 + r * .75) / 2, -r * 1.3); g.add(step);
        for (let x = -len / 2 + .5; x < len / 2 - .4; x += .75) {
          if (Math.abs((x + len) % 14) < 1) continue;   // corredores
          seats.push({ g, x, y: 1.2 + r * .75 + .35, z: -r * 1.3 });
        }
      }
      const back = new THREE.Mesh(new THREE.BoxGeometry(len, 5, .6), new THREE.MeshLambertMaterial({ color: 0x1d2538 }));
      back.position.set(0, rows * .75 + 1.5, -rows * 1.3); g.add(back);
      const roof = new THREE.Mesh(new THREE.BoxGeometry(len, .35, 7), new THREE.MeshLambertMaterial({ color: 0x8792a8 }));
      roof.position.set(0, rows * .75 + 4.6, -rows * 1.3 + 3); g.add(roof);
      root.add(g); g.updateMatrixWorld(true);
      return g;
    };
    stand(P.L + 14, 0, -P.HW - 8, 0, 16);
    stand(P.W + 12, -P.HL - 9, 0, Math.PI / 2, 14);
    stand(P.W + 12, P.HL + 9, 0, -Math.PI / 2, 14);
    // arquibancada do lado da câmera (baixa, para não tapar o jogo)
    const front = stand(P.L + 14, 0, P.HW + 9, Math.PI, 2);
    front.children[front.children.length - 1].visible = false;
    front.children[front.children.length - 2].visible = false;

    const count = Math.min(Q.crowd, seats.length);
    const crowd = new THREE.InstancedMesh(new THREE.BoxGeometry(.42, .7, .3), new THREE.MeshLambertMaterial({ emissive: 0x111111 }), count);
    const heads = new THREE.InstancedMesh(new THREE.BoxGeometry(.24, .26, .24), new THREE.MeshLambertMaterial(), count);
    const m = new THREE.Matrix4(), col = new THREE.Color(), v = new THREE.Vector3();
    const stride = seats.length / count;
    const colors = ['#e5e7eb', '#ef4444', '#2563eb', '#facc15', '#22c55e', '#111827', '#f97316', '#e5e7eb'];
    const skins = ['#f1c7a5', '#d9a175', '#a86f4a', '#6f4630'];
    const base = [];
    for (let i = 0; i < count; i++) {
      const s = seats[Math.floor(i * stride)];
      v.set(s.x, s.y, s.z).applyMatrix4(s.g.matrixWorld);
      base.push(v.clone());
      m.setPosition(v); crowd.setMatrixAt(i, m);
      crowd.setColorAt(i, col.set(FB.pick(colors)));
      m.setPosition(v.x, v.y + .48, v.z); heads.setMatrixAt(i, m);
      heads.setColorAt(i, col.set(FB.pick(skins)));
    }
    root.add(crowd, heads);

    // refletores
    const lampMat = new THREE.MeshBasicMaterial({ color: 0xf4f8ff, fog: false });
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const x = sx * (P.HL + 24), z = sz * (P.HW + 24);
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(.5, .8, 34, 6), concrete); pole.position.set(x, 17, z); root.add(pole);
      const panel = new THREE.Mesh(new THREE.BoxGeometry(7, 3.5, .5), lampMat);
      panel.position.set(x, 35, z); panel.lookAt(0, 0, 0); root.add(panel);
    }

    let excite = 0, time = 0, acc = 0;
    return {
      root, sun,
      cheer() { excite = 4; },
      update(dt) {
        time += dt; acc += dt;
        if (excite <= 0 || acc < 1 / 20) return;
        acc = 0; excite -= 1 / 20;
        for (let i = 0; i < count; i++) {
          const b = base[i], j = excite > 0 ? Math.max(0, Math.sin(time * 11 + i * 1.7)) * .35 : 0;
          m.setPosition(b.x, b.y + j, b.z); crowd.setMatrixAt(i, m);
          m.setPosition(b.x, b.y + .48 + j, b.z); heads.setMatrixAt(i, m);
        }
        crowd.instanceMatrix.needsUpdate = heads.instanceMatrix.needsUpdate = true;
      }
    };
  };
})();
