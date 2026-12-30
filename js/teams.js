// Equipes fictícias, formações, escudos e clubes cadastrados
'use strict';
(() => {
  // Posições: x de 0 (próprio gol) a 1 (gol adversário), z de -1 a 1
  const F = FB.FORMATIONS = {
    '4-4-2': [['GOL',.03,0],['LD',.22,.75],['ZAG',.17,.26],['ZAG',.17,-.26],['LE',.22,-.75],['MD',.48,.72],['VOL',.42,.22],['MC',.45,-.22],['ME',.48,-.72],['ATA',.70,.22],['ATA',.70,-.22]],
    '4-3-3': [['GOL',.03,0],['LD',.23,.75],['ZAG',.17,.26],['ZAG',.17,-.26],['LE',.23,-.75],['VOL',.37,0],['MC',.49,.35],['MC',.49,-.35],['PD',.70,.72],['ATA',.74,0],['PE',.70,-.72]],
    '3-5-2': [['GOL',.03,0],['ZAG',.18,.42],['ZAG',.15,0],['ZAG',.18,-.42],['ALA',.45,.82],['VOL',.37,.2],['MC',.45,-.22],['MEI',.58,.1],['ALA',.45,-.82],['ATA',.72,.22],['ATA',.72,-.22]],
    '4-2-3-1': [['GOL',.03,0],['LD',.23,.75],['ZAG',.17,.26],['ZAG',.17,-.26],['LE',.23,-.75],['VOL',.37,.2],['VOL',.37,-.2],['PD',.59,.68],['MEI',.57,0],['PE',.59,-.68],['ATA',.75,0]],
    '5-3-2': [['GOL',.03,0],['ALA',.27,.82],['ZAG',.18,.4],['ZAG',.15,0],['ZAG',.18,-.4],['ALA',.27,-.82],['MC',.45,.4],['VOL',.40,0],['MC',.45,-.4],['ATA',.70,.22],['ATA',.70,-.22]]
  };

  const FIRST = ['Rafael','Bruno','Caio','Diego','Edu','Felipe','Gabriel','Heitor','Igor','João','Kauã','Lucas','Mateus','Nicolas','Otávio','Pedro','Renan','Samuel','Thiago','Vitor','André','Danilo','Enzo','Murilo'];
  const LAST = ['Silva','Souza','Costa','Lima','Rocha','Alves','Ramos','Moraes','Barros','Teixeira','Nunes','Prado','Farias','Cardoso','Peixoto','Vieira','Macedo','Dantas','Sales','Brito','Aguiar','Porto','Campos','Lacerda'];

  // gerador determinístico, para o elenco não mudar entre aberturas
  function seeded(s) {
    let h = 2166136261;
    for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
    return () => { h += 0x6D2B79F5; let t = Math.imul(h ^ (h >>> 15), 1 | h); t ^= t + Math.imul(t ^ (t >>> 7), 61 | t); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  FB.makeSquad = (id, base, formation) => {
    const r = seeded(id), used = new Set();
    return F[formation].map((p, i) => {
      let n; do { n = FIRST[r() * FIRST.length | 0] + ' ' + LAST[r() * LAST.length | 0]; } while (used.has(n));
      used.add(n);
      return { name: n, num: i + 1, ovr: FB.clamp(Math.round(base + r() * 8 - 4), 50, 99), skin: r() * 5 | 0, hair: r() * 5 | 0 };
    });
  };

  const NAMES = {
    aurora: 'Tadeu,Vitinho,Brandão,Rocha,Juninho Leal,Cadu,Matheusinho,Arantes,Rafinha,Artur Gol,Luan Ferraz',
    maritimo: 'Marujo,Caio Mar,Valadão,Ferreira,Dudu Alves,Nino,Barreto,Pedrinho,Keven,Jonatas,Baiano',
    serra: 'Montanha,Léo Serra,Bragança,Toledo,Guga,Sampaio,Ruan,Biel,Wesley,Tiquinho,Marcelinho',
    trovao: 'Paredão,Zé Raio,Cortez,Amaral,Foguinho,Dentinho,Valente,Robson,Trovoada,Everton Luz,Kauê',
    imperial: 'Castilho,Danilinho,Monteiro,Bittencourt,Alan Reis,Figueira,Otávio Rei,Lucas Dourado,Henrico,Imperador,Yago',
    porto: 'Âncora,Maicon,Pacheco,Salgado,Ramon,Didi Porto,Nathan,Jailson,Cauã,Betinho,Adriel',
    estrela: 'Gauchinho,Franco,Ávila,Schneider,Tomás,Becker,Nico,Lauro,Santiago,Estrelinha,Benício',
    leoes: 'Leônidas,Juba,Carvalho,Meireles,Vini Sales,Patrick,Denílson,Raí Vale,Luizão,Léo Fera,Samuca',
  };

  const kit = (shirt, shirt2, shorts, socks, pattern) => ({ shirt, shirt2, shorts, socks, pattern });
  const T = (id, name, short, ovr, formation, home, away, crest) =>
    ({ id, name, short, formation, home, away, crest,
      players: FB.makeSquad(id, ovr, formation).map((p, i) => Object.assign(p, { name: NAMES[id].split(',')[i] })) });

  FB.BASE_TEAMS = [
    T('aurora','Aurora FC','AUR',82,'4-3-3', kit('#d7263d','#ffffff','#ffffff','#d7263d','liso'), kit('#f4f4f4','#d7263d','#20232e','#f4f4f4','faixa'), {shape:'escudo',c1:'#d7263d',c2:'#ffd166',symbol:'sol'}),
    T('maritimo','Marítimo Azul','MAR',80,'4-4-2', kit('#1457c9','#ffffff','#0b2d6b','#1457c9','listras'), kit('#ffd60a','#1457c9','#1457c9','#ffd60a','liso'), {shape:'circulo',c1:'#1457c9',c2:'#ffffff',symbol:'onda'}),
    T('serra','Serra Verde EC','SER',78,'4-2-3-1', kit('#108a4a','#ffffff','#ffffff','#108a4a','aros'), kit('#111418','#22c55e','#111418','#111418','liso'), {shape:'escudo',c1:'#108a4a',c2:'#ffffff',symbol:'monte'}),
    T('trovao','Trovão Negro','TRO',84,'3-5-2', kit('#16161c','#f7b500','#16161c','#f7b500','listras'), kit('#f7b500','#16161c','#f7b500','#16161c','liso'), {shape:'losango',c1:'#16161c',c2:'#f7b500',symbol:'raio'}),
    T('imperial','Imperial SC','IMP',86,'4-3-3', kit('#f8f8f8','#6d28d9','#f8f8f8','#f8f8f8','faixa'), kit('#6d28d9','#f8f8f8','#4c1d95','#6d28d9','liso'), {shape:'escudo',c1:'#6d28d9',c2:'#f8f8f8',symbol:'coroa'}),
    T('porto','Porto Laranja','PLA',76,'5-3-2', kit('#f97316','#111827','#111827','#f97316','liso'), kit('#0ea5e9','#ffffff','#ffffff','#0ea5e9','liso'), {shape:'circulo',c1:'#f97316',c2:'#111827',symbol:'ancora'}),
    T('estrela','Estrela do Sul','EST',79,'4-4-2', kit('#75c9f0','#ffffff','#14213d','#ffffff','listras'), kit('#14213d','#75c9f0','#14213d','#14213d','liso'), {shape:'losango',c1:'#14213d',c2:'#75c9f0',symbol:'estrela'}),
    T('leoes','Leões do Vale','LEO',81,'4-2-3-1', kit('#7a1f2b','#f2c14e','#f2c14e','#7a1f2b','liso'), kit('#e5e7eb','#7a1f2b','#7a1f2b','#e5e7eb','aros'), {shape:'escudo',c1:'#7a1f2b',c2:'#f2c14e',symbol:'leao'})
  ];

  FB.customTeams = () => FB.store.get('clubs', []);
  FB.allTeams = () => {
    const custom = FB.customTeams(), ids = new Set(custom.map(t => t.id));
    return FB.BASE_TEAMS.filter(t => !ids.has(t.id)).concat(custom);
  };
  FB.getTeam = id => FB.allTeams().find(t => t.id === id) || FB.BASE_TEAMS[0];
  FB.teamOvr = t => Math.round(t.players.slice(0, 11).reduce((s, p) => s + p.ovr, 0) / 11);
  FB.saveClub = club => { const l = FB.customTeams().filter(t => t.id !== club.id); l.push(club); FB.store.set('clubs', l); };
  FB.deleteClub = id => FB.store.set('clubs', FB.customTeams().filter(t => t.id !== id));

  const esc = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  FB.esc = esc;
  const SYM = {
    sol: c => `<circle cx="50" cy="48" r="15" fill="${c}"/><path d="M50 18v10M50 68v10M20 48h10M70 48h10M29 27l7 7M64 62l7 7M71 27l-7 7M36 62l-7 7" stroke="${c}" stroke-width="5"/>`,
    onda: c => `<path d="M18 45q10-12 21 0t22 0t21 0M18 62q10-12 21 0t22 0t21 0" fill="none" stroke="${c}" stroke-width="7"/>`,
    monte: c => `<path d="M18 68L40 34l12 18 9-12 21 28z" fill="${c}"/>`,
    raio: c => `<path d="M57 16L30 54h17l-6 30 29-42H52z" fill="${c}"/>`,
    coroa: c => `<path d="M25 66V34l14 14 11-22 11 22 14-14v32z" fill="${c}"/>`,
    ancora: c => `<circle cx="50" cy="27" r="7" fill="none" stroke="${c}" stroke-width="5"/><path d="M50 34v42M35 45h30M27 58q3 19 23 18 20 1 23-18" fill="none" stroke="${c}" stroke-width="6"/>`,
    estrela: c => `<path d="M50 20l8 21h22L63 55l7 22-20-13-20 13 7-22-17-14h22z" fill="${c}"/>`,
    leao: c => `<circle cx="50" cy="48" r="26" fill="none" stroke="${c}" stroke-width="10" stroke-dasharray="8 5"/><circle cx="50" cy="48" r="14" fill="${c}"/>`
  };
  FB.SYMBOLS = Object.keys(SYM);
  FB.crestSVG = (team, size = 64) => {
    const c = team.crest;
    if (c.image && /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(c.image))
      return `<img class="crest" width="${size}" height="${size}" src="${c.image}" alt="">`;
    const shape = c.shape === 'circulo' ? '<circle cx="50" cy="50" r="46"' : c.shape === 'losango' ? '<path d="M50 3L96 50 50 97 4 50z"' : '<path d="M8 8h84v46q0 28-42 42Q8 82 8 54z"';
    return `<svg class="crest" width="${size}" height="${size}" viewBox="0 0 100 100">${shape} fill="${esc(c.c1)}" stroke="${esc(c.c2)}" stroke-width="5"/>${(SYM[c.symbol] || SYM.estrela)(esc(c.c2))}</svg>`;
  };

  const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
  FB.colorDist = (a, b) => Math.hypot(...rgb(a).map((v, i) => v - rgb(b)[i]));
})();
