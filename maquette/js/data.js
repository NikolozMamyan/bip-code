/* Bip·Code — données des niveaux et simulateur d'exécution */
var DIRS = [[1, 0], [0, 1], [-1, 0], [0, -1]];
var SPEEDS = [720, 430, 210];
var CAT = { move: '#5FD3FF', action: '#B6F36B', variable: '#FFD25E', loop: '#B9A6FF', cond: '#FF9A7E' };
var CATNAME = { move: 'Mouvement', action: 'Action', variable: 'Variable', loop: 'Boucle', cond: 'Condition' };
var COND = { sigG: 'signal == "vert"', sigR: 'signal == "rouge"', trapA: 'devant == "piège"', clearA: 'devant == "vide"', notArr: 'non arrivé' };
var IC_LOOP = 'M4.5 11a7.5 7.5 0 0 1 13.4-4.6M19 3v4h-4M19.5 13a7.5 7.5 0 0 1-13.4 4.6M5 21v-4h4';
var BLOCKS = {
  move: { cat: 'move', label: 'avancer(n)', desc: 'Faire des pas', ics: '', icf: 'M5 12a3 4 0 1 0 6 0a3 4 0 1 0 -6 0zM6.2 18.6a1.8 1.5 0 1 0 3.6 0a1.8 1.5 0 1 0 -3.6 0zM13 6a3 4 0 1 0 6 0a3 4 0 1 0 -6 0zM14.2 12.6a1.8 1.5 0 1 0 3.6 0a1.8 1.5 0 1 0 -3.6 0z' },
  left: { cat: 'move', label: 'gauche()', desc: 'Tourner à gauche', ics: 'M16 20v-7a4 4 0 0 0-4-4H5M9 5L5 9l4 4', icf: '' },
  right: { cat: 'move', label: 'droite()', desc: 'Tourner à droite', ics: 'M8 20v-7a4 4 0 0 1 4-4h7M15 5l4 4-4 4', icf: '' },
  jump: { cat: 'move', label: 'sauter()', desc: 'Sauter un piège', ics: 'M3 19h4M17 19h4M5 16C6 6 18 6 19 16M16 13.5l3 2.5 2-3.5', icf: '' },
  open: { cat: 'action', label: 'ouvrir_porte()', desc: 'Ouvrir la porte', ics: 'M4 15a4 4 0 1 0 8 0a4 4 0 1 0 -8 0M10.8 12.2L20 3M16.5 6.5l2.5 2.5M14 9l2 2', icf: '' },
  setvar: { cat: 'variable', label: 'code = …', desc: 'Ranger dans une boîte', ics: 'M4 9h16v11H4zM4 9l2-4h12l2 4M10 13h4', icf: '' },
  repeat: { cat: 'loop', label: 'répéter n fois', desc: 'Refaire n fois', ics: IC_LOOP, icf: '' },
  loopwhile: { cat: 'loop', label: 'tant que …', desc: "Refaire jusqu'à…", ics: IC_LOOP, icf: 'M10.3 12a1.7 1.7 0 1 0 3.4 0a1.7 1.7 0 1 0 -3.4 0z' },
  cond: { cat: 'cond', label: 'si … sinon', desc: 'Choisir un chemin', ics: 'M12 21v-8M12 13L6 7M12 13l6-6M6 7h4M6 7v4M18 7h-4M18 7v4', icf: '' }
};

function nodes(list, out) {
  out = out || [];
  for (var i = 0; i < list.length; i++) {
    var b = list[i];
    out.push(b);
    if (b.body) nodes(b.body, out);
    if (b.then) nodes(b.then, out);
    if (b.other) nodes(b.other, out);
  }
  return out;
}
function has(list, k) { return nodes(list).some(function (n) { return n.k === k; }); }
function countBlocks(list) { return nodes(list).length; }

