$.global.Hydra = (function () {
  var commands = {};
  var presets = {};
  var profiles = {
    elastic: [[0, 1], [0.34, -0.3], [0.52, 0.13], [0.68, -0.055], [0.84, 0.02], [1, 0]],
    bounce: [[0, 1], [0.4, 0, true], [0.6, 0.22], [0.76, 0, true], [0.88, 0.06], [1, 0, true]],
    overshoot: [[0, 1], [0.62, -0.12], [1, 0]],
    anticipate: [[0, 1], [0.3, 1.14], [1, 0]],
    settle: [[0, 1], [0.55, -0.06], [0.8, 0.015], [1, 0]]
  };

  function define(name, label, fn) {
    commands[name] = { label: label, fn: fn };
  }

  function run(name, raw) {
    var command = commands[name];
    var result;
    if (!command) {
      return "err|Unknown command: " + name;
    }
    app.beginUndoGroup("Hydra: " + command.label);
    try {
      result = "ok|" + (command.fn(raw ? eval("(" + raw + ")") : {}) || command.label);
    } catch (e) {
      result = "err|" + (e.message || String(e));
    }
    app.endUndoGroup();
    return result;
  }

  function ping() {
    return "ok|" + app.version;
  }

  function comp() {
    var item = app.project.activeItem;
    if (!(item instanceof CompItem)) {
      throw new Error("Open a composition first");
    }
    return item;
  }

  function list(items) {
    var out = [];
    for (var i = 0; i < items.length; i++) {
      out.push(items[i]);
    }
    return out;
  }

  function selection(c, min) {
    var layers = c.selectedLayers;
    min = min || 1;
    if (layers.length < min) {
      throw new Error(min > 1 ? "Select at least " + min + " layers" : "Select a layer first");
    }
    return list(layers);
  }

  function drawable(layer) {
    return !(layer instanceof CameraLayer) && !(layer instanceof LightLayer);
  }

  function visual(layers) {
    var out = [];
    for (var i = 0; i < layers.length; i++) {
      if (drawable(layers[i])) {
        out.push(layers[i]);
      }
    }
    if (!out.length) {
      throw new Error("Cameras and lights can't be used here");
    }
    return out;
  }

  function byIndex(layers) {
    var out = list(layers);
    out.sort(function (a, b) {
      return a.index - b.index;
    });
    return out;
  }

  function topSelected(c) {
    var layers = c.selectedLayers;
    var top = null;
    for (var i = 0; i < layers.length; i++) {
      if (!top || layers[i].index < top.index) {
        top = layers[i];
      }
    }
    return top;
  }

  function transform(layer, match) {
    return layer.property("ADBE Transform Group").property(match);
  }

  function frames(c, n) {
    return (Number(n) || 0) * c.frameDuration;
  }

  function count(n, one, many) {
    return n + " " + (n === 1 ? one : many || one + "s");
  }

  function valueAt(prop, time) {
    return prop.valueAtTime(time, true);
  }

  function offset(value, delta) {
    var out = [];
    if (typeof value === "number") {
      return value + delta;
    }
    for (var i = 0; i < value.length; i++) {
      out.push(value[i] + (delta[i] || 0));
    }
    return out;
  }

  function multiply(value, factor) {
    var out = [];
    if (typeof value === "number") {
      return value * factor;
    }
    for (var i = 0; i < value.length; i++) {
      out.push(value[i] * factor);
    }
    return out;
  }

  function influence(value, fallback) {
    value = Number(value);
    if (isNaN(value)) {
      value = fallback;
    }
    return Math.max(0.1, Math.min(100, value));
  }

  function height(value, fallback) {
    value = Number(value);
    return isNaN(value) ? fallback : Math.max(-100, Math.min(200, value)) / 100;
  }

  function curve(o) {
    var out, into, outY, inY;
    if (o.ease === "linear") {
      return { linear: true };
    }
    out = influence(o.easeOut, 33);
    into = influence(o.easeIn, 33);
    outY = height(o.easeOutY, 0);
    inY = height(o.easeInY, 1);
    return {
      linear: false,
      out: out,
      into: into,
      leave: outY / (out / 100),
      arrive: (1 - inY) / (into / 100),
      lifted: outY !== 0 || inY !== 1
    };
  }

  function rate(prop, a, b, factor) {
    var dt = prop.keyTime(b) - prop.keyTime(a);
    var va = prop.keyValue(a);
    var vb = prop.keyValue(b);
    var out = [];
    var sum = 0;
    var i;
    if (dt <= 0 || !factor) {
      return null;
    }
    if (typeof va === "number") {
      return [(vb - va) / dt * factor];
    }
    if (!(va instanceof Array)) {
      return null;
    }
    if (prop.isSpatial) {
      for (i = 0; i < va.length; i++) {
        sum += (vb[i] - va[i]) * (vb[i] - va[i]);
      }
      return [Math.sqrt(sum) / dt * factor];
    }
    for (i = 0; i < va.length; i++) {
      out.push((vb[i] - va[i]) / dt * factor);
    }
    return out;
  }

  function easeArrays(prop, index, into, out, inSpeed, outSpeed) {
    var ins = prop.keyInTemporalEase(index);
    var outs = prop.keyOutTemporalEase(index);
    var nextIn = [];
    var nextOut = [];
    for (var i = 0; i < ins.length; i++) {
      nextIn.push(into === null ? ins[i] : new KeyframeEase(inSpeed ? inSpeed[i] || 0 : 0, into));
      nextOut.push(out === null ? outs[i] : new KeyframeEase(outSpeed ? outSpeed[i] || 0 : 0, out));
    }
    return [nextIn, nextOut];
  }

  function positive(list) {
    var out = [];
    if (!list) {
      return null;
    }
    for (var i = 0; i < list.length; i++) {
      out.push(Math.max(0, list[i]));
    }
    return out;
  }

  function easeKey(prop, index, into, out, inSpeed, outSpeed) {
    var eases = easeArrays(prop, index, into, out, inSpeed, outSpeed);
    prop.setInterpolationTypeAtKey(
      index,
      into === null ? prop.keyInInterpolationType(index) : KeyframeInterpolationType.BEZIER,
      out === null ? prop.keyOutInterpolationType(index) : KeyframeInterpolationType.BEZIER
    );
    try {
      prop.setTemporalEaseAtKey(index, eases[0], eases[1]);
    } catch (e) {
      eases = easeArrays(prop, index, into, out, positive(inSpeed), positive(outSpeed));
      prop.setTemporalEaseAtKey(index, eases[0], eases[1]);
    }
  }

  function liftKey(prop, index, ease, into, out) {
    var inSpeed = into !== null && index > 1 ? rate(prop, index - 1, index, ease.arrive) : null;
    var outSpeed = out !== null && index < prop.numKeys ? rate(prop, index, index + 1, ease.leave) : null;
    easeKey(prop, index, into, out, inSpeed, outSpeed);
  }

  function zeros(value) {
    return value.length === 3 ? [0, 0, 0] : [0, 0];
  }

  function track(prop, times, values, ease) {
    var last = times.length - 1;
    var i, k;
    for (i = 0; i <= last; i++) {
      prop.setValueAtTime(times[i], values[i]);
    }
    for (i = 0; i <= last; i++) {
      k = prop.nearestKeyIndex(times[i]);
      if (ease.linear) {
        prop.setInterpolationTypeAtKey(k, KeyframeInterpolationType.LINEAR, KeyframeInterpolationType.LINEAR);
      } else if (last === 1 && ease.lifted) {
        liftKey(prop, k, ease, i > 0 ? ease.into : null, i < last ? ease.out : null);
      } else {
        easeKey(prop, k, i > 0 ? ease.into : null, i < last ? (i > 0 ? ease.into : ease.out) : null);
      }
      if (prop.isSpatial) {
        prop.setSpatialTangentsAtKey(k, zeros(values[i]), zeros(values[i]));
      }
    }
  }

  function mix(from, to, factor) {
    var out = [];
    if (typeof from === "number") {
      return from + (to - from) * factor;
    }
    for (var i = 0; i < from.length; i++) {
      out.push(from[i] + (to[i] - from[i]) * factor);
    }
    return out;
  }

  function shapeTrack(prop, times, values, sharp) {
    var last = times.length - 1;
    var i, k;
    for (i = 0; i <= last; i++) {
      prop.setValueAtTime(times[i], values[i]);
    }
    for (i = 0; i <= last; i++) {
      k = prop.nearestKeyIndex(times[i]);
      if (sharp[i]) {
        prop.setInterpolationTypeAtKey(k, KeyframeInterpolationType.LINEAR, KeyframeInterpolationType.LINEAR);
      } else {
        easeKey(prop, k, i > 0 ? 45 : null, i < last ? 45 : null);
      }
      if (prop.isSpatial) {
        prop.setSpatialTangentsAtKey(k, zeros(values[i]), zeros(values[i]));
      }
    }
  }

  function hold(prop, times) {
    for (var i = 0; i < times.length; i++) {
      prop.setInterpolationTypeAtKey(
        prop.nearestKeyIndex(times[i]),
        KeyframeInterpolationType.HOLD,
        KeyframeInterpolationType.HOLD
      );
    }
  }

  function play(part, start, duration, direction, ease) {
    var end = start + duration;
    var shown, hidden, over;
    if (part.custom) {
      part.custom(start, duration, direction);
      return;
    }
    shown = valueAt(part.prop, direction === "in" ? end : start);
    hidden = part.hide(shown);
    if (part.profile) {
      playProfile(part.prop, profiles[part.profile], start, duration, direction, shown, hidden);
      return;
    }
    if (part.over) {
      over = part.over(shown);
      if (direction === "in") {
        track(part.prop, [start, start + duration * 0.65, end], [hidden, over, shown], ease);
      } else {
        track(part.prop, [start, start + duration * 0.35, end], [shown, over, hidden], ease);
      }
      return;
    }
    if (direction === "in") {
      track(part.prop, [start, end], [hidden, shown], ease);
    } else {
      track(part.prop, [start, end], [shown, hidden], ease);
    }
  }

  function playProfile(prop, profile, start, duration, direction, shown, hidden) {
    var times = [];
    var values = [];
    var sharp = [];
    var at;
    for (var i = 0; i < profile.length; i++) {
      at = direction === "in" ? profile[i][0] : 1 - profile[i][0];
      times.push(start + duration * at);
      values.push(mix(shown, hidden, profile[i][1]));
      sharp.push(Boolean(profile[i][2]));
    }
    shapeTrack(prop, times, values, sharp);
  }

  function animate(layers, o, build) {
    var c = comp();
    var duration = frames(c, o.frames || 12);
    var stagger = frames(c, o.stagger);
    var ease = curve(o);
    var modes = o.mode === "both" ? ["in", "out"] : [o.mode === "out" ? "out" : "in"];
    var targets = visual(layers);
    var last = targets.length - 1;
    var i, m, p, layer, parts, start, end;
    for (i = 0; i < targets.length; i++) {
      layer = targets[i];
      for (m = 0; m < modes.length; m++) {
        if (modes[m] === "in") {
          start = (o.from === "playhead" ? c.time : layer.inPoint) + stagger * i;
        } else {
          end = o.from === "playhead" && o.mode !== "both" ? c.time : layer.outPoint;
          start = end - duration - stagger * (last - i);
        }
        parts = build(layer, o, c, modes[m]);
        for (p = 0; p < parts.length; p++) {
          play(parts[p], start, duration, modes[m], ease);
        }
      }
    }
    return targets.length;
  }

  function addEffect(layer, match, name) {
    var parade = layer.property("ADBE Effect Parade");
    var fx;
    if (name && parade.property(name)) {
      return parade.property(name);
    }
    if (!parade.canAddProperty(match)) {
      throw new Error("Effect not available: " + (name || match));
    }
    fx = parade.addProperty(match);
    if (name) {
      fx.name = name;
    }
    return fx;
  }

  function solid(c, rgb, name, above) {
    var layer = c.layers.addSolid(rgb, name, c.width, c.height, c.pixelAspect, c.duration);
    if (above) {
      layer.moveBefore(above);
    }
    return layer;
  }

  function adjustment(c, name, above) {
    var layer = solid(c, [1, 1, 1], name, above);
    layer.adjustmentLayer = true;
    layer.label = 2;
    return layer;
  }

  function color(hex) {
    hex = String(hex || "#000000").replace("#", "");
    return [
      parseInt(hex.substr(0, 2), 16) / 255,
      parseInt(hex.substr(2, 2), 16) / 255,
      parseInt(hex.substr(4, 2), 16) / 255
    ];
  }

  function quote(text) {
    return "\"" + String(text)
      .replace(/\\/g, "\\\\")
      .replace(/"/g, "\\\"")
      .replace(/\r/g, "\\r")
      .replace(/\n/g, "\\n") + "\"";
  }

  function clone(o) {
    var out = {};
    for (var key in o) {
      if (o.hasOwnProperty(key)) {
        out[key] = o[key];
      }
    }
    return out;
  }

  return {
    define: define,
    run: run,
    ping: ping,
    presets: presets,
    profiles: profiles,
    mix: mix,
    shapeTrack: shapeTrack,
    comp: comp,
    list: list,
    selection: selection,
    visual: visual,
    drawable: drawable,
    byIndex: byIndex,
    topSelected: topSelected,
    transform: transform,
    frames: frames,
    count: count,
    valueAt: valueAt,
    offset: offset,
    multiply: multiply,
    curve: curve,
    liftKey: liftKey,
    track: track,
    hold: hold,
    play: play,
    animate: animate,
    addEffect: addEffect,
    solid: solid,
    adjustment: adjustment,
    color: color,
    quote: quote,
    clone: clone
  };
})();
