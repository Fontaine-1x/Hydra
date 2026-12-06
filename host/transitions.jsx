(function () {
  var H = Hydra;
  var P = H.parts;
  var presets = H.presets;
  var OPPOSITE = { left: "right", right: "left", up: "down", down: "up" };
  var WIPE_ANGLE = { left: 270, right: 90, up: 180, down: 0 };

  function horizontal(o) {
    return o.direction !== "up" && o.direction !== "down";
  }

  presets.push = function (layer, o, c) {
    return P.move(layer, P.vector(o.direction, horizontal(o) ? c.width : c.height));
  };

  presets.whip = function (layer, o, c) {
    var fx = H.addEffect(layer, "ADBE Motion Blur", "Hydra Whip");
    fx.property(1).setValue(horizontal(o) ? 90 : 0);
    return P.move(layer, P.vector(o.direction, (horizontal(o) ? c.width : c.height) * 0.6))
      .concat(P.part(fx.property(2), P.to(180)));
  };

  presets.wipe = function (layer, o) {
    var fx = H.addEffect(layer, "ADBE Linear Wipe", "Hydra Wipe");
    fx.property(2).setValue(WIPE_ANGLE[o.direction] || 270);
    fx.property(3).setValue(60);
    return [P.part(fx.property(1), P.to(100))];
  };

  presets.clock = function (layer) {
    var fx = H.addEffect(layer, "ADBE Radial Wipe", "Hydra Clock");
    fx.property(5).setValue(20);
    return [P.part(fx.property(1), P.to(100))];
  };

  presets.glitch = function (layer, o, c) {
    var position = H.transform(layer, "ADBE Position");
    var separated = position.dimensionsSeparated;
    var opacity = H.transform(layer, "ADBE Opacity");
    var strength = P.distance(o) * 0.25;
    if (separated) {
      position = H.transform(layer, "ADBE Position_0");
    }
    function jitter(amount) {
      return (Math.random() * 2 - 1) * amount;
    }
    return [{
      custom: function (start, duration, direction) {
        var steps = Math.max(3, Math.round(duration / c.frameDuration / 2));
        var settled = direction === "in" ? start + duration : start;
        var home = H.valueAt(position, settled);
        var alpha = H.valueAt(opacity, settled);
        var stamps = [];
        var moves = [];
        var fades = [];
        var i, calm, spread;
        for (i = 0; i <= steps; i++) {
          calm = direction === "in" ? i / steps : 1 - i / steps;
          spread = strength * (1 - calm);
          stamps.push(start + duration * i / steps);
          if (calm >= 1) {
            moves.push(home);
            fades.push(alpha);
          } else {
            moves.push(H.offset(home, separated ? jitter(spread) : [jitter(spread), jitter(spread * 0.15)]));
            fades.push(calm === 0 || Math.random() < 0.3 ? 0 : alpha);
          }
        }
        position.setValuesAtTimes(stamps, moves);
        opacity.setValuesAtTimes(stamps, fades);
        H.hold(position, stamps);
        H.hold(opacity, stamps);
      }
    }];
  };

  H.define("sequence", "Sequence Layers", function (o) {
    var c = H.comp();
    var layers = H.visual(H.selection(c, 2));
    var overlap = H.frames(c, o.overlap);
    var duration = overlap > 0 ? overlap : H.frames(c, o.frames);
    var build = o.preset && o.preset !== "none" ? presets[o.preset] : null;
    var ease = H.curve(o);
    var exit = H.clone(o);
    var last = layers.length - 1;
    var i, p, layer, parts;
    exit.direction = OPPOSITE[o.direction] || "left";
    for (i = 1; i <= last; i++) {
      layers[i].startTime += layers[i - 1].outPoint - overlap - layers[i].inPoint;
    }
    if (build) {
      for (i = 0; i <= last; i++) {
        layer = layers[i];
        if (i > 0) {
          parts = build(layer, o, c, "in");
          for (p = 0; p < parts.length; p++) {
            H.play(parts[p], layer.inPoint, duration, "in", ease);
          }
        }
        if (i < last) {
          parts = build(layer, exit, c, "out");
          for (p = 0; p < parts.length; p++) {
            H.play(parts[p], layer.outPoint - duration, duration, "out", ease);
          }
        }
      }
    }
    return "Sequenced " + H.count(layers.length, "layer") + (build ? " with " + (o.preset) : "");
  });
})();