var LEVELS = [
  {
    num: '01', concept: 'Variables', name: 'La porte du labo', sector: 'Secteur 01 · Laboratoire', color: '#FFD25E',
    map: ['#####T####', '#R...D..E#', '##########'], start: [1, 1], doorCode: 42,
    palette: ['setvar', 'move', 'left', 'right', 'open'], conds: [], max: 0, optimal: 4,
    worlds: [{}],
    intro: "Salut, moi c'est Bip ! La porte est verrouillée. Range le code du terminal dans une variable, puis ouvre-la.",
    mission: "Fais traverser le labo à Bip. La porte ne s'ouvre qu'avec le bon code, et ouvrir_porte() va le chercher dans la variable code.",
    conceptTitle: "Une variable, c'est une boîte",
    conceptText: "Elle a un nom (son étiquette) et garde une valeur. Ton programme peut la relire plus tard, autant de fois qu'il veut.",
    example: [{ t: 'code = 42', d: 0 }, { t: '…', d: 0 }, { t: 'ouvrir_porte()  # lit code', d: 0 }],
    learned: "Tu as rangé une valeur dans une variable, et ouvrir_porte() l'a relue pour vérifier le code.",
    hints: [
      "Regarde le terminal vert juste au-dessus de la porte : il affiche le code 42.",
      "L'ordre compte ! Le programme se lit de haut en bas : déclare code = 42 AVANT ouvrir_porte().",
      "Solution : code = 42 → avancer(3) → ouvrir_porte() → avancer(4)."
    ],
    checks: [
      { t: 'Déclare la variable code', f: function (p) { return has(p, 'setvar'); } },
      { t: 'Range dedans le nombre affiché sur le terminal', f: function (p) { return nodes(p).some(function (b) { return b.k === 'setvar' && b.v === 42; }); } },
      { t: "Avance jusqu'à la porte puis appelle ouvrir_porte()", f: function (p) { return has(p, 'open'); } },
      { t: 'Rejoins la plateforme de sortie', f: function (p, won) { return won; } }
    ]
  },
  {
    num: '02', concept: 'Conditions', name: 'Le carrefour des ponts', sector: 'Secteur 02 · Les ponts', color: '#FF9A7E',
    map: ['   E   ', '   u   ', ' R.S#  ', '   d   ', '   E   '], start: [1, 2],
    palette: ['move', 'left', 'right', 'cond'], conds: ['sigG', 'sigR'], max: 0, optimal: 6,
    worlds: [{ safe: 'haut', signal: 'vert' }, { safe: 'bas', signal: 'rouge' }],
    intro: "Un feu ! Vert : le pont du haut est solide. Rouge : c'est celui du bas. Et il change à chaque partie…",
    mission: "Un des deux ponts est cassé, et le feu indique lequel est sûr. Ton programme doit choisir le bon chemin tout seul, quelle que soit la couleur.",
    conceptTitle: "Une condition, c'est un choix",
    conceptText: "si la condition est vraie, Bip exécute le premier groupe de blocs. sinon, il exécute le second. Le programme s'adapte à la situation.",
    example: [{ t: 'si signal == "vert" :', d: 0 }, { t: 'gauche()', d: 1 }, { t: 'sinon :', d: 0 }, { t: 'droite()', d: 1 }],
    learned: "Ton programme choisit tout seul le bon chemin, quelle que soit la couleur du feu.",
    hints: [
      "Bip doit d'abord avancer de 2 cases pour se placer sur le feu.",
      "Dans le si, mets ce qu'il faut faire quand le feu est vert (monter = gauche()). Dans le sinon, l'autre chemin (droite()).",
      "Solution : avancer(2) → si signal == \"vert\" : gauche() / sinon : droite() → avancer(2)."
    ],
    checks: [
      { t: "Avance jusqu'au feu", f: function (p) { return has(p, 'move'); } },
      { t: 'Ajoute un bloc si … sinon', f: function (p) { return has(p, 'cond'); } },
      { t: 'Feu vert : monte. Sinon : descends', f: function (p) { return nodes(p).some(function (b) { return b.k === 'cond' && ((b.c === 'sigG' && has(b.then, 'left') && has(b.other, 'right')) || (b.c === 'sigR' && has(b.then, 'right') && has(b.other, 'left'))); }); } },
      { t: 'Réussis avec le feu vert ET le feu rouge', f: function (p, won) { return won; } }
    ]
  },
  {
    num: '03', concept: 'Boucles', name: "L'escalier de cristal", sector: 'Secteur 03 · Les cristaux', color: '#B9A6FF',
    map: ['     cE ', '    c.  ', '   c.   ', '  c.    ', ' R.     '], start: [1, 4],
    palette: ['move', 'left', 'right', 'repeat'], conds: [], max: 6, optimal: 6,
    worlds: [{}],
    intro: "Des cristaux sur un escalier flottant ! Le même mouvement revient encore et encore… il y a sûrement plus malin que tout recopier.",
    mission: "Grimpe l'escalier et ramasse les 4 cristaux. Attention : ton programme ne peut pas dépasser 6 blocs.",
    conceptTitle: 'Une boucle répète pour toi',
    conceptText: "Quand des instructions reviennent plusieurs fois, on les écrit une seule fois dans répéter n fois. Plus court, et moins d'erreurs.",
    example: [{ t: 'répéter 4 fois :', d: 0 }, { t: 'avancer(1)', d: 1 }, { t: 'gauche()', d: 1 }, { t: '…', d: 1 }],
    learned: "Avec une boucle, 17 blocs deviennent 6 : c'est tout l'intérêt de répéter.",
    hints: [
      "Une marche de l'escalier, c'est : avancer(1), gauche(), avancer(1), droite().",
      "Ce motif revient 4 fois. Mets-le dans répéter 4 fois au lieu de le recopier.",
      "Solution : répéter 4 fois : [avancer(1), gauche(), avancer(1), droite()] puis avancer(1)."
    ],
    checks: [
      { t: 'Ajoute une boucle répéter', f: function (p) { return has(p, 'repeat'); } },
      { t: 'Mets le motif d\'une marche dans la boucle', f: function (p) { return nodes(p).some(function (b) { return b.k === 'repeat' && b.body.length >= 4 && has(b.body, 'left') && has(b.body, 'right'); }); } },
      { t: 'Ramasse les 4 cristaux et sors', f: function (p, won) { return won; } },
      { t: '6 blocs maximum', f: function (p) { var n = countBlocks(p); return n > 0 && n <= 6; } }
    ]
  },
  {
    num: '04', concept: 'Défi', name: 'Le couloir piégé', sector: 'Secteur 04 · Défi final', color: '#5FD3FF',
    map: ['##########', '#R.......E', '##########'], start: [1, 1],
    palette: ['move', 'jump', 'cond', 'loopwhile', 'repeat'], conds: ['trapA', 'clearA'], max: 6, optimal: 4,
    worlds: [{ traps: [3, 6] }, { traps: [2, 5, 7] }, { traps: [4, 8] }, { traps: [3, 5, 7] }, { traps: [2, 6, 8] }, { traps: [5, 7] }],
    intro: "Des pièges partout, et ils changent de place à chaque partie ! Apprends-moi à regarder devant moi.",
    mission: "Traverse le couloir piégé. Les pièges bougent à chaque essai : ton programme doit marcher dans tous les cas, avec 6 blocs maximum.",
    conceptTitle: 'Boucle + condition = autonomie',
    conceptText: "tant que répète ses blocs tant que sa condition est vraie. Avec un si à l'intérieur, Bip prend une décision à chaque pas.",
    example: [{ t: 'tant que non arrivé :', d: 0 }, { t: 'si devant == "piège" :', d: 1 }, { t: 'sauter()', d: 2 }, { t: 'sinon :', d: 1 }, { t: 'avancer(1)', d: 2 }],
    learned: "Boucle et condition ensemble : Bip réagit à un monde qui change. C'est ça, un vrai algorithme !",
    hints: [
      "Tu ne sais pas où seront les pièges : Bip doit regarder la case devant lui à chaque pas.",
      "tant que non arrivé répète son contenu jusqu'à ce que Bip soit sur la sortie.",
      "Solution : tant que non arrivé : [ si devant == \"piège\" : sauter() / sinon : avancer(1) ]."
    ],
    checks: [
      { t: 'Utilise tant que non arrivé', f: function (p) { return has(p, 'loopwhile'); } },
      { t: 'Dans la boucle, ajoute un si sur la case devant', f: function (p) { return nodes(p).some(function (b) { return b.k === 'loopwhile' && has(b.body, 'cond'); }); } },
      { t: 'sauter() par-dessus les pièges', f: function (p) { return has(p, 'jump'); } },
      { t: 'Réussis avec tous les tirages de pièges', f: function (p, won) { return won; } }
    ]
  }
];

