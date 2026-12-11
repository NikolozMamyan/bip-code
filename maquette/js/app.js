/* Bip·Code — état du jeu, édition du programme et rendu */
(function () {
  'use strict';

  var STAR = 'M12 2l2.9 6.3 6.9.7-5.2 4.6 1.5 6.8L12 17l-6.1 3.4 1.5-6.8L2.2 9l6.9-.7z';
  var $ = function (id) { return document.getElementById(id); };
  var el = {
    levels: $('levels'), totalStars: $('totalStars'), mission: $('mission'),
    sector: $('sector'), multi: $('multi'), count: $('count'), board: $('board'), overlay: $('overlay'),
    runBtn: $('runBtn'), runLabel: $('runLabel'), stepBtn: $('stepBtn'), speeds: $('speeds'),
    memory: $('memory'), console: $('console'),
    clearBtn: $('clearBtn'), palette: $('palette'), targetLabel: $('targetLabel'), prog: $('prog')
  };

  var state = {
    L: 0, progs: [[], [], [], []], targets: [null, null, null, null], worlds: [0, 0, 0, 0],
    frames: null, log: [], fi: 0, running: false, outcome: null, msg: '', failTitle: '', partialW: 0,
    speed: 1, done: {}, hints: [0, 0, 0, 0], lastStars: 0, lastCount: 0
  };
  var uid = 0, timer = null, pending = null, ran = false;
  var boardKey = null, lastFxKey = null;

  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function setHTML(node, html) { if (node._html !== html) { node._html = html; node.innerHTML = html; } }
  function set(patch) { Object.assign(state, patch); render(); }
  function star(fill, size) { return '<svg width="' + size + '" height="' + size + '" viewBox="0 0 24 24" aria-hidden="true"><path d="' + STAR + '" fill="' + fill + '"/></svg>'; }

  /* ---------- Timer ---------- */
  function stopTimer() { if (timer) { clearInterval(timer); timer = null; } }
  function startTimer() { stopTimer(); timer = setInterval(advance, SPEEDS[state.speed]); }

  /* ---------- Program tree ---------- */
  var BRANCHES = ['body', 'then', 'other'];
  function findNode(list, id) {
    for (var i = 0; i < list.length; i++) {
      var b = list[i];
      if (b.id === id) return b;
      for (var j = 0; j < BRANCHES.length; j++) {
        if (b[BRANCHES[j]]) { var r = findNode(b[BRANCHES[j]], id); if (r) return r; }
      }
    }
    return null;
  }
  function removeNode(list, id) {
    for (var i = 0; i < list.length; i++) { if (list[i].id === id) { list.splice(i, 1); return true; } }
    for (var k = 0; k < list.length; k++) {
      for (var j = 0; j < BRANCHES.length; j++) {
        if (list[k][BRANCHES[j]] && removeNode(list[k][BRANCHES[j]], id)) return true;
      }
    }
    return false;
  }
  function listFor(prog, target) {
    if (!target) return prog;
    var n = findNode(prog, target.id);
    return n && n[target.br] ? n[target.br] : prog;
  }
  function editProg(fn) {
    if (state.running) return;
    var L = state.L;
    var progs = state.progs.slice();
    var p = JSON.parse(JSON.stringify(progs[L]));
    var targets = state.targets.slice();
    fn(p, targets, L);
    progs[L] = p;
    stopTimer();
    ran = false;
    set({ progs: progs, targets: targets, frames: null, fi: 0, outcome: null });
  }

  function addBlock(k) {
    var lv = LEVELS[state.L];
    editProg(function (p, targets, L) {
      uid += 1;
      var id = 'b' + uid + '_' + Math.floor(Math.random() * 1e6);
      var n = { id: id, k: k };
      if (k === 'move') n.n = 1;
      if (k === 'repeat') { n.n = 4; n.body = []; }
      if (k === 'setvar') n.v = 0;
      if (k === 'cond') { n.c = lv.conds[0] || 'sigG'; n.then = []; n.other = []; }
      if (k === 'loopwhile') { n.c = 'notArr'; n.body = []; }
      listFor(p, targets[L]).push(n);
      if (k === 'repeat' || k === 'loopwhile') targets[L] = { id: id, br: 'body' };
      if (k === 'cond') targets[L] = { id: id, br: 'then' };
    });
  }
  function removeBlock(id) {
    editProg(function (p, targets, L) {
      removeNode(p, id);
      if (targets[L] && !findNode(p, targets[L].id)) targets[L] = null;
    });
  }
  function bumpNum(id, d) {
    editProg(function (p) { var n = findNode(p, id); if (n) n.n = Math.max(1, Math.min(9, n.n + d)); });
  }
  function setVal(id, raw) {
    var v = parseInt(raw, 10);
    if (isNaN(v)) v = 0;
    v = Math.max(0, Math.min(999, v));
    editProg(function (p) { var n = findNode(p, id); if (n) n.v = v; });
  }
  function cycleCond(id) {
    var lv = LEVELS[state.L];
    editProg(function (p) {
      var n = findNode(p, id); if (!n) return;
      var opts = n.k === 'loopwhile' ? ['notArr'] : lv.conds;
      n.c = opts[(opts.indexOf(n.c) + 1) % opts.length];
    });
  }
  function setTarget(t) {
    if (state.running) return;
    var targets = state.targets.slice(); targets[state.L] = t;
    set({ targets: targets });
  }
  function clearAll() {
    editProg(function (p, targets, L) { p.splice(0, p.length); targets[L] = null; });
  }

  /* ---------- Execution ---------- */
  function prepare() {
    var L = state.L, lv = LEVELS[L], prog = state.progs[L];
    var count = countBlocks(prog);
    if (!count) { set({ outcome: 'fail', failTitle: 'Programme vide', msg: 'Ajoute des blocs depuis la palette, puis appuie sur Exécuter.', frames: null }); return false; }
    if (lv.max && count > lv.max) { set({ outcome: 'fail', failTitle: 'Trop de blocs !', msg: 'Ton programme utilise ' + count + ' blocs, le maximum est ' + lv.max + '. Repère ce qui se répète et mets-le dans une boucle.', frames: null }); return false; }
    var wi = state.worlds[L];
    var res = sim(lv, prog, lv.worlds[wi]);
    var partial = null;
    if (res.ok) {
      for (var j = 0; j < lv.worlds.length; j++) {
        if (j === wi) continue;
        var r = sim(lv, prog, lv.worlds[j]);
        if (!r.ok) { partial = { j: j, msg: r.msg }; break; }
      }
    }
    pending = { ok: res.ok && !partial, partial: partial, msg: res.msg, count: count };
    ran = true;
    set({ frames: res.frames, log: res.log, fi: 0, outcome: null });
    return true;
  }
  function advance() {
    var frames = state.frames;
    if (!frames) { stopTimer(); return; }
    if (state.fi >= frames.length - 1) { stopTimer(); finish(); return; }
    set({ fi: state.fi + 1 });
  }
  function finish() {
    var p = pending, L = state.L, lv = LEVELS[L];
    if (!p) { set({ running: false }); return; }
    if (p.ok) {
      var stars = p.count <= lv.optimal ? 3 : (p.count <= lv.optimal + 2 ? 2 : 1);
      var done = Object.assign({}, state.done);
      done[L] = Math.max(done[L] || 0, stars);
      set({ running: false, outcome: 'win', done: done, lastStars: stars, lastCount: p.count });
    } else if (p.partial) {
      set({ running: false, outcome: 'partial', failTitle: 'Presque ! Ça a marché cette fois…', msg: '…mais pas avec un autre tirage : ' + p.partial.msg + ' Ton programme doit marcher à chaque fois.', partialW: p.partial.j });
    } else {
      set({ running: false, outcome: 'fail', failTitle: 'Oups ! Bip a besoin de toi', msg: p.msg });
    }
  }
  function run() {
    if (state.running) return;
    var resume = state.frames && !state.outcome && state.fi < state.frames.length - 1;
    if (!resume && !prepare()) return;
    set({ running: true });
    startTimer();
  }
  function step() {
    if (state.running) return;
    if (!state.frames || state.outcome) { prepare(); return; }
    advance();
  }
  function reset() {
    stopTimer();
    var L = state.L, lv = LEVELS[L];
    var worlds = state.worlds.slice();
    if (ran && lv.worlds.length > 1) worlds[L] = (worlds[L] + 1) % lv.worlds.length;
    ran = false;
    set({ frames: null, fi: 0, running: false, outcome: null, worlds: worlds });
  }
  function seeCase() {
    stopTimer();
    var worlds = state.worlds.slice(); worlds[state.L] = state.partialW;
    ran = false;
    set({ worlds: worlds, frames: null, fi: 0, running: false, outcome: null });
    run();
  }
  function goLevel(i) {
    stopTimer(); ran = false;
    set({ L: i, frames: null, fi: 0, running: false, outcome: null });
  }
  function setSpeed(i) {
    set({ speed: i });
    if (state.running) startTimer();
  }
  function showHint() {
    var h = state.hints.slice();
    h[state.L] = Math.min(3, h[state.L] + 1);
    set({ hints: h });
  }

  /* ---------- Rendering: program rows ---------- */
  function slotRow(depth, t, target, label) {
    var on = target ? (t !== null && target.id === t.id && target.br === t.br) : t === null;
    return '<div class="row"><span class="ln"></span><div class="row-body" style="padding-left:' + depth * 24 + 'px">' +
      '<button class="slot' + (on ? ' on' : '') + '" data-action="target"' +
      (t ? ' data-id="' + t.id + '" data-br="' + t.br + '"' : '') + '>' +
      esc(on ? 'Les nouveaux blocs arrivent ici' : label) + '</button></div></div>';
  }
  function blockText(b) {
    switch (b.k) {
      case 'move': return 'avancer(' + b.n + ')';
      case 'setvar': return 'code = ' + b.v;
      case 'repeat': return 'répéter ' + b.n + ' fois';
      case 'cond': return 'si ' + COND[b.c];
      case 'loopwhile': return 'tant que ' + COND[b.c];
      default: return BLOCKS[b.k].label;
    }
  }
  function blockRow(b, depth, line, active) {
    var def = BLOCKS[b.k];
    var pre = '', post = '', mid = '';
    var stepper = '<span class="stepper">' +
      '<button class="stepper-btn" data-action="dec" data-id="' + b.id + '" aria-label="Diminuer">−</button>' +
      '<span class="stepper-val">' + b.n + '</span>' +
      '<button class="stepper-btn" data-action="inc" data-id="' + b.id + '" aria-label="Augmenter">+</button></span>';
    var condBtn = '<button class="cond-btn" data-action="cycle" data-id="' + b.id + '" title="Changer la condition">' + esc(COND[b.c] || '') +
      '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#FFD9CC" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 4v16M3 8l4-4 4 4M17 20V4M13 16l4 4 4-4"/></svg></button>';
    if (b.k === 'move') { pre = 'avancer('; mid = stepper; post = ')'; }
    else if (b.k === 'repeat') { pre = 'répéter'; mid = stepper; post = 'fois :'; }
    else if (b.k === 'setvar') {
      pre = 'code =';
      mid = '<input class="num" type="number" min="0" max="999" value="' + b.v + '" data-action="setval" data-id="' + b.id + '" aria-label="Valeur de la variable code">';
    }
    else if (b.k === 'cond') { pre = 'si'; mid = condBtn; post = ':'; }
    else if (b.k === 'loopwhile') { pre = 'tant que'; mid = condBtn; post = ':'; }
    else pre = def.label;

    return '<div class="row row-block"><span class="ln">' + line + '</span>' +
      '<div class="row-body" style="padding-left:' + depth * 24 + 'px">' +
      '<div class="blk blk-box' + (active === b.id ? ' act' : '') + '" style="background:' + CAT[def.cat] + '">' +
      '<svg class="blk-icon" width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><path d="' + def.icf + '" fill="#16123A"/><path d="' + def.ics + '" fill="none" stroke="#16123A" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>' +
      '<span class="blk-txt">' + esc(pre) + '</span>' + mid + (post ? '<span class="blk-txt">' + esc(post) + '</span>' : '') +
      '<button class="del-btn" data-action="remove" data-id="' + b.id + '" aria-label="Supprimer ce bloc">' +
      '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#16123A" stroke-width="3" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button>' +
      '</div></div></div>';
  }
  function flat(list, depth, out, ctx, active, target) {
    list.forEach(function (b) {
      ctx.line += 1;
      ctx.map[b.id] = { line: ctx.line, text: blockText(b) };
      out.push(blockRow(b, depth, ctx.line, active));
      if (b.k === 'repeat' || b.k === 'loopwhile') {
        flat(b.body, depth + 1, out, ctx, active, target);
        out.push(slotRow(depth + 1, { id: b.id, br: 'body' }, target, '+ insérer dans la boucle'));
      }
      if (b.k === 'cond') {
        flat(b.then, depth + 1, out, ctx, active, target);
        out.push(slotRow(depth + 1, { id: b.id, br: 'then' }, target, '+ insérer dans le si'));
        out.push('<div class="row row-else"><span class="ln"></span><div class="row-body" style="padding-left:' + depth * 24 + 'px"><span class="else-tag">sinon :</span></div></div>');
        flat(b.other, depth + 1, out, ctx, active, target);
        out.push(slotRow(depth + 1, { id: b.id, br: 'other' }, target, '+ insérer dans le sinon'));
      }
    });
  }

  /* ---------- Rendering: board ---------- */
  function cellHtml(lv, w, x, y) {
    var t = cellType(lv, w, x, y), h = '';
    var base = t === 'floor' || t === 'exit' || t === 'door' || t === 'crystal' || t === 'signal' || t === 'trap';
    if (base) h += '<div class="tile" style="background:' + ((x + y) % 2 ? '#E2DEFF' : '#D3CCFF') + '"></div>';
    if (t === 'wall' || t === 'term') h += '<div class="wall"></div>';
    if (t === 'term') h += '<div class="term">' + lv.doorCode + '<span class="caret blink"></span></div>';
    if (t === 'pit') h += '<div class="pit-edge"></div><div class="pit-hole"></div>';
    if (t === 'trap') h += '<svg class="trap" width="44" height="34" viewBox="0 0 44 34" aria-hidden="true"><path d="M2 32L9 8l7 24zM15 32l7-28 7 28zM28 32l7-24 7 24z" fill="#FF7E67" stroke="#A83A2A" stroke-width="2" stroke-linejoin="round"/></svg>';
    if (t === 'exit') h += '<div class="exit-ring pulse"></div><div class="exit-dot"></div>';
    if (t === 'crystal') h += '<div class="crystal bob" data-crystal="' + x + ',' + y + '"><svg width="26" height="34" viewBox="0 0 26 34" aria-hidden="true"><path d="M13 1l12 11-12 21L1 12z" fill="#5FD3FF" stroke="#1F7FAE" stroke-width="2" stroke-linejoin="round"/><path d="M1 12h24M13 1l-5 11 5 21 5-21z" fill="none" stroke="#C9F1FF" stroke-width="1.5" stroke-linejoin="round"/></svg></div>';
    if (t === 'signal') {
      var c = w.signal === 'rouge' ? '#FF5D73' : '#57E389';
      h += '<div class="signal"><span class="signal-light" style="background:' + c + ';box-shadow:0 0 16px ' + c + ',0 0 4px ' + c + '"></span></div>';
    }
    if (t === 'door') h += '<div class="door"><span class="door-lock"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#FFD25E" stroke-width="2.6" stroke-linecap="round" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg></span></div>';
    return '<div class="cell">' + h + '</div>';
  }
  function buildBoard(lv, w) {
    var cols = lv.map[0].length, rows = lv.map.length, cells = '';
    for (var y = 0; y < rows; y++) for (var x = 0; x < cols; x++) cells += cellHtml(lv, w, x, y);
    el.board.style.width = cols * 60 + 'px';
    el.board.style.height = rows * 60 + 'px';
    el.board.innerHTML =
      '<div class="grid" style="grid-template-columns:repeat(' + cols + ',60px)">' + cells + '</div>' +
      '<div class="bot" id="bot"><div class="bot-fx" id="botFx">' +
      '<div class="bot-dir" id="botDir"><svg class="bot-arrow" width="10" height="16" viewBox="0 0 10 16" aria-hidden="true"><path d="M1 1l8 7-8 7z" fill="#B6F36B"/></svg></div>' +
      '<svg width="60" height="60" viewBox="0 0 60 60" role="img" aria-label="Bip, le robot">' +
      '<ellipse cx="30" cy="55" rx="16" ry="4" fill="rgba(0,0,0,.35)"/>' +
      '<line x1="30" y1="4" x2="30" y2="13" stroke="#C9C3FF" stroke-width="3" stroke-linecap="round"/>' +
      '<circle cx="30" cy="5" r="4.5" fill="#FF7E67"/>' +
      '<rect x="17" y="38" width="26" height="13" rx="5" fill="#C9C3FF"/>' +
      '<circle cx="30" cy="44.5" r="2.6" fill="#5FD3FF"/>' +
      '<rect x="12" y="49" width="11" height="6" rx="3" fill="#3B3296"/>' +
      '<rect x="37" y="49" width="11" height="6" rx="3" fill="#3B3296"/>' +
      '<rect x="10" y="12" width="40" height="28" rx="11" fill="#F6F5FF"/>' +
      '<rect x="15" y="17" width="30" height="17" rx="8" fill="#1B1840"/>' +
      '<circle id="eyeL" r="3.4" fill="#B6F36B"/><circle id="eyeR" r="3.4" fill="#B6F36B"/>' +
      '</svg></div></div>';
    lastFxKey = null;
  }
  function updateBoard(lv, f, moveMs, fx) {
    var px = f ? f.x : lv.start[0], py = f ? f.y : lv.start[1];
    var dir = f ? f.dir : 0, rot = f ? f.rot : 0;
    var bot = $('bot'), botDir = $('botDir'), botFx = $('botFx');
    bot.style.transition = botDir.style.transition = 'transform ' + moveMs + 'ms ease';
    bot.style.transform = 'translate(' + px * 60 + 'px,' + py * 60 + 'px)';
    botDir.style.transform = 'rotate(' + rot + 'deg)';
    var eyeY = 25.5 + DIRS[dir][1] * 2.5;
    $('eyeL').setAttribute('cx', 24 + DIRS[dir][0] * 3); $('eyeL').setAttribute('cy', eyeY);
    $('eyeR').setAttribute('cx', 36 + DIRS[dir][0] * 3); $('eyeR').setAttribute('cy', eyeY);

    // Relance l'animation à chaque nouvelle image, même si l'effet est identique
    var fxKey = (f ? state.fi : -1) + '|' + fx;
    if (fxKey !== lastFxKey) {
      lastFxKey = fxKey;
      botFx.className = 'bot-fx';
      if (fx) { void botFx.offsetWidth; botFx.className = 'bot-fx fx-' + fx; }
    }

    el.board.querySelectorAll('[data-crystal]').forEach(function (c) {
      c.style.visibility = f && f.got[c.getAttribute('data-crystal')] ? 'hidden' : '';
    });
    var door = el.board.querySelector('.door');
    if (door) door.classList.toggle('open', !!(f && f.door));
  }

  /* ---------- Rendering: overlays ---------- */
  function overlayHtml(lv, say) {
    if (state.outcome === 'fail' || state.outcome === 'partial') {
      return '<div class="fail pop"><span class="fail-icon"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#2A1010" stroke-width="2.6" stroke-linecap="round" aria-hidden="true"><path d="M12 8v5"/><path d="M12 17h.01"/><circle cx="12" cy="12" r="9"/></svg></span>' +
        '<div class="fail-body"><span class="fail-title">' + esc(state.failTitle) + '</span><span class="fail-msg">' + esc(state.msg) + '</span></div>' +
        '<div class="fail-actions">' +
        (state.outcome === 'partial' ? '<button class="hov btn-case" data-action="seecase">Voir ce cas</button>' : '') +
        '<button class="hov btn-fix" data-action="reset">Corriger le programme</button></div></div>';
    }
    if (state.outcome === 'win') {
      var cc = ['#B6F36B', '#FFD25E', '#5FD3FF', '#FF7E67', '#B9A6FF'], conf = '';
      for (var q = 0; q < 22; q++) conf += '<span class="conf" style="left:' + (q * 37) % 100 + '%;background:' + cc[q % 5] + ';animation-delay:' + ((q * 7) % 10) / 10 + 's"></span>';
      var stars = [1, 2, 3].map(function (k) { return star(k <= state.lastStars ? '#FFD25E' : '#3A3577', k === 2 ? 58 : 44); }).join('');
      var stat = state.lastCount + ' blocs' + (state.lastStars === 3 ? ' · solution parfaite !' : ' · la solution idéale en utilise ' + lv.optimal);
      return '<div class="win">' + conf + '<div class="win-card pop">' +
        '<div class="win-stars">' + stars + '</div>' +
        '<span class="win-title">Niveau réussi !</span>' +
        '<span class="win-text">' + esc(lv.learned) + '</span>' +
        '<span class="win-stat">' + esc(stat) + '</span>' +
        '<div class="win-actions"><button class="hov btn-replay" data-action="reset">Rejouer</button>' +
        '<button class="hov btn-next" data-action="next">' + (state.L < 3 ? 'Niveau suivant' : 'Revenir au niveau 1') +
        '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#14240A" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg></button></div>' +
        '</div></div>';
    }
    return '<div class="bubble"><span class="bubble-avatar"><svg width="30" height="30" viewBox="0 0 60 60" aria-hidden="true"><rect x="8" y="14" width="44" height="32" rx="12" fill="#1B1840"/><circle cx="23" cy="30" r="4.5" fill="#B6F36B"/><circle cx="37" cy="30" r="4.5" fill="#B6F36B"/></svg></span>' +
      '<div class="bubble-text">' + esc(say) + '</div></div>';
  }

  /* ---------- Rendering: mission ---------- */
  function missionHtml(lv, prog) {
    var won = !!state.done[state.L];
    var hn = state.hints[state.L];
    var checks = lv.checks.map(function (c) {
      var ok = !!c.f(prog, won);
      return '<div class="check"><span class="check-box' + (ok ? ' ok' : '') + '">' +
        (ok ? '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#14240A" stroke-width="4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 12l5 5L20 6"/></svg>' : '') +
        '</span><span class="check-text' + (ok ? ' ok' : '') + '">' + esc(c.t) + '</span></div>';
    }).join('');
    var hints = lv.hints.slice(0, hn).map(function (t, i) {
      return '<div class="hint pop"><span class="hint-n">' + (i + 1) + '</span><span class="hint-t">' + esc(t) + '</span></div>';
    }).join('');
    var example = lv.example.map(function (e) { return '<div style="padding-left:' + e.d * 22 + 'px">' + esc(e.t) + '</div>'; }).join('');

    return '<section class="card card-intro">' +
      '<span class="lv-badge" style="background:' + lv.color + '">Niveau ' + lv.num + ' · ' + esc(lv.concept) + '</span>' +
      '<h1>' + esc(lv.name) + '</h1><p class="lv-mission">' + esc(lv.mission) + '</p></section>' +
      '<section class="card card-concept"><div class="concept-head"><span class="concept-icon">' +
      '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#2A2010" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 18h6"/><path d="M10 21h4"/><path d="M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3z"/></svg></span>' +
      '<div class="concept-titles"><span class="label">Le concept</span><span class="concept-title">' + esc(lv.conceptTitle) + '</span></div></div>' +
      '<p class="concept-text">' + esc(lv.conceptText) + '</p><div class="example mono">' + example + '</div></section>' +
      '<section class="card"><span class="label">Objectifs</span>' + checks + '</section>' +
      '<section class="card card-hints"><button class="hov btn-hint" data-action="hint"' + (hn >= 3 ? ' disabled' : '') + '>' +
      '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#FFD25E" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6v.6"/><path d="M12 17h.01"/></svg>' +
      (hn >= 3 ? 'Tous les indices sont affichés' : "Besoin d'un indice ? (" + (hn + 1) + '/3)') + '</button>' + hints + '</section>';
  }

  /* ---------- Main render ---------- */
  function render() {
    var st = state, L = st.L, lv = LEVELS[L];
    var w = lv.worlds[st.worlds[L]] || {};
    var f = st.frames ? st.frames[Math.min(st.fi, st.frames.length - 1)] : null;
    var prog = st.progs[L], target = st.targets[L], busy = !!st.running;

    // Header
    var total = 0;
    setHTML(el.levels, LEVELS.map(function (l, i) {
      var stars = st.done[i] || 0, on = i === L;
      var numBg = on ? '#B6F36B' : (stars ? '#5B50C9' : '#221E52');
      return (i > 0 ? '<span class="lvl-line" aria-hidden="true" style="background:' + (st.done[i - 1] ? '#B6F36B' : '#2C2866') + '"></span>' : '') +
        '<button class="hov lvl-btn' + (on ? ' on' : '') + '" data-action="level" data-i="' + i + '"' + (on ? ' aria-current="page"' : '') + '>' +
        '<span class="lvl-num" style="background:' + numBg + ';color:' + (on ? '#14240A' : '#F3F1FF') + '">' + l.num + '</span>' +
        '<span class="lvl-info"><span class="lvl-concept">' + esc(l.concept) + '</span><span class="lvl-stars">' +
        [1, 2, 3].map(function (k) { return star(k <= stars ? '#FFD25E' : '#3A3577', 12); }).join('') + '</span></span></button>';
    }).join(''));
    Object.keys(st.done).forEach(function (k) { total += st.done[k]; });
    el.totalStars.textContent = total;

    // Program rows (also builds the line map used by the bubble and target label)
    var rows = [], ctx = { line: 0, map: {} };
    flat(prog, 0, rows, ctx, f ? f.active : null, target);
    rows.push(slotRow(0, null, target, '+ ajouter à la fin du programme'));

    // Mission
    setHTML(el.mission, missionHtml(lv, prog));

    // Stage
    el.sector.textContent = lv.sector;
    el.multi.hidden = lv.worlds.length <= 1;
    el.multi.textContent = 'Tirage ' + (st.worlds[L] + 1) + ' / ' + lv.worlds.length + ' · change à chaque essai';
    var count = countBlocks(prog);
    el.count.textContent = lv.max ? (count + ' / ' + lv.max + ' blocs') : (count + (count > 1 ? ' blocs' : ' bloc'));
    el.count.style.color = lv.max && count > lv.max ? '#FF7E67' : '#C9C4EE';

    var key = L + '-' + st.worlds[L];
    if (key !== boardKey) { boardKey = key; buildBoard(lv, w); }
    updateBoard(lv, f, Math.round(SPEEDS[st.speed] * 0.8), st.outcome === 'win' ? 'win' : (f ? f.fx : ''));

    var say = lv.intro;
    if (f) {
      if (f.say) say = f.say;
      else if (f.active && ctx.map[f.active]) say = 'Ligne ' + ctx.map[f.active].line + ' : ' + ctx.map[f.active].text;
    }
    setHTML(el.overlay, overlayHtml(lv, say));

    // Controls
    el.runBtn.disabled = el.stepBtn.disabled = el.clearBtn.disabled = busy;
    el.runLabel.textContent = busy ? 'En cours…' : ((st.frames && !st.outcome && st.fi > 0) ? 'Continuer' : 'Exécuter');
    setHTML(el.speeds, ['Lent', 'Normal', 'Rapide'].map(function (lb, i) {
      var on = st.speed === i;
      return '<button class="speed-btn' + (on ? ' on' : '') + '" data-action="speed" data-i="' + i + '" aria-pressed="' + on + '">' + lb + '</button>';
    }).join(''));

    // Memory
    var mem = [];
    if (f) {
      Object.keys(f.vars).forEach(function (k) { mem.push({ name: k, val: f.vars[k], tag: '#FFD25E', kind: 'variable' }); });
      Object.keys(f.loops).forEach(function (k) { mem.push({ name: k, val: f.loops[k], tag: '#B9A6FF', kind: 'compteur de boucle' }); });
    }
    setHTML(el.memory, mem.length
      ? '<div class="mem-list">' + mem.map(function (m) {
        return '<div class="mem pop"><span class="mem-name" style="background:' + m.tag + '">' + esc(m.name) + '</span>' +
          '<span class="mem-val" style="border-color:' + m.tag + '">' + esc(m.val) + '</span><span class="mem-kind">' + m.kind + '</span></div>';
      }).join('') + '</div>'
      : "<span class=\"mem-empty\">Vide pour l'instant. Lance le programme : chaque variable apparaîtra ici comme une boîte avec son étiquette.</span>");

    // Console
    var shown = f ? st.log.slice(0, f.logLen).slice(-7) : [];
    setHTML(el.console, shown.length
      ? shown.map(function (t, i) { return '<div style="color:' + (i === shown.length - 1 ? '#B6F36B' : '#C9C4EE') + '">&gt; ' + esc(t) + '</div>'; }).join('')
      : '<div style="color:#948DCB">&gt; Prêt. Appuie sur Exécuter.</div>');

    // Palette & program
    setHTML(el.palette, lv.palette.map(function (k) {
      var d = BLOCKS[k];
      return '<button class="hov pal-btn" data-action="add" data-k="' + k + '" title="' + esc(d.desc) + '" style="background:' + CAT[d.cat] + '"' + (busy ? ' disabled' : '') + '>' +
        '<span class="pal-icon"><svg width="26" height="26" viewBox="0 0 24 24" aria-hidden="true"><path d="' + d.icf + '" fill="#16123A"/><path d="' + d.ics + '" fill="none" stroke="#16123A" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"/></svg></span>' +
        '<span class="pal-text"><span class="pal-desc">' + esc(d.desc) + '</span><span class="pal-label">' + esc(d.label) + '</span></span></button>';
    }).join(''));

    var tl = 'à la fin du programme';
    if (target && ctx.map[target.id]) {
      tl = 'dans « ' + ctx.map[target.id].text + ' »' + (target.br === 'then' ? ' (si vrai)' : target.br === 'other' ? ' (sinon)' : '');
    }
    el.targetLabel.textContent = tl;

    var empty = prog.length ? '' :
      '<div class="prog-empty"><svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="#5B5596" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 6l-6 6 6 6"/><path d="M16 6l6 6-6 6"/></svg>' +
      '<span class="prog-empty-title">Ton programme est vide</span>' +
      "<span class=\"prog-empty-text\">Clique sur un bloc au-dessus pour l'ajouter. Le programme se lit de haut en bas, comme une recette.</span></div>";
    setHTML(el.prog, empty + rows.join(''));
  }

  /* ---------- Events ---------- */
  document.addEventListener('click', function (e) {
    var b = e.target.closest('[data-action]');
    if (!b || b.disabled) return;
    var id = b.getAttribute('data-id');
    switch (b.getAttribute('data-action')) {
      case 'run': run(); break;
      case 'step': step(); break;
      case 'reset': reset(); break;
      case 'seecase': seeCase(); break;
      case 'next': goLevel((state.L + 1) % LEVELS.length); break;
      case 'level': goLevel(+b.getAttribute('data-i')); break;
      case 'speed': setSpeed(+b.getAttribute('data-i')); break;
      case 'hint': showHint(); break;
      case 'clear': clearAll(); break;
      case 'add': addBlock(b.getAttribute('data-k')); break;
      case 'remove': removeBlock(id); break;
      case 'inc': bumpNum(id, 1); break;
      case 'dec': bumpNum(id, -1); break;
      case 'cycle': cycleCond(id); break;
      case 'target': setTarget(id ? { id: id, br: b.getAttribute('data-br') } : null); break;
    }
  });
  document.addEventListener('change', function (e) {
    var t = e.target;
    if (t.getAttribute && t.getAttribute('data-action') === 'setval') setVal(t.getAttribute('data-id'), t.value);
  });

  render();
})();
