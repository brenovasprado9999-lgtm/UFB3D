// Telas, menus e placar
'use strict';
(() => {
  const $ = id => document.getElementById(id);
  const G = () => FB.game;
  const esc = s => FB.esc(s);
  let screen, overlay, hud, actions = {}, bannerTimer = 0, toastTimer = 0, sel = null;

  function paint(el, html, map) {
    el.innerHTML = html; el.hidden = false; el.scrollTop = 0;
    el._actions = map || {};
  }
  function onClick(e) {
    const t = e.target.closest('[data-act]');
    if (!t || t.disabled) return;
    const fn = this._actions && this._actions[t.dataset.act];
    if (fn) { FB.audio.unlock(); FB.audio.click(); fn(t.dataset.arg, t); }
  }
  const btn = (act, label, cls = '', arg = '') => `<button class="btn ${cls}" data-act="${act}" data-arg="${esc(arg)}">${label}</button>`;
  const head = (title, back = 'back') => `<header class="head">${btn(back, '‹ Voltar', 'ghost')}<h2>${title}</h2><span></span></header>`;
  const crest = (t, s) => FB.crestSVG(t, s);
  const logo = s => `<img src="img/icon-192.png" width="${s}" height="${s}" alt="UF3D">`;

  function enter(html, map, scene) {
    hud.hidden = true; $('controls').hidden = true; overlay.hidden = true; $('banner').className = '';
    G().quit();
    paint(screen, html, map);
    if (scene !== false) G().showcase('menu');
  }

  // ---------- menu principal ----------
  function menu() {
    enter(`
      <div class="menu">
        <div class="brand">${logo(76)}<div><h1>ULTIMATE<br><em>FOOTBALL 3D</em></h1></div></div>
        <p class="slogan">Sinta a emoção de cada partida!</p>
        <nav>
          ${btn('play', 'Jogar', 'primary big')}
          ${btn('career', 'Modo carreira', 'big')}
          ${btn('tourney', 'Torneio', 'big')}
          ${btn('training', 'Treinamento', 'big')}
          ${btn('pens', 'Pênaltis', 'big')}
          ${btn('clubs', 'Clubes', 'big')}
          ${btn('settings', 'Configurações', 'big')}
          ${btn('help', 'Controles e dribles', 'big')}
        </nav>
      </div>`, {
      play: () => teamSelect('match'), career, tourney, training, pens: () => teamSelect('penalties'),
      clubs, settings: () => settings(), help: () => help()
    });
  }

  // ---------- escolha dos times ----------
  function teamSelect(mode) {
    const all = FB.allTeams();
    if (!sel) sel = { ids: [all[0].id, all[1].id], alt: [null, null] };
    sel.ids = sel.ids.map((id, i) => all.some(t => t.id === id) ? id : all[i].id);
    const teams = () => sel.ids.map(FB.getTeam);
    const kits = () => {
      const t = teams(), auto = G().autoKits(t[0], t[1]);
      return t.map((x, i) => sel.alt[i] === null ? auto[i] : sel.alt[i] ? x.away : x.home);
    };
    const panel = i => {
      const t = teams()[i], k = kits()[i];
      return `<section class="team">
        <small>${i ? 'VISITANTE' : 'MANDANTE (você)'}</small>
        <div class="picker">${btn('prev', '‹', 'round', i)}<div>${crest(t, 60)}</div>${btn('next', '›', 'round', i)}</div>
        <h3>${esc(t.name)}</h3>
        <p class="meta">GERAL ${FB.teamOvr(t)} · ${t.formation}</p>
        <div class="swatches"><i style="background:${esc(k.shirt)}"></i><i style="background:${esc(k.shirt2)}"></i><i style="background:${esc(k.shorts)}"></i>
          ${btn('kit', k === t.away ? 'Uniforme reserva' : 'Uniforme titular', 'small', i)}</div>
        <ol class="squad">${t.players.slice(0, 11).map((p, n) => `<li><b>${p.num}</b><span>${esc(p.name)}</span><em>${FB.FORMATIONS[t.formation][n][0]}</em><strong>${p.ovr}</strong></li>`).join('')}</ol>
      </section>`;
    };
    const draw = () => {
      const t = teams();
      paint(screen, `
        <div class="select">
          ${head(mode === 'penalties' ? 'DISPUTA DE PÊNALTIS' : 'ESCOLHA OS TIMES')}
          <div class="cols">${panel(0)}<div class="vs">VS</div>${panel(1)}</div>
          <footer>${btn('ok', 'CONFIRMAR', 'primary big')}</footer>
        </div>`, map);
      G().showcase('teams', t, kits());
    };
    const step = (i, d) => {
      const list = FB.allTeams().map(t => t.id);
      let n = list.indexOf(sel.ids[i]);
      do { n = (n + d + list.length) % list.length; } while (list[n] === sel.ids[1 - i]);
      sel.ids[i] = list[n]; sel.alt = [null, null]; draw();
    };
    const map = {
      back: menu,
      prev: i => step(+i, -1), next: i => step(+i, 1),
      kit: i => { const t = teams()[+i]; sel.alt[+i] = kits()[+i] !== t.away; draw(); },
      ok: () => startGame({ teams: teams(), kits: kits(), userTeam: 0, mode }, menu)
    };
    enter('', {}, false);
    draw();
  }

  let returnTo = menu, finishHook = null;
  function startGame(cfg, back, hook) {
    returnTo = back; finishHook = hook || null;
    screen.hidden = true;
    paint(overlay, `<div class="loadmatch">${logo(72)}<p>Carregando o estádio…</p></div>`);
    requestAnimationFrame(() => setTimeout(() => { overlay.hidden = true; G().startMatch(cfg); }, 30));
  }

  // ---------- placar (HUD) ----------
  function showHUD(m, kits) {
    screen.hidden = true; overlay.hidden = true; hud.hidden = false; $('controls').hidden = false;
    document.documentElement.style.setProperty('--bs', FB.settings.btnScale);
    const [a, b] = m.teams;
    $('score').innerHTML = `${crest(a, 24)}<i style="background:${esc(kits[0].shirt)}"></i><b>${esc(a.short)}</b><strong id="g">0 - 0</strong><b>${esc(b.short)}</b><i style="background:${esc(kits[1].shirt)}"></i>${crest(b, 24)}<time id="clock">00:00</time>`;
    $('score').hidden = m.mode === 'training';
    $('pname').textContent = ''; $('toast').className = '';
    const tools = $('tools');
    tools.hidden = m.mode !== 'training';
    hud._kits = kits;
  }
  function updateHUD(m) {
    const g = $('g');
    if (g) {
      const s = m.pens ? m.pens.score : m.score;
      g.textContent = `${s[0]} - ${s[1]}`;
      const sec = Math.floor(m.clock * 60);
      $('clock').textContent = m.pens ? 'PÊN.' : `${String(sec / 60 | 0).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')}`;
    }
    const c = m.ctrl;
    $('pname').textContent = c ? `${c.num}  ${c.name}` : '';
    $('stamina').style.width = c ? Math.round(c.stamina * 100) + '%' : '0';
    const ch = $('charge');
    ch.hidden = !(m.charge > 0);
    ch.firstElementChild.style.width = Math.round(m.charge * 100) + '%';
    let hint = '';
    if (m.state === 'setpiece' && m.sp.team === m.userTeam) {
      hint = {
        kickoff: 'Saída de bola: toque em PASSE',
        throw: 'Lateral: aponte e toque PASSE ou LANÇAR',
        corner: 'Escanteio: LANÇAR cruza na área, PASSE toca curto',
        goalkick: 'Tiro de meta: PASSE ou LANÇAR',
        freekick: 'Falta: aponte e use CHUTE, PASSE ou LANÇAR',
        penalty: 'Pênalti: analógico ↑↓ escolhe o canto, segure CHUTE para a força'
      }[m.sp.type];
    } else if (m.state === 'setpiece' && m.sp.type === 'penalty' && m.userTeam !== null) hint = 'Defenda: no momento do chute, aponte o analógico ↑ ou ↓';
    if (m.ctrl && m.ctrl.keeper && m.ball.owner === m.ctrl) hint = 'Goleiro com a bola: PASSE ou LANÇAR';
    $('hint').textContent = hint;
    $('radar').hidden = !!m.pens;
    radar(m);
  }
  function radar(m) {
    const c = $('radar'), x = c.getContext('2d'), W = c.width, H = c.height;
    x.clearRect(0, 0, W, H);
    x.strokeStyle = 'rgba(255,255,255,.55)'; x.strokeRect(2, 2, W - 4, H - 4);
    x.beginPath(); x.moveTo(W / 2, 2); x.lineTo(W / 2, H - 2); x.stroke();
    const px = v => 2 + (v + 52.5) / 105 * (W - 4), pz = v => 2 + (v + 34) / 68 * (H - 4);
    for (const p of m.players) {
      if (p.off) continue;
      x.fillStyle = hud._kits[p.team].shirt; x.strokeStyle = p === m.ctrl ? '#ffc400' : 'rgba(0,0,0,.6)'; x.lineWidth = p === m.ctrl ? 2 : 1;
      x.beginPath(); x.arc(px(p.x), pz(p.z), p === m.ctrl ? 3.6 : 2.8, 0, 7); x.fill(); x.stroke();
    }
    x.fillStyle = '#fff'; x.beginPath(); x.arc(px(m.ball.x), pz(m.ball.z), 2, 0, 7); x.fill();
  }
  function banner(d) {
    const b = $('banner');
    b.innerHTML = `<strong>${esc(d.title)}</strong>${d.sub ? `<span>${d.card ? `<i class="card ${d.card}"></i>` : ''}${esc(d.sub)}</span>` : ''}`;
    b.className = 'show' + (d.goal ? ' goal' : '') + (d.small ? ' small' : '');
    clearTimeout(bannerTimer);
    bannerTimer = setTimeout(() => { b.className = ''; }, d.goal ? 3200 : 1600);
  }
  function toast(t) {
    const el = $('toast'); el.textContent = t; el.className = 'show';
    clearTimeout(toastTimer); toastTimer = setTimeout(() => { el.className = ''; }, 1400);
  }

  // ---------- pausa, intervalo, fim ----------
  const statsTable = m => {
    const s = m.stats, tot = s.possession[0] + s.possession[1];
    const rows = [['Posse de bola', Math.round(s.possession[0] / tot * 100) + '%', Math.round(s.possession[1] / tot * 100) + '%'],
      ['Finalizações', ...s.shots], ['No gol', ...s.onTarget], ['Passes', ...s.passes], ['Dribles', ...s.dribbles], ['Faltas', ...s.fouls], ['Escanteios', ...s.corners]];
    return `<table class="stats">${rows.map(r => `<tr><td>${r[1]}</td><th>${r[0]}</th><td>${r[2]}</td></tr>`).join('')}</table>`;
  };
  const scoreLine = m => `<div class="final">${crest(m.teams[0], 56)}<strong>${m.score[0]} - ${m.score[1]}</strong>${crest(m.teams[1], 56)}</div>
    <p class="meta">${esc(m.teams[0].name)} x ${esc(m.teams[1].name)}${m.pens ? ` · Pênaltis ${m.pens.score[0]} - ${m.pens.score[1]}` : ''}</p>
    <p class="scorers">${m.scorers.map(s => `⚽ ${esc(s.name)} ${s.minute}' (${esc(m.teams[s.team].short)})`).join('<br>')}</p>`;

  function pause(m) {
    paint(overlay, `<div class="box">
      <h2>JOGO PAUSADO</h2>${m.mode === 'training' ? '' : scoreLine(m)}
      <div class="row">${btn('resume', 'Continuar', 'primary')}${btn('help', 'Controles e dribles')}${btn('cam', 'Câmera: ' + CAMS[FB.settings.camera])}${btn('snd', 'Som: ' + (FB.settings.sound ? 'ligado' : 'desligado'))}${btn('quit', 'Sair da partida', 'danger')}</div>
    </div>`, {
      resume: () => G().pause(false),
      help: () => help(() => pause(m)),
      cam: () => { const k = Object.keys(CAMS); FB.settings.camera = k[(k.indexOf(FB.settings.camera) + 1) % k.length]; FB.saveSettings(); pause(m); },
      snd: () => { FB.settings.sound = !FB.settings.sound; FB.saveSettings(); FB.audio.crowd(.12); pause(m); },
      quit: () => returnTo()
    });
  }
  function halftime(m) {
    FB.input.clear(); FB.input.active = false;
    paint(overlay, `<div class="box"><h2>INTERVALO</h2>${scoreLine(m)}${statsTable(m)}<div class="row">${btn('go', 'Segundo tempo', 'primary big')}${btn('quit', 'Sair', 'ghost')}</div></div>`,
      { go: () => G().resumeHalf(), quit: () => returnTo() });
  }
  function fulltime(m) {
    FB.input.clear(); FB.input.active = false;
    if (finishHook) { finishHook(m.score[0], m.score[1], m.pens ? m.pens.score : null); finishHook = null; }
    const rematch = returnTo === menu;
    paint(overlay, `<div class="box"><h2>FIM DE JOGO</h2>${scoreLine(m)}${m.mode === 'penalties' && !m.knockout ? '' : statsTable(m)}
      <div class="row">${rematch ? btn('again', 'Jogar novamente', 'primary') : ''}${btn('done', 'Continuar', rematch ? '' : 'primary')}</div></div>`,
      { again: () => { overlay.hidden = true; G().startMatch(G().cfg); }, done: () => returnTo() });
  }

  // ---------- ajuda ----------
  const helpHTML = () => `
    <h4>Na tela</h4>
    <ul class="list">
      <li><b>Analógico</b> move o jogador</li><li><b>PASSE</b> toque: passe curto · segure: em profundidade</li>
      <li><b>CHUTE</b> segure para dar força e solte</li><li><b>CORRIDA</b> segure para acelerar</li>
      <li><b>LANÇAR</b> passe longo; na ponta, cruzamento</li><li><b>DESARME</b> bote; com CORRIDA, carrinho</li>
      <li><b>TROCAR</b> muda o jogador controlado</li><li><b>DRIBLE</b> combine com o analógico (abaixo)</li>
    </ul>
    <h4>Dribles (direção em relação ao corpo do jogador)</h4>
    <table class="stats left">${Object.values(FB.DRIBBLES).map(d => `<tr><th>${d.name}</th><td>${d.input}</td></tr>`).join('')}</table>
    <p class="meta">Funciona melhor com o marcador entre 1 e 2,5 m. Repetir o mesmo drible faz a defesa antecipar.</p>
    <h4>Teclado</h4><p class="meta">WASD/setas mover · J passe · K chute · L lançar · Espaço drible · Shift corrida · I desarme · Q trocar · Esc pausa</p>`;
  function help(back) {
    if (back) return paint(overlay, `<div class="box wide">${helpHTML()}<div class="row">${btn('ok', 'Voltar', 'primary')}</div></div>`, { ok: back });
    enter(`<div class="page">${head('CONTROLES E DRIBLES')}<div class="box wide">${helpHTML()}</div></div>`, { back: menu });
  }

  // ---------- configurações ----------
  const CAMS = { tv: 'Transmissão', perto: 'Próxima', alta: 'Alta' };
  function settings() {
    const opts = [
      ['quality', 'Gráficos', { baixa: 'Baixo', media: 'Médio', alta: 'Alto (sombras)' }],
      ['minutes', 'Duração da partida', { 2: '2 min', 4: '4 min', 6: '6 min', 10: '10 min' }],
      ['difficulty', 'Dificuldade', { facil: 'Fácil', normal: 'Normal', dificil: 'Difícil' }],
      ['camera', 'Câmera', CAMS],
      ['btnScale', 'Tamanho dos botões', { 0.85: 'Pequeno', 1: 'Normal', 1.15: 'Grande' }],
      ['sound', 'Som', { true: 'Ligado', false: 'Desligado' }],
      ['fps', 'Mostrar FPS', { false: 'Não', true: 'Sim' }]
    ];
    const draw = () => paint(screen, `<div class="page">${head('CONFIGURAÇÕES')}<div class="box">
      ${opts.map(([k, label, o]) => `<div class="opt"><span>${label}</span><div>${Object.entries(o).map(([v, n]) => btn('set', n, String(FB.settings[k]) === v ? 'primary small' : 'small', k + ':' + v)).join('')}</div></div>`).join('')}
      <div class="row">${btn('full', 'Tela cheia')}${btn('reset', 'Apagar dados salvos', 'danger')}</div>
      <p class="meta" id="msg">A mudança de gráficos vale a partir da próxima partida.</p></div></div>`, map);
    let armed = false;
    const map = {
      back: menu,
      set: arg => {
        const [k, v] = arg.split(':');
        FB.settings[k] = v === 'true' ? true : v === 'false' ? false : isNaN(+v) ? v : +v;
        FB.saveSettings(); draw();
      },
      full: () => fullscreen(),
      reset: () => {
        if (!armed) { armed = true; $('msg').textContent = 'Toque de novo para apagar carreira, torneios e clubes.'; return; }
        ['career', 'cup', 'league', 'clubs', 'settings'].forEach(FB.store.del); sel = null; armed = false;
        $('msg').textContent = 'Dados apagados.';
      }
    };
    enter('', map, false); draw(); G().showcase('menu');
  }
  function fullscreen() {
    try {
      const p = document.documentElement.requestFullscreen && document.documentElement.requestFullscreen();
      if (p) p.then(() => screenOrientationLock()).catch(() => {});
    } catch (e) { /* não suportado */ }
  }
  function screenOrientationLock() { try { window.screen.orientation.lock('landscape').catch(() => {}); } catch (e) { /* ok */ } }

  // ---------- treinamento ----------
  function training() {
    const drills = { dribles: ['Dribles', 'Três atacantes contra três marcadores e goleiro'], livre: ['Finalização', 'Só você, companheiros e o goleiro'], faltas: ['Faltas', 'Cobranças com barreira'], escanteios: ['Escanteios', 'Cruzamentos na área'] };
    enter(`<div class="page">${head('TREINAMENTO')}<div class="cards">${Object.entries(drills).map(([k, [n, d]]) => `<button class="tile" data-act="go" data-arg="${k}"><b>${n}</b><span>${d}</span></button>`).join('')}</div></div>`, {
      back: menu,
      go: drill => {
        const all = FB.allTeams(), a = FB.getTeam(sel ? sel.ids[0] : all[0].id), b = all.find(t => t.id !== a.id);
        startGame({ teams: [a, b], userTeam: 0, mode: 'training', drill }, training);
      }
    });
  }

  // ---------- ligas, carreira e torneio ----------
  const pickTeam = (title, fn) => enter(`<div class="page">${head(title)}<p class="meta center">Escolha o seu clube</p><div class="cards">
    ${FB.allTeams().map(t => `<button class="tile" data-act="pick" data-arg="${esc(t.id)}">${crest(t, 52)}<b>${esc(t.name)}</b><span>Geral ${FB.teamOvr(t)}</span></button>`).join('')}</div></div>`,
    { back: menu, pick: fn });

  const tableHTML = s => `<table class="league"><tr><th>#</th><th>Clube</th><th>P</th><th>J</th><th>V</th><th>E</th><th>D</th><th>SG</th></tr>
    ${FB.modes.standings(s).map(([id, r], i) => `<tr class="${id === s.mine ? 'me' : ''}"><td>${i + 1}</td><td>${crest(FB.getTeam(id), 18)} ${esc(FB.getTeam(id).name)}</td><td><b>${r.p}</b></td><td>${r.j}</td><td>${r.v}</td><td>${r.e}</td><td>${r.d}</td><td>${r.gp - r.gc}</td></tr>`).join('')}</table>`;
  const gamesHTML = games => games ? `<ul class="games">${games.map(([h, a, x, y, pk]) => `<li><span>${esc(FB.getTeam(h).short)}</span><b>${x} - ${y}${pk ? ` <small>(${pk[0]}-${pk[1]} pên.)</small>` : ''}</b><span>${esc(FB.getTeam(a).short)}</span></li>`).join('')}</ul>` : '';
  const nextHTML = (game) => { const [h, a] = game.map(FB.getTeam); return `<div class="final">${crest(h, 54)}<strong>x</strong>${crest(a, 54)}</div><p class="meta center">${esc(h.name)} x ${esc(a.name)}</p>`; };

  function leagueGame(s, key, career, back) {
    const game = FB.modes.nextGame(s);
    const teams = game.map(id => career && id === s.mine ? FB.modes.careerTeam(s) : FB.getTeam(id));
    startGame({ teams, userTeam: game.indexOf(s.mine), mode: 'match' }, back, (gh, ga) => { FB.modes.playRound(s, gh, ga); FB.store.set(key, s); });
  }

  let league = null, careerState = null, cup = null;
  function career() {
    careerState = careerState || FB.store.get('career', null);
    const s = careerState;
    if (!s) return pickTeam('MODO CARREIRA', id => { careerState = FB.modes.newLeague(id, true); FB.store.set('career', careerState); career(); });
    const save = () => FB.store.set('career', s);
    const t = FB.getTeam(s.mine), game = FB.modes.nextGame(s), pos = FB.modes.standings(s).findIndex(x => x[0] === s.mine) + 1;
    enter(`<div class="page">${head('MODO CARREIRA')}
      <div class="hero">${crest(t, 48)}<div><b>${esc(t.name)}</b><span>Temporada ${s.season} · ${game ? `Rodada ${s.round + 1}/${s.rounds.length}` : 'Encerrada'} · ${pos}º · Caixa € ${s.money.toFixed(1)} mi · Títulos ${s.titles}</span></div></div>
      <div class="grid2">
        <div class="box">${game ? `<h4>Próximo jogo</h4>${nextHTML(game)}<div class="row">${btn('play', 'Jogar', 'primary')}${btn('sim', 'Simular')}</div>` : `<h4>Fim de temporada</h4><p>Campeão: <b>${esc(FB.getTeam(FB.modes.standings(s)[0][0]).name)}</b></p><div class="row">${btn('season', 'Nova temporada', 'primary')}</div>`}
          ${s.last ? `<h4>Última rodada</h4>${gamesHTML(s.last)}` : ''}</div>
        <div class="box">${tableHTML(s)}</div>
        <div class="box"><h4>Mercado (substitui o titular da posição)</h4><ul class="market">${s.market.map((o, i) => `<li><span><b>${o.role}</b> ${esc(o.player.name)} <strong>${o.player.ovr}</strong><br><small>sai ${esc(s.squad[o.slot].name)} (${s.squad[o.slot].ovr})</small></span>${btn('buy', `€ ${FB.modes.price(o.player.ovr)} mi`, 'small', i)}</li>`).join('') || '<li>Sem ofertas nesta rodada.</li>'}</ul><p class="meta" id="msg"></p></div>
        <div class="box"><h4>Seu elenco</h4><ol class="squad">${s.squad.map((p, n) => `<li><b>${p.num}</b><span>${esc(p.name)}</span><em>${FB.FORMATIONS[t.formation][n][0]}</em><strong>${p.ovr}</strong></li>`).join('')}</ol><div class="row">${btn('quit', 'Encerrar carreira', 'danger')}</div></div>
      </div></div>`, {
      back: menu,
      play: () => leagueGame(s, 'career', true, career),
      sim: () => {
        const g = FB.modes.nextGame(s), a = FB.teamOvr(g[0] === s.mine ? FB.modes.careerTeam(s) : FB.getTeam(g[0])), b = FB.teamOvr(g[1] === s.mine ? FB.modes.careerTeam(s) : FB.getTeam(g[1]));
        const goals = l => { let n = 0; for (let i = 0; i < 8; i++) if (Math.random() < l / 8) n++; return n; };
        FB.modes.playRound(s, goals(1.35 + (a - b) / 14), goals(1.2 - (a - b) / 14)); save(); career();
      },
      season: () => { FB.modes.newSeason(s); save(); career(); },
      buy: i => { if (FB.modes.buy(s, +i)) { save(); career(); } else $('msg').textContent = 'Caixa insuficiente.'; },
      quit: (_, el) => { if (el.dataset.armed) { FB.store.del('career'); careerState = null; menu(); } else { el.dataset.armed = 1; el.textContent = 'Toque de novo para apagar'; } }
    });
  }

  function tourney() {
    enter(`<div class="page">${head('TORNEIO')}<div class="cards">
      <button class="tile" data-act="cup"><b>Copa (mata-mata)</b><span>8 clubes, quartas até a final. Empate vai para os pênaltis.</span></button>
      <button class="tile" data-act="league"><b>Campeonato (pontos corridos)</b><span>8 clubes, 7 rodadas.</span></button></div></div>`,
      { back: menu, cup: cupScreen, league: leagueScreen });
  }
  function leagueScreen() {
    league = league || FB.store.get('league', null);
    const s = league;
    if (!s) return pickTeam('CAMPEONATO', id => { league = FB.modes.newLeague(id, false); FB.store.set('league', league); leagueScreen(); });
    const game = FB.modes.nextGame(s);
    enter(`<div class="page">${head('CAMPEONATO')}<div class="grid2">
      <div class="box">${game ? `<h4>Rodada ${s.round + 1} de ${s.rounds.length}</h4>${nextHTML(game)}<div class="row">${btn('play', 'Jogar', 'primary')}</div>` : `<h4>Campeão</h4><div class="final">${crest(FB.getTeam(FB.modes.standings(s)[0][0]), 80)}</div><p class="center">${esc(FB.getTeam(FB.modes.standings(s)[0][0]).name)}</p>`}
      ${s.last ? `<h4>Última rodada</h4>${gamesHTML(s.last)}` : ''}<div class="row">${btn('reset', 'Novo campeonato', 'ghost')}</div></div>
      <div class="box">${tableHTML(s)}</div></div></div>`, {
      back: tourney, play: () => leagueGame(s, 'league', false, leagueScreen),
      reset: () => { FB.store.del('league'); league = null; leagueScreen(); }
    });
  }
  function cupScreen() {
    cup = cup || FB.store.get('cup', null);
    const c = cup;
    if (!c) return pickTeam('COPA', id => { cup = FB.modes.newCup(id); FB.store.set('cup', cup); cupScreen(); });
    const names = ['Quartas de final', 'Semifinal', 'Final'];
    const game = !c.champion && !c.out && FB.modes.cupGame(c);
    enter(`<div class="page">${head('COPA')}<div class="grid2">
      <div class="box">${game ? `<h4>${names[c.stage]}</h4>${nextHTML(game)}<div class="row">${btn('play', 'Jogar', 'primary')}</div>` :
        `<h4>${c.champion === c.mine ? 'VOCÊ É CAMPEÃO!' : 'Campeão'}</h4><div class="final">${crest(FB.getTeam(c.champion), 80)}</div><p class="center">${esc(FB.getTeam(c.champion).name)}</p>`}
      <div class="row">${btn('reset', 'Nova copa', 'ghost')}</div></div>
      <div class="box">${c.history.map((g, i) => `<h4>${names[i]}</h4>${gamesHTML(g)}`).join('')}${game ? `<h4>Confrontos</h4><ul class="games">${c.alive.reduce((a, id, i) => i % 2 ? a : a.concat(`<li><span>${esc(FB.getTeam(id).short)}</span><b>x</b><span>${esc(FB.getTeam(c.alive[i + 1]).short)}</span></li>`), []).join('')}</ul>` : ''}</div></div></div>`, {
      back: tourney,
      play: () => {
        const g = FB.modes.cupGame(c);
        startGame({ teams: g.map(FB.getTeam), userTeam: g.indexOf(c.mine), mode: 'match', knockout: true }, cupScreen, (gh, ga, pk) => { FB.modes.playCup(c, gh, ga, pk); FB.store.set('cup', c); });
      },
      reset: () => { FB.store.del('cup'); cup = null; cupScreen(); }
    });
  }

  // ---------- clubes ----------
  function clubs() {
    const custom = new Set(FB.customTeams().map(t => t.id));
    enter(`<div class="page">${head('CLUBES')}<div class="row">${btn('new', '+ Cadastrar clube', 'primary')}</div><div class="cards">
      ${FB.allTeams().map(t => `<button class="tile" data-act="edit" data-arg="${esc(t.id)}">${crest(t, 52)}<b>${esc(t.name)}</b><span>${custom.has(t.id) ? 'Personalizado' : 'Original'} · ${t.formation}</span></button>`).join('')}</div></div>`, {
      back: menu,
      edit: id => editClub(JSON.parse(JSON.stringify(FB.getTeam(id)))),
      new: () => {
        const id = 'c' + Date.now().toString(36);
        editClub({ id, name: '', short: '', formation: '4-4-2', crest: { shape: 'escudo', c1: '#111111', c2: '#f7b500', symbol: 'estrela' },
          home: { shirt: '#111111', shirt2: '#f7b500', shorts: '#111111', socks: '#f7b500', pattern: 'listras' },
          away: { shirt: '#f5f5f5', shirt2: '#111111', shorts: '#f5f5f5', socks: '#f5f5f5', pattern: 'liso' },
          players: FB.makeSquad(id, 76, '4-4-2') });
      }
    });
  }
  function editClub(c) {
    const custom = FB.customTeams().some(t => t.id === c.id);
    const original = FB.BASE_TEAMS.some(t => t.id === c.id);
    const color = (path, label) => { const [a, b] = path.split('.'); return `<label>${label}<input type="color" data-f="${path}" value="${esc(c[a][b])}"></label>`; };
    const select = (path, label, list) => { const [a, b] = path.split('.'); const v = b ? c[a][b] : c[a]; return `<label>${label}<select data-f="${path}">${list.map(o => `<option ${o === v ? 'selected' : ''}>${o}</option>`).join('')}</select></label>`; };
    const kit = (k, title) => `<div class="box"><h4>${title}</h4><div class="fields">${color(k + '.shirt', 'Camisa')}${color(k + '.shirt2', 'Detalhe')}${color(k + '.shorts', 'Calção')}${color(k + '.socks', 'Meião')}${select(k + '.pattern', 'Estampa', ['liso', 'listras', 'aros', 'faixa'])}</div></div>`;
    enter(`<div class="page">${head(custom || original ? 'EDITAR CLUBE' : 'NOVO CLUBE')}<div class="grid2">
      <div class="box"><h4>Identidade</h4><div class="fields">
        <label>Nome<input data-f="name" maxlength="24" value="${esc(c.name)}" placeholder="Nome do clube"></label>
        <label>Sigla<input data-f="short" maxlength="3" value="${esc(c.short)}" placeholder="ABC"></label>
        ${select('formation', 'Formação', Object.keys(FB.FORMATIONS))}</div></div>
      <div class="box"><h4>Escudo</h4><div id="crestPrev">${crest(c, 80)}</div><div class="fields">
        ${select('crest.shape', 'Forma', ['escudo', 'circulo', 'losango'])}${select('crest.symbol', 'Símbolo', FB.SYMBOLS)}${color('crest.c1', 'Fundo')}${color('crest.c2', 'Traço')}
        <label>Imagem própria<input type="file" id="file" accept="image/*"></label></div>${btn('noimg', 'Remover imagem', 'small ghost')}</div>
      ${kit('home', 'Uniforme titular')}${kit('away', 'Uniforme reserva')}
      <div class="box span"><h4>Jogadores (número, nome, geral)</h4><div class="roster">${c.players.map((p, i) => `<div><em>${FB.FORMATIONS[c.formation][i][0]}</em><input type="number" min="1" max="99" data-p="${i}.num" value="${p.num}"><input maxlength="22" data-p="${i}.name" value="${esc(p.name)}"><input type="number" min="50" max="99" data-p="${i}.ovr" value="${p.ovr}"></div>`).join('')}</div></div>
      </div><p class="meta center" id="msg"></p>
      <div class="row">${btn('save', 'Salvar clube', 'primary big')}${custom ? btn('del', original ? 'Restaurar original' : 'Excluir', 'danger') : ''}</div></div>`, {
      back: clubs,
      noimg: () => { delete c.crest.image; $('crestPrev').innerHTML = crest(c, 80); },
      save: () => {
        c.name = c.name.trim(); c.short = c.short.trim().toUpperCase();
        if (!c.name) { $('msg').textContent = 'Digite o nome do clube.'; $('msg').scrollIntoView(); return; }
        if (!c.short) c.short = c.name.slice(0, 3).toUpperCase();
        c.players.forEach((p, i) => { p.num = FB.clamp(p.num | 0 || i + 1, 1, 99); p.ovr = FB.clamp(p.ovr | 0 || 70, 50, 99); p.name = p.name.trim() || 'Jogador ' + (i + 1); });
        FB.saveClub(c); clubs();
      },
      del: () => { FB.deleteClub(c.id); sel = null; clubs(); }
    });
    screen.querySelectorAll('[data-f]').forEach(el => el.addEventListener('input', () => {
      const [a, b] = el.dataset.f.split('.');
      if (b) c[a][b] = el.value; else c[a] = el.value;
      if (a === 'crest') $('crestPrev').innerHTML = crest(c, 80);
      if (a === 'formation') screen.querySelectorAll('.roster em').forEach((e, i) => { e.textContent = FB.FORMATIONS[c.formation][i][0]; });
    }));
    screen.querySelectorAll('[data-p]').forEach(el => el.addEventListener('input', () => {
      const [i, k] = el.dataset.p.split('.');
      c.players[+i][k] = k === 'name' ? el.value : +el.value;
    }));
    $('file').addEventListener('change', e => {
      const f = e.target.files[0]; if (!f) return;
      const img = new Image(), url = URL.createObjectURL(f);
      img.onload = () => {
        const cv = document.createElement('canvas'); cv.width = cv.height = 128;
        const k = Math.min(128 / img.width, 128 / img.height);
        cv.getContext('2d').drawImage(img, (128 - img.width * k) / 2, (128 - img.height * k) / 2, img.width * k, img.height * k);
        c.crest.image = cv.toDataURL('image/png'); $('crestPrev').innerHTML = crest(c, 80); URL.revokeObjectURL(url);
      };
      img.onerror = () => { $('msg').textContent = 'Não foi possível ler essa imagem.'; };
      img.src = url;
    });
  }

  FB.ui = {
    init() {
      screen = $('screen'); overlay = $('overlay'); hud = $('hud');
      screen.addEventListener('click', onClick); overlay.addEventListener('click', onClick);
      $('pauseBtn').addEventListener('click', () => G().pause(true));
      $('resetBtn').addEventListener('click', () => { if (G().match) G().match.resetTraining(); });
      $('listBtn').addEventListener('click', () => G().pause(true));
      addEventListener('keydown', e => { if ((e.code === 'Escape' || e.code === 'KeyP') && G().match && overlay.hidden === !G().paused && !/INPUT/.test(e.target.tagName)) G().pause(!G().paused); });
      // tela cheia no primeiro toque em "Jogar" no celular
      screen.addEventListener('click', e => { if (matchMedia('(pointer: coarse)').matches && e.target.closest('[data-act="ok"],[data-act="play"],[data-act="go"]') && !document.fullscreenElement) fullscreen(); }, true);
    },
    menu, showHUD, updateHUD, banner, toast, pause, halftime, fulltime,
    closeOverlay() { overlay.hidden = true; }
  };
})();