function cellType(lv, w, x, y) {
  var row = lv.map[y];
  if (row === undefined || x < 0) return 'void';
  var ch = row.charAt(x);
  if (ch === '' || ch === ' ') return 'void';
  if (ch === '#') return 'wall';
  if (ch === 'T') return 'term';
  if (ch === 'E') return 'exit';
  if (ch === 'D') return 'door';
  if (ch === 'c') return 'crystal';
  if (ch === 'S') return 'signal';
  if (ch === 'u') return w.safe === 'haut' ? 'floor' : 'pit';
  if (ch === 'd') return w.safe === 'bas' ? 'floor' : 'pit';
  if (w.traps && y === lv.start[1] && w.traps.indexOf(x) >= 0) return 'trap';
  return 'floor';
}

function sim(lv, prog, w) {
  var s = { x: lv.start[0], y: lv.start[1], dir: 0, rot: 0, door: false, got: {}, vars: {}, loops: {} };
  var frames = [];
  var log = [];
  var total = lv.map.join('').split('c').length - 1;
  var steps = 0;
  function snap(active, fx, say) {
    frames.push({ x: s.x, y: s.y, dir: s.dir, rot: s.rot, door: s.door, got: Object.assign({}, s.got), vars: Object.assign({}, s.vars), loops: Object.assign({}, s.loops), logLen: log.length, active: active, fx: fx || '', say: say || '' });
  }
  function stop(ok, msg) { var e = new Error('end'); e.simEnd = true; e.ok = ok; e.msg = msg; throw e; }
  function at(x, y) { return cellType(lv, w, x, y); }
  function nGot() { return Object.keys(s.got).length; }
  function front() { var d = DIRS[s.dir]; return at(s.x + d[0], s.y + d[1]); }
  function enter(id, x, y, fx) {
    var t = at(x, y);
    if (t === 'wall' || t === 'term') { snap(id, 'bump', 'Aïe, un mur !'); stop(false, "Bip a foncé dans un mur. Vérifie le nombre de pas et le sens des virages."); }
    if (t === 'door' && !s.door) { snap(id, 'bump', "C'est fermé…"); stop(false, "La porte est encore fermée ! Appelle ouvrir_porte() quand Bip est juste devant elle."); }
    s.x = x; s.y = y;
    if (t === 'void') { snap(id, 'fall', 'Aaaah !'); stop(false, "Bip est tombé dans le vide… Compte bien les cases avant de tourner."); }
    if (t === 'pit') { snap(id, 'fall', 'Aaaah !'); stop(false, "Le pont était cassé ! Bip doit regarder la couleur du feu avant de choisir son chemin."); }
    if (t === 'trap') { snap(id, 'fall', 'Ouille !'); stop(false, "Bip a marché sur un piège. Quand il y en a un devant lui, il faut sauter() par-dessus."); }
    if (t === 'crystal' && !s.got[x + ',' + y]) {
      s.got[x + ',' + y] = true;
      log.push('   cristal ramassé (' + nGot() + '/' + total + ')');
      snap(id, fx, 'Un cristal ! ' + nGot() + ' sur ' + total);
    } else {
      snap(id, fx, '');
    }
    if (t === 'exit' && nGot() === total) { snap(id, 'win', 'Youpi, la sortie !'); stop(true, ''); }
  }
  function cond(c) {
    if (c === 'sigG') return w.signal === 'vert';
    if (c === 'sigR') return w.signal === 'rouge';
    if (c === 'trapA') return front() === 'trap';
    if (c === 'clearA') return front() !== 'trap';
    if (c === 'notArr') return at(s.x, s.y) !== 'exit';
    return false;
  }
  function tick() { steps++; if (steps > 160) stop(false, "Boucle infinie ! Bip répète sans jamais s'arrêter. Vérifie ce qu'il y a dans ta boucle."); }
  function run(list) { for (var i = 0; i < list.length; i++) exec(list[i]); }
  function exec(b) {
    tick();
    var d = DIRS[s.dir];
    if (b.k === 'move') {
      log.push('avancer(' + b.n + ')');
      for (var i = 0; i < b.n; i++) { var dd = DIRS[s.dir]; enter(b.id, s.x + dd[0], s.y + dd[1], ''); }
    } else if (b.k === 'left') {
      s.dir = (s.dir + 3) % 4; s.rot -= 90; log.push('gauche()'); snap(b.id, '', 'Je tourne à gauche');
    } else if (b.k === 'right') {
      s.dir = (s.dir + 1) % 4; s.rot += 90; log.push('droite()'); snap(b.id, '', 'Je tourne à droite');
    } else if (b.k === 'jump') {
      log.push('sauter()');
      var mid = at(s.x + d[0], s.y + d[1]);
      if (mid === 'wall' || mid === 'term' || (mid === 'door' && !s.door)) { snap(b.id, 'bump', 'Trop haut !'); stop(false, "Impossible de sauter par-dessus un mur ou une porte fermée."); }
      enter(b.id, s.x + 2 * d[0], s.y + 2 * d[1], 'jump');
    } else if (b.k === 'setvar') {
      s.vars.code = b.v; log.push('code = ' + b.v); snap(b.id, '', 'Je range ' + b.v + ' dans la boîte code');
    } else if (b.k === 'open') {
      log.push('ouvrir_porte()');
      if (front() !== 'door') { snap(b.id, 'bump', 'Quelle porte ?'); stop(false, "Il n'y a pas de porte juste devant Bip. Avance d'abord jusqu'à elle."); }
      if (!('code' in s.vars)) { log.push('   Erreur : code n\'existe pas'); snap(b.id, 'bump', 'Code… quel code ?'); stop(false, "Erreur : la variable code n'existe pas encore. Déclare-la (code = …) avant d'ouvrir la porte."); }
      if (s.vars.code !== lv.doorCode) { log.push('   code refusé'); snap(b.id, 'bump', 'Code refusé !'); stop(false, "Code refusé : la variable code vaut " + s.vars.code + ", mais la porte attend " + lv.doorCode + "."); }
      s.door = true; log.push('   porte ouverte'); snap(b.id, '', "Code accepté, la porte s'ouvre !");
    } else if (b.k === 'repeat') {
      log.push('répéter ' + b.n + ' fois');
      for (var r = 1; r <= b.n; r++) { s.loops.tour = r + ' / ' + b.n; snap(b.id, '', 'Tour ' + r + ' sur ' + b.n); tick(); run(b.body); }
      delete s.loops.tour;
    } else if (b.k === 'cond') {
      var ok = cond(b.c);
      log.push('si ' + COND[b.c] + '  → ' + (ok ? 'Vrai' : 'Faux'));
      snap(b.id, '', COND[b.c] + ' ? ' + (ok ? 'Vrai !' : 'Faux !'));
      run(ok ? b.then : b.other);
    } else if (b.k === 'loopwhile') {
      var n = 0;
      for (;;) {
        tick();
        var go = cond(b.c);
        log.push('tant que ' + COND[b.c] + '  → ' + (go ? 'Vrai' : 'Faux'));
        if (!go) { snap(b.id, '', 'Condition fausse, je sors de la boucle'); break; }
        n++; s.loops.passage = n; snap(b.id, '', 'Passage n°' + n + ' dans la boucle');
        run(b.body);
      }
      delete s.loops.passage;
    }
  }
  snap(null, '', "C'est parti !");
  var ok = false, msg = '';
  try {
    run(prog);
    if (at(s.x, s.y) === 'exit') msg = 'Il manque ' + (total - nGot()) + ' cristal(aux). Bip doit tous les ramasser avant la sortie.';
    else msg = "Le programme est fini… mais Bip n'est pas sur la sortie. Il manque des instructions ?";
    snap(null, '', 'Euh… et maintenant ?');
  } catch (e) {
    if (!e.simEnd) throw e;
    ok = e.ok; msg = e.msg;
  }
  return { frames: frames, log: log, ok: ok, msg: msg };
}
