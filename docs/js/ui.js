// The page: shows what the controller knows and hands over what the visitor does.
(function (C) {
  'use strict';
  const $ = id => document.getElementById(id), hex = C.icons.hex, demo = new URLSearchParams(location.search).has('demo');
  const make = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
  const button = (label, onclick, props = {}) => make('button', { type: 'button', textContent: label, onclick, ...props });
  const say = text => { $('say').textContent = ''; requestAnimationFrame(() => { $('say').textContent = text; }); };
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;

  const ctl = new C.Controller(C.testOptions || {}), view = new C.CubeView($('view')), show = new C.Show(), music = new C.Music();
  C.page = { ctl, view, show, music, get home() { return home; }, get player() { return show.player; } };                                 // for the console and the tests

  // A row of buttons of which one is chosen. options: { value, label, text, style }. Arrow keys move, as in any radio group.
  function choice(box, options, pick) {
    const buttons = options.map(o => {
      const b = button(o.text || '', () => { show(o.value); pick(o.value); }, { className: o.className || '', title: o.title || '' });
      b.setAttribute('role', 'radio'); b.setAttribute('aria-label', o.label || o.text); if (o.style) b.style.cssText = o.style;
      return b;
    });
    box.replaceChildren(...buttons);
    box.onkeydown = e => {
      const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key], i = buttons.indexOf(document.activeElement);
      if (!d || i < 0) return;
      e.preventDefault(); const b = buttons[(i + d + buttons.length) % buttons.length]; b.focus(); b.click();
    };
    function show(value) {
      const at = options.findIndex(o => o.value === value);
      buttons.forEach((b, i) => { b.setAttribute('aria-checked', String(i === at)); b.tabIndex = i === Math.max(0, at) ? 0 : -1; });
    }
    return { show, buttons };
  }

  // ---------------- connection ----------------
  const Transport = demo ? null : C.help.transport(), sim = demo ? new C.SimCube({ boot: 900 }) : null;
  let choosing = false, trouble = null, lastPort = null, link = null, savedTimer = 0, wasSaving = false;
  if (demo) C.page.sim = sim;

  const STATE = { off: 'Not connected', choosing: 'Choose the port of the cube', starting: 'The cube is starting', on: 'Connected', silent: 'No answer, trying again', lost: 'Unplugged', failed: 'Not connected' };
  function showState() {
    const s = choosing ? 'choosing' : ctl.state, body = document.body, can = demo || Transport;
    body.dataset.link = s; stayAwake();
    if (s === 'on') delete body.dataset.first;
    $('state').textContent = can || s !== 'off' ? STATE[s] : 'Not possible in this browser';
    $('connect').hidden = !can || !['off', 'lost', 'failed'].includes(s);
    $('connect').textContent = s === 'off' ? 'Connect' : 'Connect again';
    $('disconnect').hidden = !['starting', 'on', 'silent'].includes(s);
    $('disconnect').textContent = s === 'starting' ? 'Cancel' : 'Disconnect';
    $('controls').inert = s !== 'on';
    if (s !== 'on') { $('saved').textContent = ''; wasSaving = false; }
    showHelp(s, can);
    showSource();
  }
  function showHelp(s, can) {
    const box = $('help'), out = [], p = text => out.push(make('p', { textContent: text }));
    const demoLink = () => { const a = make('a', { href: '?demo', textContent: 'Try the demo without a cube' }); out.push(make('p', {}, a)); };
    if (!can) { p(C.help.unsupported()); demoLink(); }
    else if (s === 'choosing') p(C.help.firefox ? 'Firefox first asks whether this page may use serial ports, then shows the list.' : C.help.system === 'android' ? 'Pick USB Serial in the list.' : 'Pick USB-SERIAL CH340 or USB Serial in the list.');
    else if (s === 'lost') p('Plug the cube in again, then connect.');
    else if (trouble || s === 'failed') {
      const t = C.help.text(trouble || ctl.reason);
      p(t.head);
      if (t.items.length) out.push(make('ul', {}, ...t.items.map(i => make('li', {}, ...[].concat(i).map(x => typeof x === 'string' ? x : x.code ? make('code', { textContent: x.code }) : make('a', { href: x.href, textContent: x.text, target: '_blank', rel: 'noopener noreferrer' }))))));
      if (s === 'failed' && ctl.reason === 'open' && ctl.detail) p('The browser says: ' + ctl.detail);
      if (t.all) out.push(make('p', {}, button('Show all ports', () => connect(true))));
    } else if (s === 'off') { p(C.help.system === 'android' ? 'Plug the cube into this phone with a USB cable.' : 'Plug the cube into this computer with a USB cable.'); demoLink(); }
    box.replaceChildren(...out);
  }

  async function connect(all) {
    if (demo) { link = link || new C.SimTransport(sim); return start(link); }
    choosing = true; trouble = null; showState();
    let port;
    try { port = await Transport.choose(all === true); } catch (e) { choosing = false; trouble = 'noport'; showState(); return; }
    choosing = false; lastPort = port;
    return start(new Transport(port));
  }
  async function start(transport) {
    trouble = null;
    if (!await ctl.connect(transport)) return;
    say('Connected');
  }
  $('connect').onclick = () => connect(false);
  $('disconnect').onclick = () => ctl.disconnect();
  // Plugged in again: browsers that still know the port tell us, then no click is needed.
  if (Transport) {
    const bus = Transport === C.UsbTransport ? navigator.usb : navigator.serial, facts = p => p.getInfo ? Object.values(p.getInfo()).join() : p.vendorId + ',' + p.productId;
    bus.addEventListener('connect', e => { const port = e.device || e.port || e.target; if (ctl.state === 'lost' && lastPort && facts(port) === facts(lastPort)) { lastPort = port; start(new Transport(port)); } });
  }

  function showSaved() {
    const busy = ctl.status.saving || ctl.jobs.size > 0;
    if (busy) { clearTimeout(savedTimer); $('saved').textContent = 'Saving'; }
    else if (wasSaving) { $('saved').textContent = 'Saved'; savedTimer = setTimeout(() => { $('saved').textContent = ''; }, 3000); }
    wasSaving = busy;
  }

  // ---------------- the picture ----------------
  let drawing = false, edit = null;          // edit: the message in the editor, { slot, m }
  const LIGHT = [1, 0.86, 0.72, 0.58, 0.45];
  let source = '', look = null, paused = still;
  let live = false;                          // the page shows what the cube shows, picture by picture
  const signs = new C.engine.Canvas();
  function drawPicture() {
    if (!live || !show.sign) return view.draw(show.picture());
    signs.clear(); C.drawSign(signs, show.sign, home ? homeStatus : ctl.status); view.draw(signs.px);
  }
  ctl.onRun = () => {
    view.follow(ctl.run.moves);
    if (music.on && ctl.run.moves !== musicMoves) return stopMusic(true);      // the button of the cube ends the music
    if (live && !paused && !home) show.report(ctl.run, performance.now());
  };
  // Without a cube the picture is a cube of its own: it plays by itself, and its button does what the real one does.
  const FIRST = [2, 4, 11, 13, 0, 12];       // the best ones to begin with
  let home = null, homeStatus = null, homeMessages = null;
  const lookHome = () => { home.advance(); return C.readStatus(home.handle(C.CMD.STATUS, [])); };
  function setHome() {
    const alone = 'first' in document.body.dataset || ['off', 'lost', 'failed'].includes(ctl.state);
    if (alone === !!home) return;
    if (!alone) { home = null; return; }
    home = new C.SimCube({ boot: 0 }); const s = home.set;
    if (ctl.order.length) {                  // it goes on with what was on the cube
      const { mode, item, level } = ctl.status; homeMessages = ctl.messages.slice();
      s.order = ctl.order.slice(); s.level = level; s.messages = homeMessages.map(m => m ? { ...m, chars: m.items.map(i => i.icon ? C.SLOT_CHAR : i.ch.charCodeAt(0)) } : { chars: [] }); home.items = ctl.last.slice(); home.play(mode, item);
    } else {
      homeMessages = s.messages.map(m => m.chars.length ? { ...m, items: m.chars.map(c => ({ ch: String.fromCharCode(c) })) } : null);
      s.order = [...FIRST, ...s.order.filter(m => !FIRST.includes(m))]; s.auto = true; home.play(0, FIRST[0]);
    }
    homeStatus = lookHome();
  }
  function stepHome() {
    if (paused) home.since = home.now();     // it does not move on meanwhile
    const old = homeStatus; homeStatus = lookHome();
    if (['mode', 'item', 'level'].some(k => old[k] !== homeStatus[k])) showSource();
    if (!paused) show.report(homeStatus.run, performance.now());
  }
  view.onSharp = sharp => { $('slow').hidden = sharp === 1; };
  view.onButton = down => { if (home) home.button(down); else ctl.press(down); };
  function setSource(key, draw, param, name, noteText) {
    $('shown').textContent = name; $('shown-note').textContent = noteText;
    if (key === source) return;
    show.play(draw, param, !source || paused || drawing || edit || music.on); source = key;
    if (paused) for (let i = 0; i < 110; i++) show.step();
    drawPicture();
  }
  function showSource() {
    setHome();
    const on = ctl.state === 'on', { mode, item, preview, level } = home ? homeStatus : ctl.status, messages = home ? homeMessages : ctl.messages, playing = !on ? home && homeStatus.auto ? 'one of the animations' : '' : demo ? 'playing' : 'playing on the cube';
    const now = !!home || on && !drawing && !edit && !preview && !music.on; if (live && !now) show.free(); live = now;
    view.light = LIGHT[level]; view.dirty = true;
    if (music.on) return setSource('music', c => music.draw(c), null, 'Music', demo ? 'from your microphone' : 'from your microphone to the cube');
    if (drawing) return setSource('icon ' + hex(C.icons.pack(sketch)), C.drawStill, C.icons.pack(sketch), 'Your icon', on && !demo ? 'on the cube while you draw' : 'preview');
    if (edit) return messageSource(edit.m, edit.slot === item && mode === C.MESSAGES ? playing : 'preview');
    if (preview) return;
    if (mode === C.MESSAGES) return messages[item] && messageSource(messages[item], home ? '' : playing);
    setSource('mode ' + item, C.mode(item).draw, null, C.mode(item).name, playing);
  }
  const keyOf = m => m.color + ' ' + m.speed + ' ' + m.items.map(i => i.ch || hex(i.icon)).join('');
  function messageSource(m, text) { setSource('message ' + keyOf(m), C.drawMessage, { ...m, start: look === null ? 0 : Math.max(0, Math.min(look, m.items.length - 1)) }, 'Message', text); look = null; }
  let last = 0, owed = 0;
  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min(100, now - last); last = now;
    if (home) stepHome();
    if (music.on) { music.step(now); showHeard(); }
    if (!paused) {
      owed += dt; let n = 0;
      if (live && show.seed !== null) { n = +show.follow(performance.now()); owed = 0; }
      while (owed >= 16) { show.step(); owed -= 16; n++; }
      if (n) drawPicture();
    }
    view.draw();
  }
  $('pause').onclick = () => { paused = !paused; showPause(); };
  function showPause() { $('pause').textContent = paused ? 'Play' : 'Pause'; $('pause').setAttribute('aria-label', paused ? 'Play the preview' : 'Pause the preview'); $('pause').removeAttribute('aria-pressed'); }

  // ---------------- the two modes ----------------
  const tabs = [$('tab-0'), $('tab-1'), $('tab-2')]; let musicOpen = false;
  const enter = tab => { musicOpen = tab === 2; if (musicOpen) { if (edit) closeEditor(); music.paint($('bars')); } else { stopMusic(); ctl.enter(tab); } showMode(); if (musicOpen) music.paint($('bars')); };
  tabs.forEach((b, tab) => { b.onclick = () => enter(tab); });
  $('tabs').onkeydown = e => { if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); const m = (tabs.findIndex(b => !b.tabIndex) + (e.key === 'ArrowLeft' ? 2 : 1)) % 3; enter(m); tabs[m].focus(); } };
  function showMode() {
    const { mode, item } = ctl.status;
    if (mode !== C.MESSAGES && edit) closeEditor();
    const tab = musicOpen ? 2 : mode; tabs.forEach((b, i) => { b.setAttribute('aria-selected', String(i === tab)); b.tabIndex = i === tab ? 0 : -1; $('panel-' + i).hidden = i !== tab; });
    for (const r of rows.values()) { const now = mode === C.ANIMATIONS && r.id === item; mark(r.el, now); }
    [...$('msgs').children].forEach(el => mark(el, mode === C.MESSAGES && +el.dataset.slot === item));
  }
  function mark(el, now) { el.classList.toggle('now', now); const b = el.querySelector('.play'); if (now) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current'); }

  // Both lists can be reordered, by dragging the grip or with the arrow keys on it.
  const LISTS = {
    anims: { el: $('list'), move(from, to) { const o = ctl.order.slice(); o.splice(to, 0, ...o.splice(from, 1)); ctl.setOrder(o); } },
    msgs: { el: $('msgs'), move(from, to) { const o = ctl.used(); o.splice(to, 0, ...o.splice(from, 1)); ctl.arrange(o); } },
  };
  function grip(kind, el, name) {
    const list = LISTS[kind], b = button('', null, { className: 'grip', innerHTML: GRIP }), at = () => [...list.el.children].indexOf(el);
    b.setAttribute('aria-label', name + ': move, with the arrow keys or by dragging');
    b.onkeydown = e => { const d = { ArrowUp: -1, ArrowDown: 1 }[e.key]; if (d) { e.preventDefault(); move(kind, at(), at() + d, name); } };
    b.onpointerdown = e => drag(e, kind, el, b, name);
    return b;
  }
  function move(kind, from, to, name) {
    const list = LISTS[kind], n = list.el.children.length;
    if (to < 0 || to >= n || to === from) return;
    list.move(from, to); list.el.children[to].querySelector('.grip').focus({ preventScroll: true });
    say(`${name}, place ${to + 1} of ${n}`);
  }

  // ---------------- animations ----------------
  const rows = new Map(), GRIP = '<svg width="10" height="16" viewBox="0 0 10 16" fill="currentColor" aria-hidden="true"><path d="M1 1h3v3H1zM6 1h3v3H6zM1 6.5h3v3H1zM6 6.5h3v3H6zM1 12h3v3H1zM6 12h3v3H6z"/></svg>';
  function row(id) {
    if (rows.has(id)) return rows.get(id);
    const name = C.mode(id).name, canvas = make('canvas', { width: 52, height: 52 }), el = make('li', { className: 'item' }); canvas.setAttribute('aria-hidden', 'true');
    const start = button('', () => ctl.play(C.ANIMATIONS, id), { className: 'play' }), on = make('input', { type: 'checkbox', onchange: () => toggle(id) }); start.append(canvas, name);
    on.setAttribute('role', 'switch'); on.setAttribute('aria-label', name + ' switched on');
    el.append(grip('anims', el, name), start, make('label', { className: 'tap' }, on));
    const r = { id, canvas, on, el }; paintStill(r); rows.set(id, r);
    return r;
  }
  // a frame that shows much of the animation: out of the first 7 s, the one with the most dots lit but not all
  // Small pictures for the list, by the number of the animation: the front as five rows from the top, then the colours of a, b, c ...
  // They are the colours the animation has on the cube.
  const STILLS = [
    ['abcde abcde abcde abcde abcde', [250, 0, 80], [255, 60, 0], [219, 160, 0], [170, 185, 0], [31, 168, 67]],      // Rainbow
    ['aabbc abdcc abbce dbbce bbcee', [161, 0, 96], [154, 0, 156], [130, 0, 161], [255, 60, 240], [70, 0, 165]],     // Pulse
    ['acccb .acb. ..b.. .bca. bccca', [0, 127, 225], [225, 0, 92], [150, 88, 8]],                                    // DNA
    ['c.b.c .bab. baaab .bab. c.b.c', [255, 150, 20], [220, 103, 3], [156, 73, 1]],                                  // Fireworks
    ['.a... b.b.. c.c.c ..d.d ...d.', [140, 210, 240], [0, 160, 220], [0, 90, 220], [0, 20, 160]],                     // Wave
    ['aaaa. ...a. .aaa. .a... .ab.c', [0, 130, 4], [0, 249, 0], [255, 0, 0]],                                        // Snake
    ['..c.. .cb.. .bbc. cbabc baaab', [255, 156, 0], [248, 100, 0], [186, 41, 0]],                                   // Fire
    ['aa.bb ab.ab aa.bb ab.ab aa.bb', [255, 105, 0], [0, 120, 255]],                                                 // Swap
    ['.aaa. aaaaa b.b.b .b.b. b.b.b', [160, 172, 195], [0, 32, 250]],                                                // Storm
    ['.a.a. aaaaa aaaaa .aaa. ..a..', [230, 0, 0]],                                                                  // Heart
    ['a.... ab... a.b.. a..b. aaaaa', [254, 136, 1], [110, 55, 0]],                                                  // Fold
    ['.bbb. baaab baaab baaab .bbb.', [0, 100, 240], [0, 40, 100]],                                                  // Breathe
    ['aaaaa a...a a...a a...a aaaaa', [221, 0, 223]],                                                                // Boxes
    ['aaaaa .aaa. ..bb. .bb.. ..c..', [0, 190, 255], [0, 100, 225], [0, 10, 195]],                                  // Tornado
    ['.b.a. b...a ..c.. a...b .a.b.', [205, 0, 232], [0, 190, 160], [248, 228, 194]],                                // Atom
    ['aaab. ...b. .cbb. .c... .cccc', [255, 0, 110], [0, 150, 160], [250, 130, 0]],                                     // Pipes
    ['.aaa. ..a.. ..... bbcc. bddcc', [215, 0, 170], [255, 90, 0], [0, 150, 160], [60, 200, 0]]];                    // Tetris
  function paintStill(r) {
    const px = new Uint8Array(375), [rows = '', ...ink] = STILLS[r.id] || [];
    rows.split(' ').forEach((row, down) => [...row].forEach((k, x) => { if (k !== '.') px.set(ink[k.charCodeAt(0) - 97], (x * 25 + 4 - down) * 3); }));
    C.paintInto(r.canvas, px);
  }
  function toggle(id) {
    const o = ctl.order.map(m => (m & 127) === id ? m ^ C.OFF : m);
    if (o.every(m => m & C.OFF)) { rows.get(id).on.checked = true; return hint('One animation has to stay on.'); }
    ctl.setOrder(o);
  }
  let hintTimer = 0;
  function hint(text) { $('hint').textContent = text; clearTimeout(hintTimer); hintTimer = setTimeout(showList, 4000); }
  function showList() {
    const els = ctl.order.map(m => { const r = row(m & 127), off = !!(m & C.OFF); r.on.checked = !off; r.el.classList.toggle('off', off); return r.el; });
    const list = $('list'); if (els.some((e, i) => list.children[i] !== e) || list.children.length !== els.length) list.replaceChildren(...els);
    $('hint').textContent = ctl.order.some(m => m & C.OFF) ? 'The button and auto play skip what is off.' : '';
    showMode();
  }
  // Dragging, for mouse, pen and finger. The list scrolls along when the pointer comes near the edge.
  function drag(e, kind, el, handle, name) {
    if (e.button) return;
    e.preventDefault(); handle.focus({ preventScroll: true }); handle.setPointerCapture(e.pointerId);
    const others = [...LISTS[kind].el.children], from = others.indexOf(el), h = el.offsetHeight, y0 = e.clientY + scrollY, spot = dy => Math.max(0, Math.min(others.length - 1, from + Math.round(dy / h)));
    let y = e.clientY, alive = true;
    el.classList.add('drag');
    const step = () => {
      if (!alive) return;
      const stage = document.querySelector('.stage').getBoundingClientRect(), top = stage.width > innerWidth * 0.9 ? stage.bottom + $('tabs').offsetHeight : 0;
      if (y < top + 40) scrollBy({ top: -9, behavior: 'instant' }); else if (y > innerHeight - 50) scrollBy({ top: 9, behavior: 'instant' });
      const dy = y + scrollY - y0, to = spot(dy);
      el.style.transform = `translateY(${Math.max(-from * h, Math.min((others.length - 1 - from) * h, dy))}px)`;
      others.forEach((o, i) => { if (o !== el) o.style.transform = i > from && i <= to ? `translateY(${-h}px)` : i < from && i >= to ? `translateY(${h}px)` : ''; });
      requestAnimationFrame(step);
    };
    const end = done => {
      if (!alive) return;
      alive = false; el.classList.remove('drag'); handle.onpointermove = handle.onpointerup = handle.onpointercancel = null;
      for (const o of others) { o.style.transition = 'none'; o.style.transform = ''; }
      if (done) move(kind, from, spot(y + scrollY - y0), name);
      requestAnimationFrame(() => { for (const o of others) o.style.transition = ''; });
    };
    handle.onpointermove = m => { y = m.clientY; };
    handle.onpointerup = m => { y = m.clientY; end(true); };
    handle.onpointercancel = () => end(false);
    step();
  }

  // ---------------- light and auto show ----------------
  const levels = choice($('level'), [1, 2, 3, 4, 5].map(n => ({ value: 5 - n, label: `${n} of 5`, style: `--n:${n}` })), level => ctl.setLight({ level }));
  $('auto').onchange = () => ctl.setLight({ auto: $('auto').checked });
  $('shuffle').onchange = () => ctl.setLight({ shuffle: $('shuffle').checked });
  $('seconds').oninput = () => ctl.setLight({ seconds: +$('seconds').value });
  function showLight() {
    const s = ctl.status;
    levels.show(s.level); levels.buttons.forEach((b, i) => b.classList.toggle('lit', i < 5 - s.level));
    $('auto').checked = s.auto; $('shuffle').checked = s.shuffle; $('mix').hidden = $('each').hidden = !s.auto; $('seconds-out').textContent = s.seconds; if (document.activeElement !== $('seconds') || +$('seconds').value !== s.seconds) $('seconds').value = s.seconds;
  }

  // ---------------- messages ----------------
  function showMessages() {
    const used = ctl.used(), list = $('msgs');
    if (edit && edit.slot !== null && !ctl.messages[edit.slot]) closeEditor();
    list.replaceChildren(...used.map(slot => {
      const m = ctl.messages[slot], el = make('li', { className: 'item' }), name = m.items.map(i => i.ch ? i.ch.toLowerCase() : ' ' + nameOf(hex(i.icon)) + ' ').join('').trim() || 'blank';
      const text = make('span', { className: 'words' }, ...picturesOf(m.items)); if (m.color) text.style.color = css(m.color);
      const start = button('', () => ctl.play(C.MESSAGES, slot), { className: 'play' }), change = button('Edit', () => openEditor(slot), { className: 'edit' });
      start.append(text); start.setAttribute('aria-label', 'Play ' + name); change.setAttribute('aria-label', 'Edit ' + name);
      el.dataset.slot = slot; el.append(grip('msgs', el, name), start, change);
      return el;
    }));
    $('new').hidden = used.length >= C.SLOTS; $('remove').hidden = !edit || edit.slot === null || used.length < 2;
    showMode();
  }
  function openEditor(slot) {
    if (slot === null) {
      const used = ctl.used(); if (used.some((s, i) => s !== i)) ctl.arrange(used);      // so that the new one comes last
      edit = { slot: null, m: { color: 0, speed: 1, items: [] } };
    } else { edit = { slot, m: ctl.messages[slot] }; if (ctl.status.mode !== C.MESSAGES || ctl.status.item !== slot || ctl.status.preview) ctl.play(C.MESSAGES, slot); }
    $('editor').hidden = false; $('panel-1').classList.add('editing'); showMessages(); showEditor(); showSource();
    if (slot === null || !matchMedia('(pointer: coarse)').matches) { text.focus({ preventScroll: true }); putCaret(edit.m.items.length); }
    const stage = document.querySelector('.stage').getBoundingClientRect();
    if (stage.width > innerWidth * 0.9) scrollBy(0, $('panel-1').getBoundingClientRect().top - stage.bottom - $('tabs').offsetHeight);      // on a phone: right under the picture
  }
  function closeEditor() {
    if (!edit) return;
    const slot = edit.slot; if (drawing) openSketch(false); edit = null; look = null;
    $('editor').hidden = true; $('panel-1').classList.remove('editing'); showMessages(); showSource(); keyboard();
    const back = slot !== null && [...$('msgs').children].find(e => +e.dataset.slot === slot); (back ? back.querySelector('.edit') : $('new')).focus({ preventScroll: true });
  }
  // The message in the editor has changed. An empty one is not sent: the cube keeps the last one with something in it.
  function change(part) {
    edit.m = { ...edit.m, ...part };
    if (edit.m.items.length) {
      const fresh = edit.slot === null; if (fresh) edit.slot = ctl.used().length;
      ctl.setMessage(edit.slot, edit.m); if (fresh) { ctl.follow(edit.slot); ctl.onChange('status'); }
    }
    showEditor(); showSource();
  }
  $('new').onclick = () => openEditor(null);
  $('done').onclick = closeEditor;
  $('remove').onclick = () => { const slot = edit.slot; closeEditor(); ctl.removeMessage(slot); $('new').focus({ preventScroll: true }); say('Message deleted'); };
  $('editor').onkeydown = e => { if (e.key === 'Escape') { if (drawing) openSketch(false); else closeEditor(); } };

  // The field is an editable line of letters and small pictures. After every input it is read back into items; it is only
  // written again when something in it had to change (an emoji that became an icon, a sign the cube does not know).
  const text = $('text'), FLAT = C.message.flatHeart();
  let caret = 0, noteTimer = 0;
  const own = { key: 'ledcube.icons', list: [] };
  try { own.list = JSON.parse(localStorage.getItem(own.key) || '[]').filter(h => /^[0-9a-f]{124}0[0-9a-f]$/.test(h)).slice(0, 8); } catch (e) { /* no storage: own icons last until the page closes */ }
  const unhex = h => Uint8Array.from(h.match(/../g), x => parseInt(x, 16));
  const nameOf = h => (C.LIBRARY.find(i => hex(i.data) === h) || { name: 'Own icon' }).name;
  const picture = data => C.thumb(C.iconPx(data), hex(data));
  function note(t, ms = 5000) { $('text-note').textContent = t; clearTimeout(noteTimer); if (t) noteTimer = setTimeout(count, ms); }
  function count() { const n = edit ? edit.m.items.length : 0; $('text-note').textContent = n >= 18 ? `${n} of ${C.MAX_CHARS}` : ''; }

  function toItems(string, dropped = []) {
    const out = [];
    for (const ch of string) {
      if (/[\u200b-\u200d\ufe0e\ufe0f\ufeff\n\r]|[\u{1f3fb}-\u{1f3ff}]/u.test(ch)) continue;      // joins and skin colours
      const icon = C.icons.byEmoji.get(ch), c = C.message.cleanChar(ch);
      if (icon) out.push({ icon: icon.data }); else if (c) out.push({ ch: c }); else dropped.push(ch);
    }
    return out;
  }
  function read(node, dropped) {
    const out = [];
    for (const n of node.childNodes) {
      if (n.nodeType === 3) out.push(...toItems(n.data, dropped));
      else if (n.nodeName === 'IMG') out.push(n.dataset.icon ? { icon: unhex(n.dataset.icon) } : { ch: '*' });
      else out.push(...read(n, dropped));
    }
    return out;
  }
  function picturesOf(items) {
    const out = []; let run = '';
    const flush = () => { if (run) out.push(run); run = ''; };
    for (const it of items) {
      if (it.icon || it.ch === '*') { flush(); const img = make('img', { src: picture(it.icon || FLAT), alt: it.icon ? nameOf(hex(it.icon)) : 'Flat heart', draggable: false }); if (it.icon) img.dataset.icon = hex(it.icon); out.push(img); } else run += it.ch;
    }
    flush(); return out;
  }
  function write(items) { text.replaceChildren(...picturesOf(items)); text.classList.toggle('blank', !items.length); }
  function findCaret() {
    const s = getSelection(); if (!s.rangeCount || !text.contains(s.focusNode)) return;
    const r = document.createRange(); r.setStart(text, 0); r.setEnd(s.focusNode, s.focusOffset); caret = read(r.cloneContents()).length;
  }
  function putCaret(at) {
    caret = at; if (document.activeElement !== text) return;
    let left = at; const r = document.createRange(); r.selectNodeContents(text); r.collapse(false);
    for (const n of text.childNodes) {
      const len = n.nodeType === 3 ? n.data.length : 1;
      if (left <= len) { if (n.nodeType === 3) r.setStart(n, left); else if (left) r.setStartAfter(n); else r.setStartBefore(n); r.collapse(true); break; }
      left -= len;
    }
    const s = getSelection(); s.removeAllRanges(); s.addRange(r);
  }
  // what the cube can hold; says why something was left out
  function limit(items) {
    let why = ''; const out = [];
    for (const it of items) {
      if (out.length === C.MAX_CHARS) { why = `A message can hold ${C.MAX_CHARS} letters and icons.`; break; }
      if (it.icon && !ctl.fits(edit.slot, [...out, it])) why = `All messages together can use ${C.SLOTS} different icons.`; else out.push(it);
    }
    return { out, why };
  }
  function onInput() {
    if (!edit) return;
    const dropped = [], items = read(text, dropped), { out, why } = limit(items); findCaret();
    if (!dropped.length && keyOf({ items }) === keyOf({ items: edit.m.items })) return;       // some browsers tell the end of a composition twice
    const at = Math.min(caret, out.length), plain = [...text.childNodes].every(n => n.nodeName === 'IMG' || n.nodeName === 'BR' || (n.nodeType === 3 && [...n.data].length === toItems(n.data).filter(i => i.ch && i.ch !== '*').length && !/[^\x20-\x7e\u00a0]/.test(n.data)));
    if (why || dropped.length || !plain) { write(out); putCaret(at); }
    text.classList.toggle('blank', !out.length);
    note(why || (dropped.length ? `The cube has no sign for ${[...new Set(dropped)].slice(0, 5).join(' ')}` : '')); if (!why && !dropped.length) count();
    look = Math.max(0, at - 1); change({ items: out });
  }
  function insert(added) {
    const s = getSelection(); let from = caret, items = read(text);
    if (document.activeElement === text && s.rangeCount && !s.isCollapsed) { const r = s.getRangeAt(0), a = document.createRange(); a.setStart(text, 0); a.setEnd(r.startContainer, r.startOffset); from = read(a.cloneContents()).length; items.splice(from, read(r.cloneContents()).length); }
    from = Math.min(from, items.length); items.splice(from, 0, ...added);
    const { out, why } = limit(items), at = Math.min(out.length, from + added.length);
    write(out); putCaret(at); note(why); if (!why) count(); look = Math.max(0, at - 1); change({ items: out });
  }
  text.oninput = e => { if (!e.isComposing) onInput(); };
  text.addEventListener('compositionend', () => setTimeout(onInput));
  text.onpaste = e => { e.preventDefault(); const dropped = []; insert(toItems(e.clipboardData.getData('text/plain'), dropped)); if (dropped.length) note(`The cube has no sign for ${[...new Set(dropped)].slice(0, 5).join(' ')}`); };
  text.ondrop = e => e.preventDefault();
  text.onkeydown = e => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); text.blur(); } };
  document.addEventListener('selectionchange', () => { if (document.activeElement === text) findCaret(); });
  text.onfocus = () => keyboard();
  text.onblur = () => keyboard();

  // the picture shrinks while an on-screen keyboard is open, so that the field stays in sight
  function keyboard() {
    const open = document.activeElement === text && matchMedia('(pointer: coarse)').matches;
    document.body.classList.toggle('typing', open);
    if (open) setTimeout(() => { const v = visualViewport, r = text.getBoundingClientRect(), stage = document.querySelector('.stage').getBoundingClientRect(), top = stage.width > innerWidth * 0.9 ? stage.bottom : 0, bottom = v ? v.offsetTop + v.height : innerHeight; if (r.bottom > bottom - 8) scrollBy(0, r.bottom - bottom + 16); else if (r.top < top) scrollBy(0, r.top - top - 16); }, 60);
  }
  if (window.visualViewport) visualViewport.addEventListener('resize', keyboard);

  const SPEEDS = choice($('speed'), ['Slow', 'Normal', 'Fast'].map((t, i) => ({ value: i, text: t })), speed => change({ speed }));
  const INKS = [1, 3, 4, 5, 6, 7, 8, 9, 11, 12], css = c => `rgb(${C.screen(...C.PALETTE[c].rgb).map(v => Math.round(v * 255)).join()})`;
  const MIXED = 'conic-gradient(#ff5f00 0 60deg,#ffd500 0 120deg,#28e000 0 180deg,#00dcc0 0 240deg,#ff00ab 0 300deg,#ff0017 0)';
  let inks = null, inkList = [];
  function showInk() {
    const c = edit.m.color, list = [0, ...INKS]; if (!list.includes(c)) list.push(c);       // the cube may hold another one
    if (list.join() !== inkList.join()) {
      inkList = list;
      inks = choice($('colors'), list.map(n => ({ value: n, className: 'swatch', label: n ? C.PALETTE[n].name : 'Each letter another colour', title: n ? C.PALETTE[n].name : 'Each letter another colour', style: n ? `--c:${css(n)}` : `--c:${MIXED}` })), color => change({ color }));
    }
    inks.show(c);
  }
  function showTray() {
    const add = data => insert([{ icon: data }]), known = new Set(C.LIBRARY.map(i => hex(i.data)));
    const tile = (data, name) => { const b = button('', () => add(data), { title: name }); b.setAttribute('aria-label', 'Add ' + name); b.append(make('img', { src: picture(data), alt: '', draggable: false })); b.onpointerdown = e => { if (document.activeElement === text) e.preventDefault(); }; return b; };
    const mine = new Set([...ctl.messages.filter(Boolean).flatMap(m => m.items).filter(i => i.icon).map(i => hex(i.icon)), ...own.list].filter(h => !known.has(h) && /[1-9a-f]/.test(h))), out = [];
    for (const group of new Set(C.LIBRARY.map(i => i.group))) {
      if (group !== 'Icons') out.push(make('h3', { textContent: group }));
      out.push(...C.LIBRARY.filter(i => i.group === group).map(i => tile(i.data, i.name)));
    }
    if (mine.size) out.push(make('h3', { textContent: 'Your own' }), ...[...mine].map(h => tile(unhex(h), 'own icon')));
    const more = button('Draw your own', () => openSketch(true), { className: 'more' }); more.setAttribute('aria-expanded', String(drawing)); more.setAttribute('aria-controls', 'draw');
    out.push(more); $('tray').replaceChildren(...out);
  }
  let trayKey = '';
  function showEditor() {
    const items = edit.m.items, now = read(text), same = now.length === items.length && now.every((n, i) => n.ch === items[i].ch && (!n.icon || (items[i].icon && hex(n.icon) === hex(items[i].icon))));
    if (!same) { write(items); putCaret(items.length); note(''); }
    text.classList.toggle('blank', !items.length);
    SPEEDS.show(edit.m.speed); showInk();
    $('colors').hidden = !items.some(i => i.ch && i.ch !== ' '); $('speed').hidden = !items.length || C.message.isAlone(edit.m);      // only what changes something
    const key = items.filter(i => i.icon).map(i => hex(i.icon)).join() + own.list.join(); if (key !== trayKey || !$('tray').firstChild) { trayKey = key; showTray(); }
  }

  // ---------------- drawing an icon ----------------
  const sketch = new Uint8Array(125); let slice = 0, paint = 3, keep = 0;
  const slices = choice($('slices'), ['Front', '2', '3', '4', 'Back'].map((t, i) => ({ value: i, text: t, label: ['Front', 'Second', 'Middle', 'Fourth', 'Back'][i] + ' slice' })), v => { slice = v; showSketch(); });
  slices.buttons.forEach(b => b.prepend(make('img', { alt: '' })));
  const paints = choice($('paints'), C.PALETTE.map((p, i) => ({ value: i, className: 'swatch' + (i ? '' : ' none'), label: p.name, title: p.name, style: `--c:${css(i)}` })), v => { paint = v; });
  const cells = Array.from({ length: 25 }, (_, i) => { const b = button('', e => { if (!e.detail) dot(i, sketch[at(i)] === paint ? 0 : paint); }); b.onkeydown = e => { const d = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -5, ArrowDown: 5 }[e.key], n = i + d; if (d && n >= 0 && n < 25 && !(Math.abs(d) === 1 && Math.floor(n / 5) !== Math.floor(i / 5))) { cells[n].focus(); e.preventDefault(); } }; return b; });
  const at = i => C.icons.index(i % 5, slice, 4 - Math.floor(i / 5));
  $('grid').append(...cells);
  function dot(i, color) { if (sketch[at(i)] === color) return; sketch[at(i)] = color; showSketch(); sendSketch(); }
  let stroke = null;
  $('grid').onpointerdown = e => { const i = cells.indexOf(e.target); if (i < 0 || e.button) return; stroke = sketch[at(i)] === paint ? 0 : paint; if (e.target.hasPointerCapture && e.target.hasPointerCapture(e.pointerId)) e.target.releasePointerCapture(e.pointerId); dot(i, stroke); };
  $('grid').onpointermove = e => { if (stroke === null) return; const i = cells.indexOf(document.elementFromPoint(e.clientX, e.clientY)); if (i >= 0) dot(i, stroke); };
  for (const n of ['pointerup', 'pointercancel']) addEventListener(n, () => { stroke = null; });
  function showSketch() {
    slices.show(slice); paints.show(paint);
    slices.buttons.forEach((b, y) => { const v = new Uint8Array(125); for (let x = 0; x < 5; x++) for (let z = 0; z < 5; z++) v[C.icons.index(x, y, z)] = sketch[C.icons.index(x, y, z)]; b.firstChild.src = C.thumb(C.iconPx(C.icons.pack(v))); });
    cells.forEach((b, i) => { const c = sketch[at(i)]; b.style.setProperty('--c', css(c)); b.classList.toggle('dark', !c); b.setAttribute('aria-label', `Row ${Math.floor(i / 5) + 1}, column ${i % 5 + 1}: ${C.PALETTE[c].name.toLowerCase()}`); });
    $('draw-add').disabled = !sketch.some(Boolean); showSource();
  }
  function sendSketch() { if (ctl.ready && sketch.some(Boolean)) ctl.previewIcon(C.icons.pack(sketch)); }
  function openSketch(open, add) {
    if (open === drawing) return;
    drawing = open; $('draw').hidden = !open; document.body.classList.toggle('drawing', open); clearInterval(keep);
    if (open) { keep = setInterval(sendSketch, 4000); showSketch(); sendSketch(); $('draw').scrollIntoView({ block: 'nearest' }); slices.buttons[slice].focus({ preventScroll: true }); }
    else { if (ctl.ready) ctl.play(ctl.status.mode, ctl.status.item); if (add) insert([add]); showSource(); }
    const more = $('tray').querySelector('.more'); if (more) { more.setAttribute('aria-expanded', String(open)); if (!open) more.focus({ preventScroll: true }); }
  }
  $('draw-close').onclick = () => openSketch(false);
  $('draw-clear').onclick = () => { sketch.fill(0); showSketch(); if (ctl.ready) ctl.previewIcon(C.icons.pack(sketch)); };
  $('draw-add').onclick = () => {
    const data = C.icons.pack(sketch), h = hex(data);
    own.list = [h, ...own.list.filter(x => x !== h)].slice(0, 8); try { localStorage.setItem(own.key, JSON.stringify(own.list)); } catch (e) { /* see above */ }
    openSketch(false, { icon: data }); sketch.fill(0);
  };

  // ---------------- screen ----------------
  // the screen stays on while a cube or the demo is connected, music mode included. The browser takes the lock away from a hidden page
  let awake = null, asking = false;
  async function stayAwake() {
    const want = () => document.body.dataset.link === 'on' && !document.hidden;
    if (!navigator.wakeLock || asking) return;
    asking = true;
    try {
      while (want() !== !!awake) if (!awake) { const lock = awake = await navigator.wakeLock.request('screen'); lock.addEventListener('release', () => { if (awake === lock) awake = null; }); } else { const lock = awake; awake = null; await lock.release(); }
    } catch (e) { awake = null; }                            // not allowed, a low battery for one: the screen goes off as usual
    asking = false;
  }
  document.addEventListener('visibilitychange', stayAwake);

  // ---------------- music ----------------
  let musicMoves = 0, heard = '';
  function showHeard(text = music.meter.playing ? 'Playing along' : 'Listening. Put on some music') { if (text !== heard) { heard = text; $('heard').textContent = text; } music.paint($('bars')); }
  function showListen() { $('listen').textContent = music.on ? 'Stop' : 'Start listening'; $('listen').classList.toggle('on', music.on); }
  async function startMusic() {
    if (!C.Music.possible) return showHeard('This browser gives no microphone to this page. Open it over https');
    $('listen').disabled = true;
    try { await music.start(); } catch (e) { return showHeard(e.name === 'NotAllowedError' ? 'The page may not use the microphone. Allow it in the browser and start again' : 'No microphone found'); } finally { $('listen').disabled = false; }
    if (!musicOpen || !ctl.ready) return music.stop();
    if (paused) { paused = false; showPause(); }
    musicMoves = ctl.run.moves; showListen(); showSource();
    const next = () => performance.now() - music.at < 500 ? C.icons.pack(music.cells) : null;
    ctl.stream(next).then(() => { if (music.on && ctl.streaming === next) stopMusic(); });
  }
  // pressed: the button of the cube did it, so the cube already shows what comes next
  function stopMusic(pressed) {
    if (!music.on) return;
    music.stop(); ctl.streaming = null; if (ctl.ready && !pressed) ctl.play(ctl.status.mode, ctl.status.item);
    if (pressed) { musicOpen = false; showMode(); }
    showListen(); showHeard(''); showSource();
  }
  music.onLost = () => { stopMusic(); showHeard('The microphone is gone'); };
  $('listen').onclick = () => { if (music.on) stopMusic(); else startMusic(); };

  // ---------------- the button on the cube, reset ----------------
  const about = $('about');
  function askReset(open) { $('reset-ask').hidden = open; $('reset-sure').hidden = !open; }
  $('info').onclick = () => { askReset(false); $('reset').hidden = !ctl.ready; about.showModal(); };
  $('about-close').onclick = () => about.close();
  about.onclick = e => { if (e.target === about) { const r = about.getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) about.close(); } };
  $('reset-ask').onclick = () => { askReset(true); $('reset-no').focus(); };
  $('reset-no').onclick = () => { askReset(false); $('reset-ask').focus(); };
  $('reset-yes').onclick = async () => { about.close(); stopMusic(); closeEditor(); if (await ctl.reset()) say('Everything is back to the defaults.'); };

  // ---------------- the button on the cube ----------------
  const dots = s => { const svg = `<svg class="dots" viewBox="0 0 25 25" aria-hidden="true">${s.split(' ').map((r, y) => [...r].map((c, x) => `<circle cx="${x * 5 + 2.5}" cy="${y * 5 + 2.5}" r="${c === '.' ? .8 : 2}" class="${c === '.' ? 'd' : c}"/>`).join('')).join('')}</svg>`; return make('span', { innerHTML: svg }).firstChild; };
  for (const [when, what, ...pics] of [
    ['1 press', 'the next one'],
    ['2 presses', 'show the brightness, then every press changes it'],
    ['3 presses', 'auto play on or off', 'g.... ggg.. ggggg ggg.. g....', 'rr.rr rr.rr rr.rr rr.rr rr.rr'],
    ['Hold', 'animations or messages', '.www. w...w wwwww w...w w...w', 'w...w ww.ww w.w.w w...w w...w']]) $('button').append(make('dt', { textContent: when }), make('dd', {}, what, ...pics.map(dots)));

  // ---------------- together ----------------
  ctl.onChange = what => {
    if (what === 'state') { if (ctl.state !== 'on') view.follow(); if (ctl.state === 'lost' || ctl.state === 'failed') say(STATE[ctl.state]); if (ctl.state !== 'on') { stopMusic(); if (edit) closeEditor(); } return showState(); }
    if (what === 'all') { if (edit && edit.slot !== null) edit.m = ctl.messages[edit.slot] || edit.m; showList(); showLight(); showMessages(); if (edit) showEditor(); }
    if (what === 'sent') return showSaved();
    if (what === 'status') { showMode(); showLight(); }
    if (what === 'order') showList();
    if (what === 'messages') showMessages();
    showSaved(); showSource();
  };
  ctl.onProblem = t => { $('saved').textContent = 'The cube refused that: ' + t; say($('saved').textContent); };

  $('demo').hidden = !demo; document.body.dataset.first = '';
  showPause(); showState(); requestAnimationFrame(t => { last = t; frame(t); });
  if (demo) connect();
})(globalThis.LedCube = globalThis.LedCube || {});
