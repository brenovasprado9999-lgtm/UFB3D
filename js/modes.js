// Modo carreira, campeonato (pontos corridos) e torneio (mata-mata)
'use strict';
(() => {
  const R = () => Math.random();
  const poisson = l => { let k = 0, p = 1; const e = Math.exp(-l); do { k++; p *= R(); } while (p > e); return k - 1; };
  const simScore = (a, b) => {
    const d = (FB.teamOvr(FB.getTeam(a)) - FB.teamOvr(FB.getTeam(b))) / 14;
    return [poisson(Math.max(.3, 1.35 + d)), poisson(Math.max(.3, 1.2 - d))];
  };
  const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = R() * (i + 1) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const eight = mine => [mine].concat(shuffle(FB.allTeams().map(t => t.id).filter(id => id !== mine))).slice(0, 8);

  function schedule(ids, double) {
    const a = ids.slice(), rounds = [];
    for (let r = 0; r < a.length - 1; r++) {
      const games = [];
      for (let i = 0; i < a.length / 2; i++) {
        const h = a[i], w = a[a.length - 1 - i];
        games.push((r + i) % 2 ? [w, h] : [h, w]);
      }
      rounds.push(games);
      a.splice(1, 0, a.pop());
    }
    return double ? rounds.concat(rounds.map(g => g.map(([h, w]) => [w, h]))) : rounds;
  }
  const newTable = ids => Object.fromEntries(ids.map(id => [id, { p: 0, j: 0, v: 0, e: 0, d: 0, gp: 0, gc: 0 }]));
  function record(table, h, a, gh, ga) {
    for (const [id, f, c] of [[h, gh, ga], [a, ga, gh]]) {
      const r = table[id]; r.j++; r.gp += f; r.gc += c;
      if (f > c) { r.v++; r.p += 3; } else if (f === c) { r.e++; r.p++; } else r.d++;
    }
  }

  const M = FB.modes = {
    standings: s => Object.entries(s.table).sort(([, a], [, b]) => b.p - a.p || (b.gp - b.gc) - (a.gp - a.gc) || b.gp - a.gp),

    // ----- liga (carreira e campeonato) -----
    newLeague(mine, career) {
      const ids = eight(mine);
      const s = { mine, ids, rounds: schedule(ids, career), round: 0, table: newTable(ids), last: null };
      if (career) Object.assign(s, { season: 1, money: 12, squad: JSON.parse(JSON.stringify(FB.getTeam(mine).players)), market: null, titles: 0 });
      if (career) M.refreshMarket(s);
      return s;
    },
    nextGame: s => s.round < s.rounds.length ? s.rounds[s.round].find(g => g.includes(s.mine)) : null,
    playRound(s, gh, ga) {
      const mineGame = M.nextGame(s);
      const results = s.rounds[s.round].map(g => {
        const sc = g === mineGame ? [gh, ga] : simScore(g[0], g[1]);
        record(s.table, g[0], g[1], sc[0], sc[1]);
        return [g[0], g[1], sc[0], sc[1]];
      });
      s.last = results; s.round++;
      if (s.money !== undefined) {
        const home = mineGame[0] === s.mine, my = home ? gh : ga, other = home ? ga : gh;
        s.money += my > other ? 3 : my === other ? 1.2 : .4;
        M.refreshMarket(s);
        if (s.round >= s.rounds.length && M.standings(s)[0][0] === s.mine) { s.titles++; s.money += 15; }
      }
    },
    newSeason(s) {
      s.season++; s.round = 0; s.last = null; s.rounds = schedule(s.ids, true); s.table = newTable(s.ids);
      for (const p of s.squad) p.ovr = FB.clamp(p.ovr + (R() * 5 | 0) - 2, 50, 99);
      M.refreshMarket(s);
    },
    price: ovr => Math.round(Math.pow(Math.max(1, ovr - 65), 1.6) * .25 * 10) / 10,
    refreshMarket(s) {
      s.market = Array.from({ length: 5 }, (_, i) => {
        const squad = FB.makeSquad('mkt' + s.season + '-' + s.round + '-' + i + '-' + (R() * 1e6 | 0), 72 + R() * 18, '4-3-3');
        const slot = R() * 11 | 0;
        return { slot, role: FB.FORMATIONS[FB.getTeam(s.mine).formation][slot][0], player: squad[slot] };
      });
    },
    buy(s, i) {
      const o = s.market[i], cost = M.price(o.player.ovr);
      if (!o || s.money < cost) return false;
      s.money = Math.round((s.money - cost) * 10) / 10;
      o.player.num = s.squad[o.slot].num;
      s.squad[o.slot] = o.player;
      s.market.splice(i, 1);
      return true;
    },
    // time da carreira com o elenco atualizado
    careerTeam: s => Object.assign({}, FB.getTeam(s.mine), { players: s.squad }),

    // ----- mata-mata -----
    newCup(mine) { return { mine, stage: 0, alive: shuffle(eight(mine)), history: [], champion: null, out: false }; },
    cupGame(c) {
      for (let i = 0; i < c.alive.length; i += 2) if (c.alive[i] === c.mine || c.alive[i + 1] === c.mine) return [c.alive[i], c.alive[i + 1]];
      return null;
    },
    playCup(c, gh, ga, pens) {
      const next = [], games = [];
      for (let i = 0; i < c.alive.length; i += 2) {
        const h = c.alive[i], a = c.alive[i + 1];
        let sc, pk = null;
        if (h === c.mine || a === c.mine) { sc = [gh, ga]; pk = pens; }
        else { sc = simScore(h, a); if (sc[0] === sc[1]) pk = R() < .5 ? [5, 4] : [3, 4]; }
        const homeWins = sc[0] > sc[1] || (sc[0] === sc[1] && pk[0] > pk[1]);
        next.push(homeWins ? h : a); games.push([h, a, sc[0], sc[1], pk]);
      }
      c.history.push(games); c.alive = next; c.stage++;
      if (!next.includes(c.mine)) c.out = true;
      while (c.out && c.alive.length > 1) {          // termina o torneio sem o usuário
        const w = [];
        for (let i = 0; i < c.alive.length; i += 2) w.push(c.alive[i + (R() < .5 ? 0 : 1)]);
        c.alive = w;
      }
      if (c.alive.length === 1) c.champion = c.alive[0];
    }
  };
})();
