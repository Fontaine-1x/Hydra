(function () {
  var H = Hydra;
  var NAMES = {
    rect: "Rectangle",
    rounded: "Rounded",
    pill: "Pill",
    circle: "Circle",
    triangle: "Triangle",
    hexagon: "Hexagon",
    star: "Star",
    blob: "Blob"
  };

  function number(value, fallback, lo, hi) {
    var n = Number(value);
    if (isNaN(n)) {
      n = fallback;
    }
    return Math.max(lo, Math.min(hi, n));
  }

  function attempt(prop, value) {
    try {
      prop.setValue(value);
    } catch (e) {}
  }

  function root(layer) {
    return layer.property("ADBE Root Vectors Group");
  }

  function inner(layer, index) {
    return root(layer).property(index).property("ADBE Vectors Group");
  }

  function exists(c, name) {
    for (var i = 1; i <= c.numLayers; i++) {
      if (c.layer(i).name === name) {
        return true;
      }
    }
    return false;
  }

  function fresh(c, base) {
    var name = base;
    var n = 1;
    while (exists(c, name)) {
      n++;
      name = base + " " + n;
    }
    return name;
  }

  function twins(c, layer) {
    var n = 0;
    for (var i = 1; i <= c.numLayers; i++) {
      if (c.layer(i).name === layer.name) {
        n++;
      }
    }
    return n > 1;
  }

  function addPath(layer, index, kind, o) {
    var w = number(o.width, 600, 4, 8000);
    var h = number(o.height, 360, 4, 8000);
    var round = number(o.roundness, 40, 0, 4000);
    var r = Math.min(w, h) / 2;
    var item;
    if (kind === "circle") {
      item = inner(layer, index).addProperty("ADBE Vector Shape - Ellipse");
      item.property("ADBE Vector Ellipse Size").setValue([w, h]);
      return;
    }
    if (kind === "triangle" || kind === "hexagon" || kind === "star" || kind === "blob") {
      item = inner(layer, index).addProperty("ADBE Vector Shape - Star");
      item.property("ADBE Vector Star Type").setValue(kind === "star" || kind === "blob" ? 1 : 2);
      item.property("ADBE Vector Star Points").setValue(kind === "triangle" ? 3 : kind === "star" ? 5 : 6);
      item.property("ADBE Vector Star Outer Radius").setValue(r);
      if (kind === "star" || kind === "blob") {
        item.property("ADBE Vector Star Inner Radius").setValue(r * (kind === "star" ? 0.48 : 0.8));
        attempt(item.property("ADBE Vector Star Inner Roundess"), kind === "blob" ? 70 : 0);
      }
      attempt(item.property("ADBE Vector Star Outer Roundess"), kind === "blob" ? 70 : Math.min(100, round / r * 100));
      return;
    }
    item = inner(layer, index).addProperty("ADBE Vector Shape - Rect");
    item.property("ADBE Vector Rect Size").setValue([w, h]);
    item.property("ADBE Vector Rect Roundness").setValue(kind === "pill" ? r : kind === "rounded" ? round : 0);
  }

  function addFill(layer, index, rgb, opacity) {
    var fill = inner(layer, index).addProperty("ADBE Vector Graphic - Fill");
    fill.property("ADBE Vector Fill Color").setValue(rgb.concat(1));
    fill.property("ADBE Vector Fill Opacity").setValue(opacity);
  }

  function addStroke(layer, index, rgb, width, opacity) {
    var stroke = inner(layer, index).addProperty("ADBE Vector Graphic - Stroke");
    stroke.property("ADBE Vector Stroke Color").setValue(rgb.concat(1));
    stroke.property("ADBE Vector Stroke Width").setValue(width);
    stroke.property("ADBE Vector Stroke Opacity").setValue(opacity);
  }

  function build(c, kind, o, name) {
    var layer = c.layers.addShape();
    var group = root(layer).addProperty("ADBE Vector Group");
    var index = group.propertyIndex;
    group.name = NAMES[kind] || "Shape";
    layer.name = name;
    addPath(layer, index, kind, o);
    return { layer: layer, index: index };
  }

  function each(group, match, fn) {
    var prop;
    for (var i = 1; i <= group.numProperties; i++) {
      prop = group.property(i);
      if (prop.matchName === match) {
        fn(prop);
      } else if (prop.propertyType !== PropertyType.PROPERTY) {
        each(prop, match, fn);
      }
    }
  }

  function pin(child, offset) {
    var group = child.property("ADBE Transform Group");
    var names = ["ADBE Anchor Point", "ADBE Position", "ADBE Scale", "ADBE Rotate Z", "ADBE Opacity"];
    var prop, k;
    try {
      group.property("ADBE Position").dimensionsSeparated = false;
    } catch (e) {}
    for (var i = 0; i < names.length; i++) {
      prop = group.property(names[i]);
      for (k = prop.numKeys; k > 0; k--) {
        prop.removeKey(k);
      }
    }
    group.property("ADBE Anchor Point").expression = "parent.transform.anchorPoint";
    group.property("ADBE Position").expression = "parent.transform.anchorPoint + [0, " + (offset || 0) + "]";
    group.property("ADBE Scale").expression = "[100, 100, 100]";
    group.property("ADBE Rotate Z").expression = "0";
    group.property("ADBE Opacity").expression = "100";
  }

  function follow(child, leader, offset) {
    child.parent = leader;
    pin(child, offset);
    child.label = leader.label;
  }

  function useMatte(layer, matte) {
    if (typeof layer.setTrackMatte === "function") {
      layer.setTrackMatte(matte, TrackMatteType.ALPHA);
    } else {
      layer.trackMatteType = TrackMatteType.ALPHA;
    }
    matte.enabled = false;
  }

  function lens(c, overlay, matte, o) {
    var layer = H.adjustment(c, overlay.name + " Lens", null);
    var ref = "var L = thisComp.layer(" + H.quote(overlay.name) + ");\nvar r = L.sourceRectAtTime(time, false);\n";
    var blur, bulge, light;
    layer.moveAfter(matte);
    layer.label = overlay.label;
    blur = H.addEffect(layer, "ADBE Gaussian Blur 2", "Glass Frost");
    blur.property(1).setValue(number(o.frost, 18, 0, 200));
    attempt(blur.property(3), 1);
    bulge = H.addEffect(layer, "ADBE Bulge", "Glass Refraction");
    bulge.property(1).expression = ref + "r.width / 2 * Math.abs(L.transform.scale[0]) / 100";
    bulge.property(2).expression = ref + "r.height / 2 * Math.abs(L.transform.scale[1]) / 100";
    bulge.property(3).expression = ref + "L.toComp([r.left + r.width / 2, r.top + r.height / 2])";
    bulge.property(4).setValue(number(o.refraction, 40, 0, 100) / 100 * 1.4);
    light = H.addEffect(layer, "ADBE Brightness & Contrast 2", "Glass Light");
    light.property(1).setValue(8);
    useMatte(layer, matte);
    return layer;
  }

  function glassSkin(layer, index, o) {
    addFill(layer, index, H.color(o.tint || "#ffffff"), number(o.tintAmount, 10, 0, 100));
    addStroke(layer, index, [1, 1, 1], number(o.edge, 1.5, 0, 40), 55);
  }

  function shadowFor(c, kind, o, overlay, below, source) {
    var shade, blur;
    if (!o.shadow) {
      return;
    }
    if (source) {
      shade = source.duplicate();
      shade.name = overlay.name + " Shadow";
      each(root(shade), "ADBE Vector Fill Color", function (p) {
        p.setValue([0, 0, 0, 1]);
      });
      each(root(shade), "ADBE Vector Fill Opacity", function (p) {
        p.setValue(40);
      });
      each(root(shade), "ADBE Vector Stroke Opacity", function (p) {
        p.setValue(0);
      });
    } else {
      shade = build(c, kind, o, overlay.name + " Shadow");
      addFill(shade.layer, shade.index, [0, 0, 0], 40);
      shade = shade.layer;
    }
    shade.moveAfter(below);
    blur = H.addEffect(shade, "ADBE Gaussian Blur 2", "Shadow Blur");
    blur.property(1).setValue(40);
    follow(shade, overlay, 18);
  }

  function glassFromKind(c, kind, o) {
    var name = fresh(c, (NAMES[kind] || "Shape") + " Glass");
    var overlay = build(c, kind, o, name);
    var matte = build(c, kind, o, name + " Matte");
    var lensLayer;
    glassSkin(overlay.layer, overlay.index, o);
    addFill(matte.layer, matte.index, [1, 1, 1], 100);
    matte.layer.moveAfter(overlay.layer);
    follow(matte.layer, overlay.layer, 0);
    lensLayer = lens(c, overlay.layer, matte.layer, o);
    shadowFor(c, kind, o, overlay.layer, lensLayer, null);
    overlay.layer.selected = true;
    return overlay.layer;
  }

  function glassFromLayer(c, layer, o) {
    var matte;
    if (twins(c, layer)) {
      layer.name = fresh(c, layer.name);
    }
    matte = layer.duplicate();
    matte.name = layer.name + " Matte";
    matte.moveAfter(layer);
    each(root(matte), "ADBE Vector Fill Opacity", function (p) {
      p.setValue(100);
    });
    follow(matte, layer, 0);
    shadowFor(c, null, o, layer, matte, o.shadow ? layer : null);
    each(root(layer), "ADBE Vector Fill Color", function (p) {
      p.setValue(H.color(o.tint || "#ffffff").concat(1));
    });
    each(root(layer), "ADBE Vector Fill Opacity", function (p) {
      p.setValue(number(o.tintAmount, 10, 0, 100));
    });
    each(root(layer), "ADBE Vector Stroke Color", function (p) {
      p.setValue([1, 1, 1, 1]);
    });
    lens(c, layer, matte, o);
    return layer;
  }

  H.define("shape.glass", "Liquid Glass", function (o) {
    var c = H.comp();
    var made = [];
    var selected, i;
    if (o.selected) {
      selected = H.list(c.selectedLayers);
      for (i = 0; i < selected.length; i++) {
        if (selected[i] instanceof ShapeLayer) {
          made.push(glassFromLayer(c, selected[i], o));
        }
      }
      if (!made.length) {
        throw new Error("Select one or more shape layers");
      }
      return "Liquid glass on " + H.count(made.length, "shape");
    }
    if (!NAMES[o.kind]) {
      throw new Error("Unknown shape: " + o.kind);
    }
    glassFromKind(c, o.kind, o);
    return NAMES[o.kind] + " glass added";
  });

  H.define("shape.add", "Add Shape", function (o) {
    var c = H.comp();
    var shape;
    if (!NAMES[o.kind]) {
      throw new Error("Unknown shape: " + o.kind);
    }
    shape = build(c, o.kind, o, fresh(c, NAMES[o.kind]));
    if (o.outline) {
      addStroke(shape.layer, shape.index, H.color(o.color), number(o.edge, 6, 0.5, 200), 100);
    } else {
      addFill(shape.layer, shape.index, H.color(o.color), 100);
    }
    return NAMES[o.kind] + " added";
  });
})();
