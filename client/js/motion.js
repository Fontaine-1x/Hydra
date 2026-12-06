const Motion = (() => {
  const FPS = 30;
  const PX = 0.07;
  const TXT = 0.16;
  const WORD = 'Hydra';
  const LEAD = 0.3;
  const HOLD = 0.7;
  const TAIL = 0.8;

  const PROFILES = {
    elastic: [[0, 1], [0.34, -0.3], [0.52, 0.13], [0.68, -0.055], [0.84, 0.02], [1, 0]],
    bounce: [[0, 1], [0.4, 0, true], [0.6, 0.22], [0.76, 0, true], [0.88, 0.06], [1, 0, true]],
    overshoot: [[0, 1], [0.62, -0.12], [1, 0]],
    anticipate: [[0, 1], [0.3, 1.14], [1, 0]],
    settle: [[0, 1], [0.55, -0.06], [0.8, 0.015], [1, 0]]
  };

  const REST = { x: 0, y: 0, sx: 100, sy: 100, rot: 0, ry: 0, op: 100, blur: 0, whip: 0, wipe: 0, clock: 0, trim: 100 };

  const cubic = (a, b, t) => 3 * a * (1 - t) * (1 - t) * t + 3 * b * (1 - t) * t * t + t * t * t;
  const clamp = (v, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));

  function bezier(x1, y1, x2, y2, x) {
    if (x <= 0) return 0;
    if (x >= 1) return 1;
    let lo = 0;
    let hi = 1;
    let t = x;
    for (let i = 0; i < 30; i++) {
      if (cubic(x1, x2, t) < x) lo = t;
      else hi = t;
      t = (lo + hi) / 2;
    }
    return cubic(y1, y2, t);
  }

  function sample(keys, time) {
    if (time <= keys[0].t) return keys[0].v;
    for (let i = 1; i < keys.length; i++) {
      const b = keys[i];
      if (time > b.t) continue;
      const a = keys[i - 1];
      if (a.hold) return a.v;
      const x = b.t > a.t ? (time - a.t) / (b.t - a.t) : 1;
      const p1 = a.outLinear ? [1 / 3, 1 / 3] : [a.out / 100, a.outY === undefined ? 0 : a.outY];
      const p2 = b.inLinear ? [2 / 3, 2 / 3] : [1 - b.in / 100, b.inY === undefined ? 1 : b.inY];
      return a.v + (b.v - a.v) * bezier(p1[0], p1[1], p2[0], p2[1], x);
    }
    return keys[keys.length - 1].v;
  }

  function seeded(seed) {
    let s = seed >>> 0;
    return () => {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
  }

  function influence(value) {
    const n = Number(value);
    return clamp(Number.isNaN(n) ? 33 : n, 0.1, 100);
  }

  function curveOf(args) {
    if (args.ease === 'linear') return { linear: true };
    const lift = (value, fallback) =>
      value === undefined || Number.isNaN(Number(value)) ? fallback : clamp(Number(value), -100, 200) / 100;
    return {
      out: influence(args.easeOut),
      into: influence(args.easeIn),
      outY: lift(args.easeOutY, 0),
      inY: lift(args.easeInY, 1)
    };
  }

  function track(times, values, ease) {
    const last = times.length - 1;
    return times.map((t, i) => {
      if (ease.linear) return { t, v: values[i], inLinear: true, outLinear: true };
      const key = { t, v: values[i], in: ease.into, out: i > 0 && i < last ? ease.into : ease.out };
      if (last === 1) {
        key.outY = ease.outY;
        key.inY = ease.inY;
      }
      return key;
    });
  }

  function shapeTrack(times, values, sharp) {
    return times.map((t, i) => ({ t, v: values[i], in: 45, out: 45, inLinear: sharp[i], outLinear: sharp[i] }));
  }

  function profileKeys(profile, start, duration, direction, shown, hidden) {
    return shapeTrack(
      profile.map(([at]) => start + duration * (direction === 'in' ? at : 1 - at)),
      profile.map(([, f]) => shown + (hidden - shown) * f),
      profile.map(([, , sharp]) => Boolean(sharp))
    );
  }

  function play(part, start, duration, direction, ease) {
    const end = start + duration;
    const shown = REST[part.ch];
    const hidden = part.hide(shown);
    if (part.profile) return profileKeys(PROFILES[part.profile], start, duration, direction, shown, hidden);
    if (part.over) {
      const over = part.over(shown);
      return direction === 'in'
        ? track([start, start + duration * 0.65, end], [hidden, over, shown], ease)
        : track([start, start + duration * 0.35, end], [shown, over, hidden], ease);
    }
    return direction === 'in'
      ? track([start, end], [hidden, shown], ease)
      : track([start, end], [shown, hidden], ease);
  }

  const to = (value) => () => value;
  const by = (delta) => (value) => value + delta;
  const times = (factor) => (value) => value * factor;
  const part = (ch, hide, over = null, profile = null) => ({ ch, hide, over, profile });
  const opacity = () => part('op', to(0));
  const scale = (hide, over, profile) => [part('sx', hide, over, profile), part('sy', hide, over, profile)];
  const distance = (o) => Number(o.distance) || 200;
  const horizontal = (o) => o.direction !== 'up' && o.direction !== 'down';

  function vector(direction, d) {
    if (direction === 'right') return [d, 0];
    if (direction === 'up') return [0, -d];
    if (direction === 'down') return [0, d];
    return [-d, 0];
  }

  function move(delta, over = null, profile = null) {
    const parts = [];
    ['x', 'y'].forEach((ch, i) => {
      if (delta[i]) parts.push(part(ch, by(delta[i]), over && over[i] ? by(over[i]) : null, profile));
    });
    return parts;
  }

  const PRESETS = {
    fade: () => [opacity()],
    rise: (o) => [...move([0, distance(o) * 0.4]), opacity()],
    slide: (o) => move(vector(o.direction, distance(o))),
    snap: (o) => {
      const d = vector(o.direction, distance(o));
      return move(d, d.map((v) => v * -0.08));
    },
    drop: (o) => [...move([0, -distance(o)], [0, distance(o) * 0.08]), opacity()],
    pop: () => scale(times(0), times(1.12)),
    grow: () => scale(times(0)),
    zoom: () => [...scale(times(1.4)), opacity()],
    settle: () => [...scale(times(0.85)), opacity()],
    spin: () => [part('rot', by(-180)), ...scale(times(0))],
    swing: () => [part('rot', by(-35), by(8)), opacity()],
    blur: () => [part('blur', to(60)), opacity()],
    flip: () => [part('ry', by(90)), opacity()],
    unfold: () => [part('sx', to(0))],
    elastic: () => scale(times(0), null, 'elastic'),
    bounce: (o) => move([0, -distance(o)], null, 'bounce'),
    spring: (o) => move(vector(o.direction, distance(o)), null, 'elastic'),
    wobble: () => [part('rot', by(-25), null, 'elastic'), opacity()],
    draw: () => [part('trim', to(0))],
    push: (o, comp) => move(vector(o.direction, horizontal(o) ? comp.w : comp.h)),
    whip: (o, comp) => [...move(vector(o.direction, (horizontal(o) ? comp.w : comp.h) * 0.6)), part('whip', to(180))],
    wipe: () => [part('wipe', to(100))],
    clock: () => [part('clock', to(100))]
  };

  function glitch(o, start, duration, direction, rand) {
    const steps = Math.max(3, Math.round((duration * FPS) / 2));
    const strength = distance(o) * 0.25;
    const out = { x: [], y: [], op: [] };
    for (let i = 0; i <= steps; i++) {
      const calm = direction === 'in' ? i / steps : 1 - i / steps;
      const spread = strength * (1 - calm);
      const t = start + (duration * i) / steps;
      const settled = calm >= 1;
      out.x.push({ t, v: settled ? 0 : (rand() * 2 - 1) * spread, hold: true });
      out.y.push({ t, v: settled ? 0 : (rand() * 2 - 1) * spread * 0.15, hold: true });
      out.op.push({ t, v: settled ? 100 : calm === 0 || rand() < 0.3 ? 0 : 100, hold: true });
    }
    return out;
  }

  function windows(args, span) {
    const modes = args.mode === 'both' ? ['in', 'out'] : [args.mode === 'out' ? 'out' : 'in'];
    const hasIn = modes.includes('in');
    const hasOut = modes.includes('out');
    const outEnd = (hasIn ? LEAD + span + HOLD : LEAD + HOLD) + span;
    return { modes, outEnd, cycle: (hasOut ? outEnd : LEAD + span) + TAIL };
  }

  function layerTimeline(args, comp, count) {
    const duration = Math.max(1, Number(args.frames) || 12) / FPS;
    const stagger = Math.max(0, Number(args.stagger) || 0) / FPS;
    const span = duration + stagger * (count - 1);
    const { modes, outEnd, cycle } = windows(args, span);
    const ease = curveOf(args);
    const rand = seeded(11);
    const layers = [];
    for (let i = 0; i < count; i++) {
      const channels = {};
      const add = (ch, keys) => {
        channels[ch] = (channels[ch] || []).concat(keys);
      };
      for (const mode of modes) {
        const start = mode === 'in' ? LEAD + stagger * i : outEnd - duration - stagger * (count - 1 - i);
        if (args.preset === 'glitch') {
          const keys = glitch(args, start, duration, mode, rand);
          Object.keys(keys).forEach((ch) => add(ch, keys[ch]));
          continue;
        }
        for (const p of PRESETS[args.preset](args, comp)) add(p.ch, play(p, start, duration, mode, ease));
      }
      Object.values(channels).forEach((keys) => keys.sort((a, b) => a.t - b.t));
      layers.push(channels);
    }
    return { cycle, layers };
  }

  function shapeTimeline(args, comp) {
    const profile = PROFILES[args.shape];
    const strength = (Number(args.strength) || 100) / 100;
    const duration = 0.9;
    const v0 = -comp.w * 0.32;
    const v1 = comp.w * 0.32;
    const keys = shapeTrack(
      profile.map(([at]) => LEAD + duration * at),
      profile.map(([, f], j) => {
        let g = f;
        if (j > 0 && j < profile.length - 1) g = f > 1 ? 1 + (f - 1) * strength : f * strength;
        return v1 + (v0 - v1) * g;
      }),
      profile.map(([, , sharp]) => Boolean(sharp))
    );
    return { cycle: LEAD + duration + TAIL, layers: [{ x: keys }] };
  }

  function values(channels, time) {
    const out = { ...REST };
    for (const ch of Object.keys(channels)) out[ch] = sample(channels[ch], time);
    return out;
  }

  const WIPE = { left: 'right', right: 'left', up: 'top', down: 'bottom' };

  function clipFor(amount, direction) {
    const side = WIPE[direction] || 'right';
    const inset = { top: 0, right: 0, bottom: 0, left: 0 };
    inset[side] = clamp(amount, 0, 100);
    return `inset(${inset.top}% ${inset.right}% ${inset.bottom}% ${inset.left}%)`;
  }

  function paintLayer(el, v, args) {
    const filters = [];
    if (v.blur > 0.01) filters.push(`blur(${(v.blur * PX * 0.5).toFixed(2)}px)`);
    if (v.whip > 0.5) filters.push(`url(#${horizontal(args) ? 'whip-x' : 'whip-y'})`);
    el.style.opacity = clamp(v.op / 100);
    el.style.transform = [
      `translate(${v.x * PX}px, ${v.y * PX}px)`,
      'perspective(80px)',
      `rotateY(${v.ry}deg)`,
      `rotate(${v.rot}deg)`,
      `scale(${v.sx / 100}, ${v.sy / 100})`
    ].join(' ');
    el.style.filter = filters.join(' ');
    el.style.clipPath = v.wipe > 0 ? clipFor(v.wipe, args.direction) : '';
    const mask = v.clock > 0 ? `conic-gradient(transparent 0 ${v.clock * 3.6}deg, #000 ${v.clock * 3.6}deg)` : '';
    el.style.webkitMaskImage = mask;
    el.style.maskImage = mask;
    const outline = el.querySelector('rect');
    if (outline) outline.style.strokeDasharray = `${clamp(v.trim, 0, 100)} 100`;
    if (v.whip > 0.5) {
      const amount = (v.whip * PX * 0.06).toFixed(2);
      document.querySelectorAll('.whip-blur').forEach((node) => {
        node.setAttribute('stdDeviation', node.dataset.axis === 'x' ? `${amount} 0` : `0 ${amount}`);
      });
    }
  }

  function mountLayers(demo, args, count) {
    demo.className = 'demo stage';
    demo.innerHTML = '';
    const boxes = [];
    for (let i = 0; i < count; i++) {
      const box = document.createElement('b');
      if (count > 1) {
        box.classList.add('mini');
        box.style.left = `calc(50% + ${(i - (count - 1) / 2) * 13}px)`;
      }
      if (args.preset === 'draw') {
        box.classList.add('outline');
        box.innerHTML =
          '<svg viewBox="0 0 14 14"><rect x="1.5" y="1.5" width="11" height="11" rx="2.5" pathLength="100"/></svg>';
      }
      demo.appendChild(box);
      boxes.push(box);
    }
    return boxes;
  }

  function compOf(demo) {
    return { w: demo.clientWidth / PX, h: demo.clientHeight / PX };
  }

  const REVEALS = {
    typewriter: { op: 0 },
    fade: { op: 0 },
    rise: { op: 0, y: 40 },
    fall: { op: 0, y: -40 },
    slideLeft: { op: 0, x: -70 },
    slideRight: { op: 0, x: 70 },
    pop: { op: 0, s: [0, 0], center: true },
    zoom: { op: 0, s: [320, 320], center: true },
    blur: { op: 0, blur: 30 },
    track: { op: 0, track: 120 },
    spin: { op: 0, rot: -90, center: true },
    skew: { op: 0, skew: 45, x: 30 },
    flipX: { op: 0, rx: 90, center: true, depth: true },
    flipY: { op: 0, ry: 90, center: true, depth: true },
    stretch: { s: [100, 0], center: true },
    color: { tint: true, invert: true }
  };

  const TEXT_REST = {
    op: 100,
    x: 0,
    y: 0,
    sx: 100,
    sy: 100,
    rot: 0,
    rx: 0,
    ry: 0,
    skew: 0,
    blur: 0,
    track: 0,
    tint: 0,
    hue: 0
  };

  function applyAnimator(state, style, amt) {
    if (amt <= 0) return;
    if ('op' in style) state.op *= 1 - amt;
    if (style.x) state.x += style.x * amt;
    if (style.y) state.y += style.y * amt;
    if (style.s) {
      state.sx *= (100 + (style.s[0] - 100) * amt) / 100;
      state.sy *= (100 + (style.s[1] - 100) * amt) / 100;
    }
    if (style.rot) state.rot += style.rot * amt;
    if (style.rx) state.rx += style.rx * amt;
    if (style.ry) state.ry += style.ry * amt;
    if (style.skew) state.skew += style.skew * amt;
    if (style.blur) state.blur += style.blur * amt;
    if (style.track) state.track += style.track * amt;
    if (style.tint) state.tint = Math.max(state.tint, amt);
  }

  function unitPositions(args, count) {
    const units = args.basedOn === 'chars' || !args.basedOn ? count : 1;
    const order = Array.from({ length: units }, (_, i) => i);
    if (args.random) {
      const rand = seeded(5);
      for (let i = order.length - 1; i > 0; i--) {
        const j = Math.floor(rand() * (i + 1));
        [order[i], order[j]] = [order[j], order[i]];
      }
    }
    return Array.from({ length: count }, (_, i) => {
      const unit = units === 1 ? 0 : order[i];
      return { center: ((unit + 0.5) / units) * 100, edge: ((unit + 1) / units) * 100 };
    });
  }

  function textTimeline(args) {
    const style = REVEALS[args.style];
    const duration = Math.max(1, Number(args.frames) || 24) / FPS;
    const spread = clamp(Number(args.spread) || 40, 1, 100);
    const { modes, outEnd, cycle } = windows(args, duration);
    const ease = curveOf(args);
    const animators = modes.map((mode) => {
      const start = mode === 'in' ? LEAD : outEnd - duration;
      if (args.style === 'typewriter') {
        const values = mode === 'in' ? [0, 100] : [100, 0];
        return { mode, typing: true, keys: track([start, start + duration], values, { linear: true }) };
      }
      return { mode, keys: track([start, start + duration], [-spread, 100], ease) };
    });
    const positions = unitPositions(args, WORD.length);
    return {
      cycle,
      style,
      at(time) {
        return positions.map((pos) => {
          const state = { ...TEXT_REST };
          for (const animator of animators) {
            const value = sample(animator.keys, time);
            let amt;
            if (animator.typing) {
              amt = pos.center >= value ? 1 : 0;
            } else {
              const rising = (animator.mode === 'in') !== Boolean(style.invert);
              const ramp = clamp((pos.center - value) / spread);
              amt = rising ? ramp : 1 - ramp;
            }
            applyAnimator(state, style, amt);
          }
          return state;
        });
      }
    };
  }

  function noise(seed, t) {
    return (
      Math.sin(t * 2.1 + seed * 1.7) * 0.5 + Math.sin(t * 3.7 + seed * 4.3) * 0.3 + Math.sin(t * 5.3 + seed * 2.9) * 0.2
    );
  }

  const LOOPS = {
    wave: (i, t) => ({ y: -30 * Math.sin(t * 4 + i * 0.55) }),
    float: (i, t) => {
      const a = Math.sin(t * 1.6 + i * 0.9);
      return { y: -12 * a, rot: 6 * a };
    },
    pulse: (i, t) => {
      const a = Math.sin(t * 5 - i * 0.6) * 0.5 + 0.5;
      return { sx: 100 + 35 * a, sy: 100 + 35 * a };
    },
    swing: (i, t) => ({ rot: 18 * Math.sin(t * 3 + i * 0.8) }),
    rainbow: (i, t) => ({ hue: (((i * 8 + t * 60) % 100) / 100) * 360, tint: 1 }),
    flicker: (i, t) => {
      const rand = seeded(i * 131 + Math.floor(t * 12) * 97);
      rand();
      return { op: rand() < 0.18 ? 0 : 100 };
    },
    jitter: (i, t) => {
      const a = noise(i, t * 2 * Math.PI * 0.5);
      return { y: 14 * a, rot: 12 * a };
    }
  };

  const LOOP_CENTER = { pulse: true, swing: true };

  function loopTimeline(args) {
    const fn = LOOPS[args.style];
    return {
      cycle: 6,
      style: { center: Boolean(LOOP_CENTER[args.style]), loop: args.style },
      at(time) {
        return Array.from(WORD, (_, i) => ({ ...TEXT_REST, ...fn(i + 1, time) }));
      }
    };
  }

  const GLYPHS = '!<>-_/[]{}=+*^?#ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';

  function sourceText(args, time) {
    const duration = Math.max(1, Number(args.frames) || 24) / FPS;
    const direction = args.mode === 'out' ? 'out' : 'in';
    const start = direction === 'in' ? LEAD : LEAD + HOLD;
    const raw = clamp((time - start) / duration);
    const p = direction === 'in' ? raw : 1 - raw;
    if (args.style === 'scramble') {
      const done = Math.floor(WORD.length * p);
      const rand = seeded(Math.floor(time * 24) + 3);
      let out = WORD.slice(0, done);
      for (let i = done; i < WORD.length; i++) out += GLYPHS.charAt(Math.floor(rand() * GLYPHS.length));
      return out;
    }
    const typing = p > 0 && p < 1;
    const blink = Math.floor(time * 2) % 2 === 0;
    return WORD.slice(0, Math.round(WORD.length * p)) + (typing || blink ? '|' : '');
  }

  function mountText(demo, style) {
    demo.className = `demo txt${style && style.center ? ' centered' : ''}${style && style.depth ? ' depth' : ''}`;
    demo.innerHTML = '';
    return Array.from(WORD, (ch) => {
      const span = document.createElement('span');
      span.textContent = ch;
      demo.appendChild(span);
      return span;
    });
  }

  function tint(hex, amount) {
    const raw = String(hex || '#6cc9ff').replace('#', '');
    const channel = (i) => Math.round(255 + (parseInt(raw.substr(i, 2), 16) - 255) * amount);
    return `rgb(${channel(0)}, ${channel(2)}, ${channel(4)})`;
  }

  function paintChars(spans, states, args) {
    spans.forEach((span, i) => {
      const s = states[i];
      span.style.opacity = clamp(s.op / 100);
      span.style.transform = [
        `translate(${s.x * TXT}px, ${s.y * TXT}px)`,
        `rotateX(${s.rx}deg)`,
        `rotateY(${s.ry}deg)`,
        `rotate(${s.rot}deg)`,
        `skewX(${-s.skew}deg)`,
        `scale(${s.sx / 100}, ${s.sy / 100})`
      ].join(' ');
      span.style.filter = s.blur > 0.01 ? `blur(${(s.blur * TXT * 0.5).toFixed(2)}px)` : '';
      span.style.marginRight = s.track ? `${s.track / 1000}em` : '';
      if (s.hue || args.style === 'rainbow') span.style.color = `hsl(${(s.hue + 350) % 360}, 85%, 66%)`;
      else if (s.tint > 0) span.style.color = tint(args.color, s.tint);
      else span.style.color = '';
    });
  }

  let active = null;
  let frame = 0;

  function build(demo, cmd, args) {
    if (cmd === 'text.animate' && REVEALS[args.style]) {
      const timeline = textTimeline(args);
      const spans = mountText(demo, timeline.style);
      return {
        cycle: timeline.cycle,
        draw: (t) => paintChars(spans, timeline.at(t), args),
        rest: () => paintChars(spans, spans.map(() => TEXT_REST), args)
      };
    }
    if (cmd === 'text.loop' && LOOPS[args.style]) {
      const timeline = loopTimeline(args);
      const spans = mountText(demo, timeline.style);
      return {
        cycle: timeline.cycle,
        draw: (t) => paintChars(spans, timeline.at(t), args),
        rest: () => paintChars(spans, spans.map(() => TEXT_REST), { ...args, style: '' })
      };
    }
    if (cmd === 'text.source') {
      demo.className = 'demo txt';
      demo.innerHTML = '<span class="source"></span>';
      const span = demo.firstChild;
      return {
        cycle: LEAD + HOLD + 1.6,
        draw: (t) => {
          span.textContent = sourceText(args, t);
        },
        rest: () => {
          span.textContent = WORD;
        }
      };
    }
    if (cmd === 'keys.shape' && PROFILES[args.shape]) {
      const boxes = mountLayers(demo, args, 1);
      const timeline = shapeTimeline(args, compOf(demo));
      return {
        cycle: timeline.cycle,
        draw: (t) => paintLayer(boxes[0], values(timeline.layers[0], t), args),
        rest: () => paintLayer(boxes[0], values(timeline.layers[0], 0), args)
      };
    }
    if (cmd === 'animate' && (PRESETS[args.preset] || args.preset === 'glitch')) {
      const count = Number(args.stagger) > 0 ? 3 : 1;
      const boxes = mountLayers(demo, args, count);
      const timeline = layerTimeline(args, compOf(demo), count);
      return {
        cycle: timeline.cycle,
        draw: (t) => boxes.forEach((box, i) => paintLayer(box, values(timeline.layers[i], t), args)),
        rest: () => boxes.forEach((box) => paintLayer(box, REST, args))
      };
    }
    return null;
  }

  function settle(demo, cmd, args) {
    const preview = build(demo, cmd, args);
    if (preview) preview.rest();
  }

  function stop() {
    cancelAnimationFrame(frame);
    if (active) settle(active.demo, active.cmd, active.args);
    active = null;
  }

  function start(demo, cmd, args) {
    stop();
    const preview = build(demo, cmd, args);
    if (!preview) return;
    const began = performance.now();
    active = { demo, cmd, args };
    const tick = (now) => {
      preview.draw(((now - began) / 1000) % preview.cycle);
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
  }

  return { start, stop, settle };
})();
