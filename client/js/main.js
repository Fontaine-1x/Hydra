(() => {
  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));

  const EASES = {
    smooth: [33, 33],
    gentle: [60, 60],
    strong: [85, 85],
    decelerate: [10, 90],
    accelerate: [90, 10],
    linear: [0.1, 0.1]
  };

  const store = {
    get(key, fallback) {
      try {
        const raw = localStorage.getItem(`hydra.${key}`);
        return raw === null ? fallback : JSON.parse(raw);
      } catch (err) {
        return fallback;
      }
    },
    set(key, value) {
      localStorage.setItem(`hydra.${key}`, JSON.stringify(value));
    }
  };

  const footer = $('.timing');
  const tabs = $$('.tabs [data-tab]');
  let currentPane = null;
  let index = [];
  let hits = [];
  let cursor = 0;
  let lastButton = null;
  let toastTimer = null;
  let editor = null;

  function readControl(el) {
    if (el.classList.contains('seg')) {
      const on = $('.on', el);
      return on ? on.dataset.value : undefined;
    }
    if (el.type === 'checkbox') return el.checked;
    if (el.type === 'range' || el.type === 'number') return Number(el.value);
    return el.value;
  }

  function writeControl(el, value) {
    if (value === undefined || value === null) return;
    if (el.classList.contains('seg')) {
      $$('button', el).forEach((button) => button.classList.toggle('on', button.dataset.value === value));
      return;
    }
    if (el.type === 'checkbox') el.checked = Boolean(value);
    else el.value = value;
    showValue(el);
  }

  function showValue(el) {
    if (el.type !== 'range') return;
    const min = Number(el.min) || 0;
    const max = Number(el.max) || 100;
    el.style.setProperty('--fill', `${((Number(el.value) - min) / (max - min)) * 100}%`);
    const output = el.parentElement.querySelector('output');
    if (output) output.textContent = `${el.value}${el.dataset.unit || ''}`;
  }

  const controlKey = (el) => `${el.closest('[data-scope]').dataset.scope}.${el.dataset.arg}`;

  function save(el) {
    store.set(controlKey(el), readControl(el));
  }

  function setupControls() {
    for (const el of $$('[data-arg]')) {
      writeControl(el, store.get(controlKey(el)));
      showValue(el);
      if (el.classList.contains('seg')) {
        el.addEventListener('click', (event) => {
          const button = event.target.closest('button');
          if (!button) return;
          writeControl(el, button.dataset.value);
          save(el);
        });
      } else {
        el.addEventListener('input', () => {
          showValue(el);
          save(el);
        });
        el.addEventListener('change', () => save(el));
      }
    }

    for (const input of $$('input[type=number]')) {
      input.addEventListener('wheel', (event) => {
        event.preventDefault();
        nudgeNumber(input, event.deltaY < 0 ? 1 : -1);
      }, { passive: false });
    }

    for (const button of $$('[data-step]', footer)) {
      button.addEventListener('click', () => nudgeNumber($('[data-arg=frames]', footer), Number(button.dataset.step)));
    }
  }

  function nudgeNumber(input, direction) {
    const step = Number(input.step) || 1;
    const min = input.min === '' ? -Infinity : Number(input.min);
    const max = input.max === '' ? Infinity : Number(input.max);
    input.value = Math.min(max, Math.max(min, (Number(input.value) || 0) + step * direction));
    input.dispatchEvent(new Event('input'));
  }

  function easeValues(name) {
    const values = name === 'custom' ? store.get('ease.custom', EASES.smooth) : EASES[name] || EASES.smooth;
    const [out, into, outY = 0, inY = 100] = values;
    return [out, into, outY, inY];
  }

  function timing() {
    const ease = readControl($('[data-arg=ease]', footer));
    const [easeOut, easeIn, easeOutY, easeInY] = easeValues(ease);
    return {
      frames: Number($('[data-arg=frames]', footer).value) || 12,
      ease,
      easeOut,
      easeIn,
      easeOutY,
      easeInY
    };
  }

  function collectArgs(button) {
    const args = timing();
    const pane = button.closest('.pane');
    const scopes = [pane && $('.shared', pane), button.closest('.card')];
    for (const scope of scopes) {
      if (!scope) continue;
      for (const el of $$('[data-arg]', scope)) args[el.dataset.arg] = readControl(el);
    }
    Object.assign(args, JSON.parse(button.dataset.args || '{}'));
    args.label = button.dataset.label || button.textContent.trim();
    return args;
  }

  async function execute(button) {
    if (button.classList.contains('busy')) return;
    lastButton = button;
    button.classList.add('busy');
    try {
      const result = await Host.run(button.dataset.cmd, collectArgs(button));
      toast(result.message, result.ok ? 'ok' : 'error');
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      button.classList.remove('busy');
    }
  }

  function toast(message, kind = 'ok') {
    const el = $('#toast');
    const life = kind === 'error' ? 4.5 : 2.4;
    $('span', el).textContent = message;
    el.className = 'toast';
    void el.offsetWidth;
    el.style.setProperty('--life', `${life}s`);
    el.className = `toast show ${kind}`;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), life * 1000);
  }

  function paneOrder(pane) {
    return tabs.findIndex((tab) => tab.dataset.tab === pane.dataset.pane);
  }

  function showPane(name) {
    const next = $(`.pane[data-pane="${name}"]`);
    if (!next) {
      if (name !== 'animate') showPane('animate');
      return;
    }
    if (next !== currentPane) {
      const forward = !currentPane || paneOrder(next) === -1 || paneOrder(next) >= paneOrder(currentPane);
      if (currentPane) currentPane.classList.remove('on', 'enter-forward', 'enter-back');
      $$(':scope > .card', next).forEach((card, i) => card.style.setProperty('--i', i));
      next.classList.add('on', forward ? 'enter-forward' : 'enter-back');
      currentPane = next;
      $('main').scrollTop = 0;
    }
    tabs.forEach((tab) => tab.classList.toggle('on', tab.dataset.tab === name));
    moveGlider();
    if (name !== 'search') store.set('tab', name);
  }

  function moveGlider() {
    const glider = $('.glider');
    const active = $('.tabs button.on');
    if (!active) {
      glider.style.opacity = '0';
      return;
    }
    glider.style.opacity = '1';
    glider.style.width = `${active.offsetWidth}px`;
    glider.style.transform = `translateX(${active.offsetLeft}px)`;
  }

  function buildIndex() {
    index = $$('[data-cmd]').filter((button) => !button.closest('#results, #pins')).map((button) => {
      const card = button.closest('.card');
      const heading = card && $('h2', card);
      const pane = button.closest('.pane').dataset.title;
      const label = button.dataset.label || button.textContent.trim();
      const id = `${pane}/${heading ? heading.firstChild.textContent.trim() : ''}/${label}`;
      button.dataset.id = id;
      return {
        id,
        button,
        label,
        pane,
        text: [label, button.textContent, button.dataset.keywords, heading && heading.textContent, pane]
          .join(' ')
          .toLowerCase()
      };
    });
  }

  function search(query) {
    const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
    if (!words.length) {
      showPane(store.get('tab', 'animate'));
      return;
    }
    const seen = new Set();
    hits = index.filter((item) => {
      if (!words.every((word) => item.text.includes(word))) return false;
      const key = `${item.label}|${item.pane}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
    cursor = 0;
    renderResults();
    showPane('search');
  }

  function renderResults() {
    const list = $('#results');
    list.innerHTML = '';
    if (!hits.length) {
      list.innerHTML = '<p class="empty">No tools match that.</p>';
      return;
    }
    hits.forEach((hit, i) => {
      const row = document.createElement('button');
      row.className = `hit${i === cursor ? ' on' : ''}`;
      row.style.setProperty('--i', Math.min(i, 12));
      row.innerHTML = '<span></span><em></em>';
      row.firstChild.textContent = hit.label;
      row.lastChild.textContent = hit.pane;
      row.addEventListener('click', () => execute(hit.button));
      row.addEventListener('mouseenter', () => {
        cursor = i;
        $$('.hit', list).forEach((el, j) => el.classList.toggle('on', j === cursor));
      });
      list.appendChild(row);
    });
  }

  function setupSearch() {
    const input = $('#search');
    input.addEventListener('input', () => search(input.value));
    input.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') {
        input.value = '';
        search('');
        input.blur();
      } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault();
        if (!hits.length) return;
        cursor = (cursor + (event.key === 'ArrowDown' ? 1 : -1) + hits.length) % hits.length;
        $$('.hit').forEach((el, j) => el.classList.toggle('on', j === cursor));
        $('.hit.on').scrollIntoView({ block: 'nearest' });
      } else if (event.key === 'Enter' && hits[cursor]) {
        execute(hits[cursor].button);
      }
    });

    document.addEventListener('keydown', (event) => {
      const typing = /^(INPUT|SELECT|TEXTAREA)$/.test(document.activeElement.tagName);
      if (typing || event.ctrlKey || event.metaKey || event.altKey) return;
      if (event.key === '/') {
        event.preventDefault();
        input.focus();
        input.select();
      } else if (event.key === 'r' || event.key === 'R') {
        repeat();
      } else if (/^[1-8]$/.test(event.key)) {
        const tab = tabs[Number(event.key) - 1];
        input.value = '';
        showPane(tab.dataset.tab);
      }
    });
  }

  function repeat() {
    if (lastButton) execute(lastButton);
    else toast('Nothing to repeat yet', 'error');
  }

  function pins() {
    return store.get('pins', []);
  }

  function togglePin(button) {
    const id = button.dataset.id;
    const list = pins();
    const pinned = list.includes(id);
    store.set('pins', pinned ? list.filter((item) => item !== id) : list.concat(id));
    renderPins();
    toast(`${pinned ? 'Unpinned' : 'Pinned'} ${button.dataset.label || button.textContent.trim()}`);
  }

  function renderPins() {
    const bar = $('#pins');
    const list = pins();
    bar.innerHTML = '';
    for (const id of list) {
      const item = index.find((entry) => entry.id === id);
      if (!item) continue;
      const chip = document.createElement('button');
      chip.className = 'pin';
      chip.title = 'Right-click to unpin';
      chip.innerHTML = '<svg class="icon"><use href="#i-star"/></svg><span></span>';
      $('span', chip).textContent = item.label;
      chip.addEventListener('click', () => execute(item.button));
      chip.addEventListener('contextmenu', (event) => {
        event.preventDefault();
        event.stopPropagation();
        togglePin(item.button);
      });
      bar.appendChild(chip);
    }
    bar.hidden = bar.children.length === 0;
    index.forEach((item) => item.button.classList.toggle('pinned', list.includes(item.id)));
  }

  function curvePath(out, into, box, outY = 0, inY = 100) {
    const x = (v) => box.left + v * box.width;
    const y = (v) => box.bottom - v * box.height;
    const p1 = [x(out / 100), y(outY / 100)];
    const p2 = [x(1 - into / 100), y(inY / 100)];
    return {
      d: `M${x(0)},${y(0)} C${p1[0]},${p1[1]} ${p2[0]},${p2[1]} ${x(1)},${y(1)}`,
      p1,
      p2,
      start: [x(0), y(0)],
      end: [x(1), y(1)]
    };
  }

  function drawMiniCurve() {
    const name = readControl($('[data-arg=ease]', footer));
    const [out, into, outY, inY] = easeValues(name);
    const box = { left: 3, width: 22, bottom: 17, height: 14 };
    const d = name === 'linear' ? 'M3,17 L25,3' : curvePath(out, into, box, outY, inY).d;
    $('#mini-curve').setAttribute('d', d);
  }

  function setLine(line, a, b) {
    line.setAttribute('x1', a[0]);
    line.setAttribute('y1', a[1]);
    line.setAttribute('x2', b[0]);
    line.setAttribute('y2', b[1]);
  }

  function setPoint(circle, p) {
    circle.setAttribute('cx', p[0]);
    circle.setAttribute('cy', p[1]);
  }

  function setupCurveEditor() {
    const svg = $('#curve');
    const card = svg.closest('.card');
    const inputs = {
      out: $('[data-arg=easeOut]', card),
      into: $('[data-arg=easeIn]', card),
      outY: $('[data-arg=easeOutY]', card),
      inY: $('[data-arg=easeInY]', card)
    };
    const dot = $('#preview-dot');
    const box = { left: 20, width: 180, bottom: 125, height: 80 };
    const read = () => [inputs.out, inputs.into, inputs.outY, inputs.inY].map((input) => Number(input.value));

    const draw = () => {
      const [out, into, outY, inY] = read();
      const c = curvePath(out, into, box, outY, inY);
      $('#curve-path').setAttribute('d', c.d);
      setLine($('#h1-line'), c.start, c.p1);
      setLine($('#h2-line'), c.end, c.p2);
      setPoint($('#h1'), c.p1);
      setPoint($('#h2'), c.p2);
      dot.style.animationTimingFunction = `cubic-bezier(${out / 100}, ${outY / 100}, ${1 - into / 100}, ${inY / 100})`;
      const now = [out, into, outY, inY];
      $$('.curve-tile[data-out]').forEach((tile) => {
        const v = JSON.parse(tile.dataset.args);
        tile.classList.toggle('on', [v.easeOut, v.easeIn, v.easeOutY, v.easeInY].every((n, i) => n === now[i]));
      });
    };

    const set = (input, value) => {
      input.value = Math.round(Math.min(Number(input.max), Math.max(Number(input.min), value)));
      showValue(input);
      save(input);
    };

    const restartPreview = () => {
      dot.style.animation = 'none';
      void dot.offsetWidth;
      dot.style.animation = '';
      draw();
    };

    const handles = [
      [$('#h1'), inputs.out, inputs.outY, false],
      [$('#h2'), inputs.into, inputs.inY, true]
    ];
    for (const [handle, spread, lift, fromEnd] of handles) {
      handle.addEventListener('pointerdown', (event) => {
        handle.setPointerCapture(event.pointerId);
        const move = (e) => {
          const point = svg.createSVGPoint();
          point.x = e.clientX;
          point.y = e.clientY;
          const local = point.matrixTransform(svg.getScreenCTM().inverse());
          const t = (local.x - box.left) / box.width;
          set(spread, (fromEnd ? 1 - t : t) * 100);
          set(lift, ((box.bottom - local.y) / box.height) * 100);
          draw();
        };
        const stop = () => {
          handle.removeEventListener('pointermove', move);
          handle.removeEventListener('pointerup', stop);
          restartPreview();
        };
        handle.addEventListener('pointermove', move);
        handle.addEventListener('pointerup', stop);
      });
    }

    for (const input of Object.values(inputs)) {
      input.addEventListener('input', draw);
      input.addEventListener('change', restartPreview);
    }

    $('[data-action=ease-default]').addEventListener('click', () => {
      store.set('ease.custom', read());
      const select = $('[data-arg=ease]', footer);
      select.value = 'custom';
      save(select);
      drawMiniCurve();
      toast('Default curve updated');
    });

    $('[data-action=save-curve]').addEventListener('click', () => {
      const field = $('#curve-name');
      const name = field.value.trim() || `Curve ${store.get('curves.mine', []).length + 1}`;
      const mine = store.get('curves.mine', []).filter((curve) => curve.name !== name);
      const [out, into, outY, inY] = read();
      mine.push({ name, out, in: into, outY, inY });
      store.set('curves.mine', mine);
      field.value = '';
      renderMine();
      toast(`Saved curve “${name}”`);
    });

    draw();
    return {
      load(values) {
        [inputs.out, inputs.into, inputs.outY, inputs.inY].forEach((input, i) => set(input, values[i]));
        restartPreview();
      },
      draw
    };
  }

  function curveTile(name, values, onRemove) {
    const linear = values === 'linear';
    const [out, into, outY = 0, inY = 100] = linear ? [0, 0] : values;
    const tile = document.createElement('button');
    tile.className = 'curve-tile';
    tile.dataset.cmd = 'keys.ease';
    tile.dataset.label = `${name} curve`;
    tile.dataset.keywords = 'ease curve preset influence overshoot';
    tile.dataset.args = JSON.stringify(linear
      ? { ease: 'linear', side: 'both' }
      : { ease: 'custom', easeOut: out, easeIn: into, easeOutY: outY, easeInY: inY, side: 'both' });
    if (!linear) tile.dataset.out = out;
    const box = { left: 4, width: 34, bottom: 24, height: 20 };
    const d = linear ? 'M4,24 L38,4' : curvePath(out, into, box, outY, inY).d;
    tile.innerHTML = `<svg viewBox="0 0 42 28"><path d="${d}"/></svg><span></span>`;
    $('span', tile).textContent = name;
    tile.addEventListener('click', (event) => {
      if (!linear && !event.target.closest('.remove')) editor.load([out, into, outY, inY]);
    });
    if (onRemove) {
      const remove = document.createElement('span');
      remove.className = 'remove';
      remove.dataset.noRun = '';
      remove.title = 'Delete';
      remove.textContent = '×';
      remove.addEventListener('click', onRemove);
      tile.appendChild(remove);
    }
    return tile;
  }

  function renderLibrary() {
    const library = $('#curve-library');
    for (const section of CURVES) {
      const group = document.createElement('div');
      group.innerHTML = `<h3>${section.group}</h3><div class="curve-grid"></div>`;
      for (const [name, values] of section.items) $('.curve-grid', group).appendChild(curveTile(name, values));
      library.appendChild(group);
    }
  }

  function renderMine() {
    const grid = $('#my-curves');
    const mine = store.get('curves.mine', []);
    grid.innerHTML = '';
    for (const curve of mine) {
      grid.appendChild(curveTile(curve.name, [curve.out, curve.in, curve.outY, curve.inY], () => {
        store.set('curves.mine', store.get('curves.mine', []).filter((item) => item.name !== curve.name));
        renderMine();
        toast(`Deleted “${curve.name}”`);
      }));
    }
    $('#mine-card').hidden = mine.length === 0;
    buildIndex();
    renderPins();
    if (editor) editor.draw();
  }

  function renderCatalog() {
    const list = $('#fx-list');
    for (const section of CATALOG) {
      const group = document.createElement('div');
      group.className = 'catalog-group';
      group.innerHTML = `<h3>${section.group}</h3><div class="chips"></div>`;
      for (const [label, match] of section.items) {
        const chip = document.createElement('button');
        chip.textContent = label;
        chip.dataset.cmd = 'fx.apply';
        chip.dataset.label = label;
        chip.dataset.keywords = `effect ${section.group}`;
        chip.dataset.args = JSON.stringify({ match, layerOnly: Boolean(section.layerOnly) });
        $('.chips', group).appendChild(chip);
      }
      list.appendChild(group);
    }

    $('#fx-filter').addEventListener('input', (event) => {
      const q = event.target.value.trim().toLowerCase();
      for (const group of $$('.catalog-group', list)) {
        let visible = 0;
        for (const chip of $$('button', group)) {
          const match = !q || chip.textContent.toLowerCase().includes(q);
          chip.hidden = !match;
          if (match) visible++;
        }
        group.hidden = visible === 0;
      }
    });
  }

  function setupPreviews() {
    for (const tile of $$('.tile')) {
      const demo = $('.demo', tile);
      if (!demo) continue;
      Motion.settle(demo, tile.dataset.cmd, collectArgs(tile));
      tile.addEventListener('pointerenter', () => Motion.start(demo, tile.dataset.cmd, collectArgs(tile)));
      tile.addEventListener('pointerleave', () => Motion.stop());
    }
    for (const input of $$('.text-fx input[type=color], [data-scope^="shapes"] input[type=color]')) {
      const card = input.closest('.card');
      const paint = () => card.style.setProperty('--tone', input.value);
      paint();
      input.addEventListener('input', paint);
    }
  }

  function connect() {
    const dot = $('#link');
    if (!Host.live) {
      dot.title = 'Preview mode — not running inside After Effects';
      return;
    }
    Host.connect()
      .then((version) => {
        dot.classList.add('live');
        dot.title = `Connected to After Effects ${version}`;
      })
      .catch((err) => {
        dot.classList.add('fail');
        dot.title = err.message;
        toast(err.message, 'error');
      });
  }

  document.addEventListener('click', (event) => {
    if (event.target.closest('[data-no-run]')) return;
    const button = event.target.closest('[data-cmd]');
    if (button && !button.closest('#results, #pins')) execute(button);
    const tab = event.target.closest('[data-tab]');
    if (tab) {
      $('#search').value = '';
      showPane(tab.dataset.tab);
    }
  });

  document.addEventListener('contextmenu', (event) => {
    event.preventDefault();
    const button = event.target.closest('[data-cmd]');
    if (button && button.dataset.id) togglePin(button);
  });

  $('#repeat').addEventListener('click', repeat);

  renderCatalog();
  renderLibrary();
  setupControls();
  editor = setupCurveEditor();
  renderMine();
  setupPreviews();
  setupSearch();
  window.addEventListener('resize', moveGlider);
  $('[data-arg=ease]', footer).addEventListener('change', drawMiniCurve);
  drawMiniCurve();
  showPane(store.get('tab', 'animate'));
  requestAnimationFrame(moveGlider);
  connect();
})();
