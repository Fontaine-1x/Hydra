(function () {
  var H = Hydra;
  var SHIFT = { red: 2, green: 3, blue: 4, off: 11 };
  var LOOKS = {};

  function ellipse(cx, cy, rx, ry) {
    var k = 0.5523;
    var shape = new Shape();
    shape.vertices = [[cx, cy - ry], [cx + rx, cy], [cx, cy + ry], [cx - rx, cy]];
    shape.inTangents = [[-rx * k, 0], [0, -ry * k], [rx * k, 0], [0, ry * k]];
    shape.outTangents = [[rx * k, 0], [0, ry * k], [-rx * k, 0], [0, -ry * k]];
    shape.closed = true;
    return shape;
  }

  function rectangle(x, y, w, h) {
    var shape = new Shape();
    shape.vertices = [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
    shape.closed = true;
    return shape;
  }

  function mask(layer, shape, mode) {
    var m = layer.property("ADBE Mask Parade").addProperty("ADBE Mask Atom");
    m.property("ADBE Mask Shape").setValue(shape);
    m.maskMode = mode;
    return m;
  }

  function amount(o) {
    var n = Number(o.amount);
    return isNaN(n) ? 50 : n;
  }

  function slider(layer, name, value) {
    var fx = H.addEffect(layer, "ADBE Slider Control", name);
    fx.property(1).setValue(value);
    return fx;
  }

  function shiftChannels(layer, keep) {
    var fx = H.addEffect(layer, "ADBE Shift Channels", "Hydra Channel");
    fx.property(2).setValue(keep === "red" ? SHIFT.red : SHIFT.off);
    fx.property(3).setValue(keep === "green" ? SHIFT.green : SHIFT.off);
    fx.property(4).setValue(keep === "blue" ? SHIFT.blue : SHIFT.off);
  }

  function follow(copy, sign) {
    var group = copy.property("ADBE Transform Group");
    var names = ["ADBE Anchor Point", "ADBE Position", "ADBE Scale", "ADBE Rotate Z", "ADBE Opacity"];
    var i, k, prop;
    group.property("ADBE Position").dimensionsSeparated = false;
    for (i = 0; i < names.length; i++) {
      prop = group.property(names[i]);
      for (k = prop.numKeys; k > 0; k--) {
        prop.removeKey(k);
      }
    }
    group.property("ADBE Anchor Point").expression = "parent.transform.anchorPoint";
    group.property("ADBE Position").expression =
      "add(parent.transform.anchorPoint, [parent.effect(\"RGB Split\")(1) * " + sign + ", 0])";
    group.property("ADBE Scale").expression = "[100, 100, 100]";
    group.property("ADBE Rotate Z").expression = "0";
    group.property("ADBE Opacity").expression = "parent.transform.opacity";
    if (copy.threeDLayer) {
      group.property("ADBE Orientation").expression = "[0, 0, 0]";
      group.property("ADBE Rotate X").expression = "0";
      group.property("ADBE Rotate Y").expression = "0";
    }
  }

  LOOKS.vignette = function (c, o) {
    var layer = H.solid(c, [0, 0, 0], "Vignette", H.topSelected(c));
    var m = mask(layer, ellipse(c.width / 2, c.height / 2, c.width * 0.62, c.height * 0.62), MaskMode.SUBTRACT);
    m.property("ADBE Mask Feather").setValue([c.width * 0.28, c.width * 0.28]);
    H.transform(layer, "ADBE Opacity").setValue(amount(o));
    layer.label = 0;
    return "Vignette added";
  };

  LOOKS.grain = function (c, o) {
    var layer = H.adjustment(c, "Film Grain", H.topSelected(c));
    var fx = H.addEffect(layer, "ADBE Noise", "Grain");
    fx.property(1).setValue(Math.max(1, amount(o) * 0.15));
    try {
      fx.property(2).setValue(0);
    } catch (e) {}
    return "Film grain added";
  };

  LOOKS.letterbox = function (c, o) {
    var ratio = Number(o.ratio) || 2.39;
    var visible = c.width / ratio;
    var layer;
    if (visible >= c.height) {
      throw new Error("The comp is already wider than " + ratio + ":1");
    }
    layer = H.solid(c, [0, 0, 0], "Letterbox " + ratio + ":1", null);
    layer.moveToBeginning();
    mask(layer, rectangle(0, (c.height - visible) / 2, c.width, visible), MaskMode.SUBTRACT);
    layer.locked = true;
    return "Letterbox " + ratio + ":1 added";
  };

  LOOKS.rgb = function (c, o) {
    var layers = H.visual(H.selection(c));
    var split = Math.max(1, Math.round(amount(o) / 6));
    var layer, red, blue;
    for (var i = 0; i < layers.length; i++) {
      layer = layers[i];
      red = layer.duplicate();
      blue = layer.duplicate();
      red.name = layer.name + " · R";
      blue.name = layer.name + " · B";
      red.parent = layer;
      blue.parent = layer;
      follow(red, -1);
      follow(blue, 1);
      red.blendingMode = BlendingMode.ADD;
      blue.blendingMode = BlendingMode.ADD;
      shiftChannels(red, "red");
      shiftChannels(blue, "blue");
      shiftChannels(layer, "green");
      slider(layer, "RGB Split", split);
    }
    return "RGB split on " + H.count(layers.length, "layer");
  };

  LOOKS.glitch = function (c, o) {
    var layer = H.adjustment(c, "Glitch", H.topSelected(c));
    var displace, move;
    slider(layer, "Glitch Amount", Math.max(5, amount(o)));
    slider(layer, "Glitch Rate", 12);
    displace = H.addEffect(layer, "ADBE Turbulent Displace", "Glitch Displace");
    displace.property(3).setValue(60);
    displace.property(2).expression = [
      "var a = effect(\"Glitch Amount\")(1);",
      "seedRandom(Math.floor(time * effect(\"Glitch Rate\")(1)), true);",
      "random() > 0.72 ? random(a * 0.5, a * 1.5) : 0"
    ].join("\n");
    move = H.addEffect(layer, "ADBE Geometry2", "Glitch Offset");
    move.property("ADBE Geometry2-0002").expression = [
      "var a = effect(\"Glitch Amount\")(1);",
      "seedRandom(Math.floor(time * effect(\"Glitch Rate\")(1)) + 7, true);",
      "random() > 0.8 ? value + [random(-a, a), 0] : value"
    ].join("\n");
    return "Glitch layer added";
  };

  LOOKS.shake = function (c, o) {
    var layer = H.adjustment(c, "Camera Shake", H.topSelected(c));
    var fx;
    slider(layer, "Shake Amount", Math.max(2, amount(o) * 0.4));
    slider(layer, "Shake Speed", 3);
    fx = H.addEffect(layer, "ADBE Geometry2", "Shake");
    fx.property("ADBE Geometry2-0002").expression = "wiggle(effect(\"Shake Speed\")(1), effect(\"Shake Amount\")(1))";
    fx.property("ADBE Geometry2-0007").expression =
      "wiggle(effect(\"Shake Speed\")(1) * 0.7, effect(\"Shake Amount\")(1) * 0.05)";
    fx.property("ADBE Geometry2-0003").expression = "100 + effect(\"Shake Amount\")(1) * 0.25";
    return "Camera shake added";
  };

  LOOKS.glow = function (c, o) {
    var layers = H.visual(H.selection(c));
    var strength = amount(o) / 50;
    var tight, wide;
    for (var i = 0; i < layers.length; i++) {
      tight = H.addEffect(layers[i], "ADBE Glo2", "Glow Core");
      tight.property(3).setValue(12);
      tight.property(4).setValue(0.8 * strength);
      wide = H.addEffect(layers[i], "ADBE Glo2", "Glow Bloom");
      wide.property(3).setValue(90);
      wide.property(4).setValue(0.6 * strength);
    }
    return "Glow on " + H.count(layers.length, "layer");
  };

  LOOKS.shadow = function (c, o) {
    var layers = H.visual(H.selection(c));
    var fx;
    for (var i = 0; i < layers.length; i++) {
      fx = H.addEffect(layers[i], "ADBE Drop Shadow", "Soft Shadow");
      fx.property(4).setValue(Math.max(2, amount(o) * 0.25));
      fx.property(5).setValue(Math.max(10, amount(o)));
    }
    return "Soft shadow on " + H.count(layers.length, "layer");
  };

  LOOKS.gradient = function (c, o) {
    var layer = H.solid(c, [0, 0, 0], "Background", null);
    var fx = H.addEffect(layer, "ADBE Ramp", "Gradient");
    var radial = o.shape === "radial";
    layer.moveToEnd();
    fx.property(1).setValue(radial ? [c.width / 2, c.height / 2] : [c.width / 2, 0]);
    fx.property(2).setValue(H.color(o.colorA).concat(1));
    fx.property(3).setValue(radial ? [c.width, c.height] : [c.width / 2, c.height]);
    fx.property(4).setValue(H.color(o.colorB).concat(1));
    fx.property(5).setValue(radial ? 2 : 1);
    return "Gradient background added";
  };

  LOOKS.leak = function (c, o) {
    var layer = H.solid(c, [0, 0, 0], "Light Leak", H.topSelected(c));
    var noise = H.addEffect(layer, "ADBE Fractal Noise", "Leak Noise");
    var tint = H.addEffect(layer, "ADBE Tint", "Leak Color");
    try {
      noise.property(4).setValue(160);
      noise.property(5).setValue(-25);
      noise.property("Transform").property("Scale").setValue(900);
      noise.property("Evolution").expression = "time * 45";
    } catch (e) {}
    tint.property(1).setValue([0, 0, 0, 1]);
    tint.property(2).setValue(H.color(o.colorA || "#6cc9ff").concat(1));
    layer.blendingMode = BlendingMode.SCREEN;
    H.transform(layer, "ADBE Opacity").setValue(Math.max(10, amount(o)));
    return "Light leak added";
  };

  LOOKS.duotone = function (c, o) {
    var layer = H.adjustment(c, "Duotone", H.topSelected(c));
    var fx = H.addEffect(layer, "ADBE Tint", "Duotone");
    fx.property(1).setValue(H.color(o.colorB).concat(1));
    fx.property(2).setValue(H.color(o.colorA).concat(1));
    fx.property(3).setValue(Math.max(10, amount(o)));
    return "Duotone added";
  };

  LOOKS.cinematic = function (c, o) {
    var layer = H.adjustment(c, "Cinematic Grade", H.topSelected(c));
    var fx = H.addEffect(layer, "ADBE Tritone", "Teal & Orange");
    fx.property(1).setValue([1, 0.86, 0.7, 1]);
    fx.property(3).setValue([0.02, 0.13, 0.18, 1]);
    fx.property(4).setValue(100 - Math.max(10, amount(o)) * 0.6);
    H.addEffect(layer, "ADBE Noise", "Cinematic Grain").property(1).setValue(2);
    return "Cinematic grade added";
  };

  LOOKS.motionBlur = function (c) {
    var layers = H.selection(c);
    var state = !layers[0].motionBlur;
    c.motionBlur = true;
    for (var i = 0; i < layers.length; i++) {
      if (H.drawable(layers[i])) {
        layers[i].motionBlur = state;
      }
    }
    return "Motion blur " + (state ? "on" : "off") + " · " + H.count(layers.length, "layer");
  };

  H.define("fx.look", "Apply Look", function (o) {
    var look = LOOKS[o.look];
    if (!look) {
      throw new Error("Unknown look: " + o.look);
    }
    return look(H.comp(), o);
  });

  H.define("fx.apply", "Apply Effect", function (o) {
    var c = H.comp();
    var selected = c.selectedLayers;
    var useAdjustment = o.adjust || !selected.length;
    var targets;
    if (useAdjustment && o.layerOnly) {
      throw new Error("Select a layer for " + o.label);
    }
    targets = useAdjustment ? [H.adjustment(c, o.label, H.topSelected(c))] : H.visual(selected);
    for (var i = 0; i < targets.length; i++) {
      H.addEffect(targets[i], o.match);
    }
    return o.label + (useAdjustment ? " on a new adjustment layer" : " · " + H.count(targets.length, "layer"));
  });
})();
