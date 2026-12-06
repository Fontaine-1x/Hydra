(function () {
  var H = Hydra;
  var BASED_ON = { chars: 1, words: 3, lines: 4 };
  var SHAPE = { square: 1, rampUp: 2, rampDown: 3 };

  function fillColor(o) {
    return H.color(o.color || "#6cc9ff").concat(1);
  }

  var REVEALS = {
    typewriter: { props: [["ADBE Text Opacity", 0]] },
    fade: { props: [["ADBE Text Opacity", 0]] },
    rise: { props: [["ADBE Text Opacity", 0], ["ADBE Text Position 3D", [0, 40, 0]]] },
    fall: { props: [["ADBE Text Opacity", 0], ["ADBE Text Position 3D", [0, -40, 0]]] },
    slideLeft: { props: [["ADBE Text Opacity", 0], ["ADBE Text Position 3D", [-70, 0, 0]]] },
    slideRight: { props: [["ADBE Text Opacity", 0], ["ADBE Text Position 3D", [70, 0, 0]]] },
    pop: { props: [["ADBE Text Opacity", 0], ["ADBE Text Scale 3D", [0, 0, 100]]], center: true },
    zoom: { props: [["ADBE Text Opacity", 0], ["ADBE Text Scale 3D", [320, 320, 100]]], center: true },
    blur: { props: [["ADBE Text Opacity", 0], ["ADBE Text Blur", [30, 30]]] },
    track: { props: [["ADBE Text Opacity", 0], ["ADBE Text Tracking Amount", 120]] },
    spin: { props: [["ADBE Text Opacity", 0], ["ADBE Text Rotation", -90]], center: true },
    skew: { props: [["ADBE Text Opacity", 0], ["ADBE Text Skew", 45], ["ADBE Text Position 3D", [30, 0, 0]]] },
    flipX: { props: [["ADBE Text Opacity", 0], ["ADBE Text Rotation X", 90]], center: true, perChar3D: true },
    flipY: { props: [["ADBE Text Opacity", 0], ["ADBE Text Rotation Y", 90]], center: true, perChar3D: true },
    stretch: { props: [["ADBE Text Scale 3D", [100, 0, 100]]], center: true },
    color: { props: [["ADBE Text Fill Color", fillColor]], invert: true }
  };

  var LOOPS = {
    wave: { props: [["ADBE Text Position 3D", [0, -30, 0]]], amount: "Math.sin(time * 4 + textIndex * 0.55) * 100" },
    "float": {
      props: [["ADBE Text Position 3D", [0, -12, 0]], ["ADBE Text Rotation", 6]],
      amount: "Math.sin(time * 1.6 + textIndex * 0.9) * 100"
    },
    pulse: {
      props: [["ADBE Text Scale 3D", [135, 135, 100]]],
      amount: "(Math.sin(time * 5 - textIndex * 0.6) * 0.5 + 0.5) * 100",
      center: true
    },
    swing: { props: [["ADBE Text Rotation", 18]], amount: "Math.sin(time * 3 + textIndex * 0.8) * 100", center: true },
    rainbow: {
      props: [["ADBE Text Fill Hue", 360]],
      tint: [1, 0.3, 0.42, 1],
      amount: "(textIndex * 8 + time * 60) % 100"
    },
    flicker: {
      props: [["ADBE Text Opacity", 0]],
      amount: "seedRandom(textIndex + Math.floor(time * 12) * 97, true);\nrandom() < 0.18 ? 100 : 0"
    },
    jitter: { props: [["ADBE Text Position 3D", [0, 14, 0]], ["ADBE Text Rotation", 12]], wiggly: true }
  };

  function textLayers(c) {
    var out = [];
    var layers = H.selection(c);
    for (var i = 0; i < layers.length; i++) {
      if (layers[i] instanceof TextLayer) {
        out.push(layers[i]);
      }
    }
    if (!out.length) {
      throw new Error("Select a text layer");
    }
    return out;
  }

  function setFlexible(prop, value) {
    var tries = [value];
    if (value instanceof Array) {
      tries.push(value.slice(0, 3), value.slice(0, 2));
    }
    for (var i = 0; i < tries.length; i++) {
      try {
        prop.setValue(tries[i]);
        return;
      } catch (e) {
        if (i === tries.length - 1) {
          throw e;
        }
      }
    }
  }

  function centerGroups(layer) {
    try {
      layer
        .property("ADBE Text Properties")
        .property("ADBE Text More Options")
        .property("ADBE Text Anchor Point Align")
        .setValue([0, -50]);
    } catch (e) {}
  }

  function addAnimator(layer, name, style, o) {
    var animators = function () {
      return layer.property("ADBE Text Properties").property("ADBE Text Animators");
    };
    var index, get, props, value, i;
    if (style.perChar3D) {
      layer.threeDPerChar = true;
    }
    if (style.center) {
      centerGroups(layer);
    }
    index = animators().addProperty("ADBE Text Animator").propertyIndex;
    get = function () {
      return animators().property(index);
    };
    get().name = name;
    for (i = 0; i < style.props.length; i++) {
      get().property("ADBE Text Animator Properties").addProperty(style.props[i][0]);
    }
    props = get().property("ADBE Text Animator Properties");
    for (i = 0; i < style.props.length; i++) {
      value = style.props[i][1];
      setFlexible(props.property(style.props[i][0]), typeof value === "function" ? value(o) : value);
    }
    return get;
  }

  function addSelector(get, match) {
    var selectors = get().property("ADBE Text Selectors");
    if (match === "ADBE Text Selector" && selectors.numProperties > 0) {
      return selectors.property(1);
    }
    selectors.addProperty(match);
    selectors = get().property("ADBE Text Selectors");
    return selectors.property(selectors.numProperties);
  }

  function reveal(layer, key, o, direction, start, duration, ease) {
    var get = addAnimator(layer, "Hydra " + key + " " + direction, REVEALS[key], o);
    var spread = Math.max(1, Math.min(100, Number(o.spread) || 40));
    var selector = addSelector(get, "ADBE Text Selector");
    var advanced = selector.property("ADBE Text Range Advanced");
    advanced.property("ADBE Text Range Type2").setValue(BASED_ON[o.basedOn] || 1);
    if (o.random) {
      advanced.property("ADBE Text Randomize Order").setValue(1);
    }
    var rising = (direction === "in") !== Boolean(REVEALS[key].invert);
    if (key === "typewriter") {
      advanced.property("ADBE Text Selector Smoothness").setValue(0);
      H.track(
        selector.property("ADBE Text Percent Start"),
        [start, start + duration],
        direction === "in" ? [0, 100] : [100, 0],
        { linear: true }
      );
      return;
    }
    advanced.property("ADBE Text Range Shape").setValue(rising ? SHAPE.rampUp : SHAPE.rampDown);
    selector.property("ADBE Text Percent End").setValue(spread);
    H.track(selector.property("ADBE Text Percent Offset"), [start, start + duration], [-spread, 100], ease);
  }

  function startOf(c, layer, o, direction, duration, i, stagger) {
    if (direction === "in") {
      return (o.from === "playhead" ? c.time : layer.inPoint) + stagger * i;
    }
    return (o.from === "playhead" && o.mode !== "both" ? c.time : layer.outPoint) - duration;
  }

  H.define("text.animate", "Text Animator", function (o) {
    var c = H.comp();
    var layers = textLayers(c);
    var duration = H.frames(c, o.frames || 24);
    var stagger = H.frames(c, o.stagger);
    var ease = H.curve(o);
    var modes = o.mode === "both" ? ["in", "out"] : [o.mode === "out" ? "out" : "in"];
    var i, m, start;
    if (!REVEALS[o.style]) {
      throw new Error("Unknown text style: " + o.style);
    }
    for (i = 0; i < layers.length; i++) {
      for (m = 0; m < modes.length; m++) {
        start = startOf(c, layers[i], o, modes[m], duration, i, stagger);
        reveal(layers[i], o.style, o, modes[m], start, duration, ease);
      }
    }
    return (o.label || o.style) + " · " + H.count(layers.length, "text layer");
  });

  H.define("text.loop", "Text Loop", function (o) {
    var c = H.comp();
    var layers = textLayers(c);
    var style = LOOPS[o.style];
    var get, selector;
    if (!style) {
      throw new Error("Unknown text loop: " + o.style);
    }
    for (var i = 0; i < layers.length; i++) {
      if (style.tint) {
        addAnimator(layers[i], "Hydra " + o.style + " base", { props: [["ADBE Text Fill Color", style.tint]] }, o);
      }
      get = addAnimator(layers[i], "Hydra " + o.style, style, o);
      if (style.wiggly) {
        selector = addSelector(get, "ADBE Text Wiggly Selector");
      } else {
        selector = addSelector(get, "ADBE Text Expressible Selector");
        try {
          selector.property("ADBE Text Range Type2").setValue(BASED_ON[o.basedOn] || 1);
        } catch (e) {}
        selector.property("ADBE Text Expressible Amount").expression = style.amount;
      }
    }
    return (o.label || o.style) + " · " + H.count(layers.length, "text layer");
  });

  H.define("text.source", "Source Text Effect", function (o) {
    var c = H.comp();
    var layers = textLayers(c);
    var duration = H.frames(c, o.frames || 24);
    var direction = o.mode === "out" ? "out" : "in";
    var start, from, to, code;
    for (var i = 0; i < layers.length; i++) {
      start = startOf(c, layers[i], o, direction, duration, 0, 0);
      from = direction === "in" ? 0 : 1;
      to = direction === "in" ? 1 : 0;
      if (o.style === "scramble") {
        code = [
          "var src = String(value);",
          "var p = linear(time, " + start + ", " + (start + duration) + ", " + from + ", " + to + ");",
          "var glyphs = \"!<>-_/[]{}=+*^?#ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789\";",
          "var done = Math.floor(src.length * p);",
          "seedRandom(Math.floor(time * 24), true);",
          "var out = src.substr(0, done);",
          "for (var i = done; i < src.length; i++) {",
          "    var ch = src.charAt(i);",
          "    out += ch === \" \" || ch === \"\\r\" ? ch : glyphs.charAt(Math.floor(random(glyphs.length)));",
          "}",
          "out"
        ];
      } else {
        code = [
          "var src = String(value);",
          "var p = linear(time, " + start + ", " + (start + duration) + ", " + from + ", " + to + ");",
          "var n = Math.round(src.length * p);",
          "var typing = p > 0 && p < 1;",
          "var blink = Math.floor(time * 2) % 2 === 0;",
          "src.substr(0, n) + (typing || blink ? \"|\" : \"\")"
        ];
      }
      layers[i].property("ADBE Text Properties").property("ADBE Text Document").expression = code.join("\n");
    }
    return (o.label || o.style) + " · " + H.count(layers.length, "text layer");
  });

  function convertCase(text, mode) {
    switch (mode) {
      case "upper":
        return text.toUpperCase();
      case "lower":
        return text.toLowerCase();
      case "title":
        return text.toLowerCase().replace(/(^|[\s\-\/])([a-z\u00e0-\u00fe])/g, function (all, lead, letter) {
          return lead + letter.toUpperCase();
        });
      default:
        return text.toLowerCase().replace(/(^\s*|[.!?]\s+)([a-z\u00e0-\u00fe])/g, function (all, lead, letter) {
          return lead + letter.toUpperCase();
        });
    }
  }

  H.define("text.case", "Change Case", function (o) {
    var c = H.comp();
    var layers = textLayers(c);
    var source, doc, k;
    for (var i = 0; i < layers.length; i++) {
      source = layers[i].property("ADBE Text Properties").property("ADBE Text Document");
      if (source.numKeys === 0) {
        doc = source.value;
        doc.text = convertCase(doc.text, o.mode);
        source.setValue(doc);
        continue;
      }
      for (k = 1; k <= source.numKeys; k++) {
        doc = source.keyValue(k);
        doc.text = convertCase(doc.text, o.mode);
        source.setValueAtKey(k, doc);
      }
    }
    return "Case changed on " + H.count(layers.length, "layer");
  });

  H.define("text.counter", "Number Counter", function (o) {
    var c = H.comp();
    var selected = c.selectedLayers;
    var layer = selected.length && selected[0] instanceof TextLayer ? selected[0] : c.layers.addText("0");
    var fx = H.addEffect(layer, "ADBE Slider Control", "Count");
    var start = c.time;
    var digits = Math.max(0, Math.min(6, Math.round(Number(o.decimals) || 0)));
    if (layer.name === "0") {
      layer.name = "Counter";
    }
    H.track(
      fx.property(1),
      [start, start + H.frames(c, o.frames || 24)],
      [Number(o.start) || 0, Number(o.end) || 0],
      H.curve(o)
    );
    layer.property("ADBE Text Properties").property("ADBE Text Document").expression = [
      "var v = effect(" + H.quote(fx.name) + ")(1);",
      "var parts = Math.abs(v).toFixed(" + digits + ").split(\".\");",
      o.commas ? "parts[0] = parts[0].replace(/\\B(?=(\\d{3})+(?!\\d))/g, \",\");" : "",
      "(v < 0 ? \"-\" : \"\") + " + H.quote(o.prefix || "") + " + parts.join(\".\") + " + H.quote(o.suffix || "")
    ].join("\n");
    return "Counter " + (Number(o.start) || 0) + " → " + (Number(o.end) || 0);
  });

  H.define("text.box", "Text Background", function (o) {
    var c = H.comp();
    var layers = textLayers(c);
    var text, box, group, rect, fill, contents;
    for (var i = 0; i < layers.length; i++) {
      text = layers[i];
      box = c.layers.addShape();
      box.name = text.name + " · Box";
      box.label = text.label;
      box.moveAfter(text);
      H.addEffect(box, "ADBE Slider Control", "Padding").property(1).setValue(Number(o.padding) || 20);
      H.addEffect(box, "ADBE Slider Control", "Roundness").property(1).setValue(Number(o.roundness) || 0);

      contents = function () {
        return box.property("ADBE Root Vectors Group").property(1).property("ADBE Vectors Group");
      };
      group = box.property("ADBE Root Vectors Group").addProperty("ADBE Vector Group");
      group.name = "Box";
      contents().addProperty("ADBE Vector Shape - Rect");
      contents().addProperty("ADBE Vector Graphic - Fill");
      rect = contents().property(1);
      fill = contents().property(2);
      fill.property("ADBE Vector Fill Color").setValue(H.color(o.color).concat(1));
      rect.property("ADBE Vector Rect Size").expression = [
        "var r = parent.sourceRectAtTime(time, false);",
        "var p = effect(\"Padding\")(1);",
        "[r.width + p * 2, r.height + p * 2]"
      ].join("\n");
      rect.property("ADBE Vector Rect Position").expression = [
        "var r = parent.sourceRectAtTime(time, false);",
        "[r.left + r.width / 2, r.top + r.height / 2]"
      ].join("\n");
      rect.property("ADBE Vector Rect Roundness").expression = "effect(\"Roundness\")(1)";

      box.parent = text;
      H.transform(box, "ADBE Anchor Point").setValue([0, 0]);
      H.transform(box, "ADBE Position").setValue([0, 0]);
      H.transform(box, "ADBE Scale").setValue([100, 100, 100]);
      H.transform(box, "ADBE Rotate Z").setValue(0);
      H.transform(box, "ADBE Opacity").expression = "parent.transform.opacity";
    }
    return "Background box on " + H.count(layers.length, "text layer");
  });

  function glowTint(fx, rgb) {
    try {
      fx.property(7).setValue(2);
      fx.property(12).setValue(rgb.concat(1));
      fx.property(13).setValue(rgb.concat(1));
    } catch (e) {}
  }

  function glow(layer, name, threshold, radius, intensity, rgb) {
    var fx = H.addEffect(layer, "ADBE Glo2", name);
    fx.property(2).setValue(threshold);
    fx.property(3).setValue(radius);
    fx.property(4).setValue(intensity);
    glowTint(fx, rgb);
    return fx;
  }

  function outline(layer, rgb, width) {
    var source = layer.property("ADBE Text Properties").property("ADBE Text Document");
    var apply = function (doc) {
      doc.applyStroke = true;
      doc.strokeColor = rgb;
      doc.strokeWidth = width;
      doc.strokeOverFill = false;
      return doc;
    };
    if (source.numKeys === 0) {
      source.setValue(apply(source.value));
      return;
    }
    for (var k = 1; k <= source.numKeys; k++) {
      source.setValueAtKey(k, apply(source.keyValue(k)));
    }
  }

  var TEXT_FX = {
    glow: function (layer, o, k, rgb) {
      glow(layer, "Text Glow", 35, 8 + 60 * k, 0.4 + 2.2 * k, rgb);
    },
    neon: function (layer, o, k, rgb) {
      glow(layer, "Neon Core", 10, 6 + 10 * k, 1 + 1.5 * k, rgb);
      glow(layer, "Neon Bloom", 10, 40 + 120 * k, 0.6 + 1.4 * k, rgb);
    },
    shadow: function (layer, o, k) {
      var fx = H.addEffect(layer, "ADBE Drop Shadow", "Text Shadow");
      fx.property(4).setValue(3 + 22 * k);
      fx.property(5).setValue(4 + 30 * k);
    },
    soft: function (layer, o, k, rgb) {
      var fx = H.addEffect(layer, "ADBE Drop Shadow", "Text Color Shadow");
      fx.property(1).setValue(rgb.concat(1));
      fx.property(4).setValue(6 + 20 * k);
      fx.property(5).setValue(30 + 90 * k);
    },
    outline: function (layer, o, k, rgb) {
      outline(layer, rgb, 1 + 14 * k);
    },
    bevel: function (layer, o, k) {
      var fx = H.addEffect(layer, "ADBE Bevel Alpha", "Text Bevel");
      fx.property(1).setValue(1 + 8 * k);
      fx.property(4).setValue(0.2 + 0.7 * k);
    },
    gradient: function (layer, o, k, rgb) {
      var get = addAnimator(layer, "Hydra gradient", { props: [["ADBE Text Fill Color", rgb.concat(1)]] }, o);
      var advanced = addSelector(get, "ADBE Text Selector").property("ADBE Text Range Advanced");
      advanced.property("ADBE Text Range Shape").setValue(SHAPE.rampUp);
      try {
        advanced.property("ADBE Text Selector Max Amount").setValue(30 + 70 * k);
      } catch (e) {}
    },
    echo: function (layer, o, k, rgb, c) {
      var fx = H.addEffect(layer, "ADBE Echo", "Text Echo");
      fx.property(1).setValue(-c.frameDuration * 2);
      fx.property(2).setValue(Math.round(3 + 7 * k));
      fx.property(4).setValue(0.55 + 0.3 * k);
    }
  };

  H.define("text.fx", "Text Effect", function (o) {
    var c = H.comp();
    var layers = textLayers(c);
    var look = TEXT_FX[o.style];
    var k = Number(o.amount);
    var rgb = H.color(o.tone || "#5cb8ff");
    if (!look) {
      throw new Error("Unknown text effect: " + o.style);
    }
    k = isNaN(k) ? 0.5 : Math.max(0, Math.min(100, k)) / 100;
    for (var i = 0; i < layers.length; i++) {
      look(layers[i], o, k, rgb, c);
    }
    return (o.label || o.style) + " · " + H.count(layers.length, "text layer");
  });
})();
