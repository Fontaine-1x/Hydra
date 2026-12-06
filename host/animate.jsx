(function () {
  var H = Hydra;
  var presets = H.presets;

  function part(prop, hide, over) {
    return { prop: prop, hide: hide, over: over || null };
  }

  function to(value) {
    return function () {
      return value;
    };
  }

  function by(delta) {
    return function (value) {
      return H.offset(value, delta);
    };
  }

  function times(factor) {
    return function (value) {
      return H.multiply(value, factor);
    };
  }

  function vector(direction, distance) {
    switch (direction) {
      case "right":
        return [distance, 0];
      case "up":
        return [0, -distance];
      case "down":
        return [0, distance];
      default:
        return [-distance, 0];
    }
  }

  function distance(o) {
    return Number(o.distance) || 200;
  }

  function opacity(layer) {
    return part(H.transform(layer, "ADBE Opacity"), to(0));
  }

  function scale(layer, hide, over) {
    return part(H.transform(layer, "ADBE Scale"), hide, over);
  }

  function rotation(layer, hide, over) {
    return part(H.transform(layer, "ADBE Rotate Z"), hide, over);
  }

  function move(layer, delta, overshoot) {
    var position = H.transform(layer, "ADBE Position");
    var axes = ["ADBE Position_0", "ADBE Position_1"];
    var parts = [];
    if (!position.dimensionsSeparated) {
      return [part(position, by(delta), overshoot ? by(overshoot) : null)];
    }
    for (var i = 0; i < 2; i++) {
      if (delta[i]) {
        parts.push(
          part(H.transform(layer, axes[i]), by(delta[i]), overshoot && overshoot[i] ? by(overshoot[i]) : null)
        );
      }
    }
    return parts;
  }

  presets.fade = function (layer) {
    return [opacity(layer)];
  };

  presets.rise = function (layer, o) {
    return move(layer, [0, distance(o) * 0.4]).concat(opacity(layer));
  };

  presets.slide = function (layer, o) {
    return move(layer, vector(o.direction, distance(o)));
  };

  presets.snap = function (layer, o) {
    var delta = vector(o.direction, distance(o));
    return move(layer, delta, H.multiply(delta, -0.08));
  };

  presets.drop = function (layer, o) {
    var d = distance(o);
    return move(layer, [0, -d], [0, d * 0.08]).concat(opacity(layer));
  };

  presets.pop = function (layer) {
    return [scale(layer, times(0), times(1.12))];
  };

  presets.grow = function (layer) {
    return [scale(layer, times(0))];
  };

  presets.zoom = function (layer) {
    return [scale(layer, times(1.4)), opacity(layer)];
  };

  presets.settle = function (layer) {
    return [scale(layer, times(0.85)), opacity(layer)];
  };

  presets.spin = function (layer) {
    return [rotation(layer, by(-180)), scale(layer, times(0))];
  };

  presets.swing = function (layer) {
    return [rotation(layer, by(-35), by(8)), opacity(layer)];
  };

  presets.blur = function (layer) {
    var fx = H.addEffect(layer, "ADBE Gaussian Blur 2", "Hydra Blur");
    return [part(fx.property(1), to(60)), opacity(layer)];
  };

  presets.flip = function (layer) {
    layer.threeDLayer = true;
    return [part(H.transform(layer, "ADBE Rotate Y"), by(90)), opacity(layer)];
  };

  presets.unfold = function (layer) {
    return [scale(layer, function (value) {
      var out = value.slice();
      out[0] = 0;
      return out;
    })];
  };

  function profiled(parts, name) {
    for (var i = 0; i < parts.length; i++) {
      parts[i].profile = name;
    }
    return parts;
  }

  presets.elastic = function (layer) {
    return profiled([scale(layer, times(0))], "elastic");
  };

  presets.bounce = function (layer, o) {
    return profiled(move(layer, [0, -distance(o)]), "bounce");
  };

  presets.spring = function (layer, o) {
    return profiled(move(layer, vector(o.direction, distance(o))), "elastic");
  };

  presets.wobble = function (layer) {
    return profiled([rotation(layer, by(-25))], "elastic").concat(opacity(layer));
  };

  presets.draw = function (layer) {
    var root, trim;
    if (!(layer instanceof ShapeLayer)) {
      throw new Error("Draw works on shape layers");
    }
    root = layer.property("ADBE Root Vectors Group");
    trim = root.property("Hydra Draw");
    if (!trim) {
      trim = root.addProperty("ADBE Vector Filter - Trim");
      trim.name = "Hydra Draw";
    }
    return [part(trim.property("ADBE Vector Trim End"), to(0))];
  };

  H.parts = {
    profiled: profiled,
    part: part,
    to: to,
    by: by,
    times: times,
    vector: vector,
    distance: distance,
    opacity: opacity,
    scale: scale,
    move: move
  };

  H.define("animate", "Animate", function (o) {
    var build = presets[o.preset];
    var c = H.comp();
    var n;
    if (!build) {
      throw new Error("Unknown preset: " + o.preset);
    }
    n = H.animate(H.selection(c), o, build);
    return (o.label || o.preset) + " " + (o.mode || "in") + " · " + H.count(n, "layer");
  });
})();
