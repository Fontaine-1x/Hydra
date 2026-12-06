(function () {
  var H = Hydra;

  function position(layer, t) {
    var pos = H.transform(layer, "ADBE Position");
    if (pos.dimensionsSeparated) {
      return [
        H.transform(layer, "ADBE Position_0").valueAtTime(t, false),
        H.transform(layer, "ADBE Position_1").valueAtTime(t, false)
      ];
    }
    return pos.valueAtTime(t, false);
  }

  function shiftProp(prop, delta, t) {
    if (prop.numKeys === 0) {
      prop.setValue(H.offset(prop.valueAtTime(t, true), delta));
      return;
    }
    for (var k = 1; k <= prop.numKeys; k++) {
      prop.setValueAtKey(k, H.offset(prop.keyValue(k), delta));
    }
  }

  function move(layer, dx, dy, t) {
    var pos = H.transform(layer, "ADBE Position");
    if (pos.dimensionsSeparated) {
      shiftProp(H.transform(layer, "ADBE Position_0"), dx, t);
      shiftProp(H.transform(layer, "ADBE Position_1"), dy, t);
    } else {
      shiftProp(pos, [dx, dy], t);
    }
  }

  function box(layer, t) {
    var r = layer.sourceRectAtTime(t, false);
    var a = H.transform(layer, "ADBE Anchor Point").valueAtTime(t, false);
    var s = H.transform(layer, "ADBE Scale").valueAtTime(t, false);
    var p = position(layer, t);
    var x1 = p[0] + (r.left - a[0]) * s[0] / 100;
    var x2 = p[0] + (r.left + r.width - a[0]) * s[0] / 100;
    var y1 = p[1] + (r.top - a[1]) * s[1] / 100;
    var y2 = p[1] + (r.top + r.height - a[1]) * s[1] / 100;
    return {
      left: Math.min(x1, x2),
      right: Math.max(x1, x2),
      top: Math.min(y1, y2),
      bottom: Math.max(y1, y2)
    };
  }

  function union(layers, t) {
    var out = null;
    var b;
    for (var i = 0; i < layers.length; i++) {
      b = box(layers[i], t);
      if (!out) {
        out = b;
      } else {
        out = {
          left: Math.min(out.left, b.left),
          right: Math.max(out.right, b.right),
          top: Math.min(out.top, b.top),
          bottom: Math.max(out.bottom, b.bottom)
        };
      }
    }
    return out;
  }

  function setAnchor(layer, fx, fy, t) {
    var anchor = H.transform(layer, "ADBE Anchor Point");
    var r, old, next, dx, dy, s, angle, sx, sy;
    if (anchor.numKeys > 0 || (anchor.expressionEnabled && anchor.expression)) {
      return false;
    }
    r = layer.sourceRectAtTime(t, false);
    old = anchor.valueAtTime(t, true);
    next = old.slice();
    next[0] = r.left + r.width * fx;
    next[1] = r.top + r.height * fy;
    dx = next[0] - old[0];
    dy = next[1] - old[1];
    s = H.transform(layer, "ADBE Scale").valueAtTime(t, false);
    angle = H.transform(layer, "ADBE Rotate Z").valueAtTime(t, false) * Math.PI / 180;
    sx = dx * s[0] / 100;
    sy = dy * s[1] / 100;
    anchor.setValue(next);
    move(layer, sx * Math.cos(angle) - sy * Math.sin(angle), sx * Math.sin(angle) + sy * Math.cos(angle), t);
    return true;
  }

  function shiftLayer(layer, delta) {
    var locked = layer.locked;
    layer.locked = false;
    layer.startTime += delta;
    layer.locked = locked;
  }

  function shuffle(items) {
    var j, tmp;
    for (var i = items.length - 1; i > 0; i--) {
      j = Math.floor(Math.random() * (i + 1));
      tmp = items[i];
      items[i] = items[j];
      items[j] = tmp;
    }
    return items;
  }

  H.define("layout.anchor", "Move Anchor Point", function (o) {
    var c = H.comp();
    var layers = H.visual(H.selection(c));
    var moved = 0;
    for (var i = 0; i < layers.length; i++) {
      if (setAnchor(layers[i], Number(o.x), Number(o.y), c.time)) {
        moved++;
      }
    }
    if (!moved) {
      throw new Error("Anchor points with keyframes or expressions are left alone");
    }
    return "Anchor moved on " + H.count(moved, "layer");
  });

  H.define("layout.align", "Align Layers", function (o) {
    var c = H.comp();
    var layers = H.visual(H.selection(c));
    var t = c.time;
    var frame = o.to === "selection" && layers.length > 1
      ? union(layers, t)
      : { left: 0, top: 0, right: c.width, bottom: c.height };
    var b, dx, dy;
    for (var i = 0; i < layers.length; i++) {
      b = box(layers[i], t);
      dx = 0;
      dy = 0;
      switch (o.edge) {
        case "left":
          dx = frame.left - b.left;
          break;
        case "right":
          dx = frame.right - b.right;
          break;
        case "hcenter":
          dx = (frame.left + frame.right - b.left - b.right) / 2;
          break;
        case "top":
          dy = frame.top - b.top;
          break;
        case "bottom":
          dy = frame.bottom - b.bottom;
          break;
        case "vcenter":
          dy = (frame.top + frame.bottom - b.top - b.bottom) / 2;
          break;
        default:
          dx = (frame.left + frame.right - b.left - b.right) / 2;
          dy = (frame.top + frame.bottom - b.top - b.bottom) / 2;
      }
      move(layers[i], dx, dy, t);
    }
    return (o.label || "Aligned") + " · " + H.count(layers.length, "layer");
  });

  H.define("layout.distribute", "Distribute Layers", function (o) {
    var c = H.comp();
    var t = c.time;
    var vertical = o.axis === "y";
    var items = [];
    var layers = H.visual(H.selection(c, 3));
    var i, b, first, last, step;
    for (i = 0; i < layers.length; i++) {
      b = box(layers[i], t);
      items.push({ layer: layers[i], center: vertical ? (b.top + b.bottom) / 2 : (b.left + b.right) / 2 });
    }
    items.sort(function (a, z) {
      return a.center - z.center;
    });
    first = items[0].center;
    last = items[items.length - 1].center;
    step = (last - first) / (items.length - 1);
    for (i = 1; i < items.length - 1; i++) {
      if (vertical) {
        move(items[i].layer, 0, first + step * i - items[i].center, t);
      } else {
        move(items[i].layer, first + step * i - items[i].center, 0, t);
      }
    }
    return "Distributed " + H.count(items.length, "layer") + (vertical ? " vertically" : " horizontally");
  });

  H.define("layout.fit", "Fit to Comp", function (o) {
    var c = H.comp();
    var layers = H.visual(H.selection(c));
    var t = c.time;
    var done = 0;
    var i, layer, scale, r, factor, next, b;
    for (i = 0; i < layers.length; i++) {
      layer = layers[i];
      scale = H.transform(layer, "ADBE Scale");
      r = layer.sourceRectAtTime(t, false);
      if (scale.numKeys > 0 || !r.width || !r.height) {
        continue;
      }
      setAnchor(layer, 0.5, 0.5, t);
      factor = o.mode === "cover"
        ? Math.max(c.width / r.width, c.height / r.height)
        : Math.min(c.width / r.width, c.height / r.height);
      next = scale.value.slice();
      next[0] = factor * 100;
      next[1] = factor * 100;
      scale.setValue(next);
      b = box(layer, t);
      move(layer, (c.width - b.left - b.right) / 2, (c.height - b.top - b.bottom) / 2, t);
      done++;
    }
    if (!done) {
      throw new Error("Layers with scale keyframes are left alone");
    }
    return (o.mode === "cover" ? "Filled" : "Fit") + " " + H.count(done, "layer");
  });

  H.define("layout.null", "Null Control", function () {
    var c = H.comp();
    var layers = H.visual(H.selection(c));
    var b = union(layers, c.time);
    var middle = [(b.left + b.right) / 2, (b.top + b.bottom) / 2];
    var top = H.topSelected(c);
    var control = c.layers.addNull();
    var is3D = false;
    var i;
    control.name = "Control";
    control.label = 1;
    for (i = 0; i < layers.length; i++) {
      is3D = is3D || layers[i].threeDLayer;
    }
    control.threeDLayer = is3D;
    H.transform(control, "ADBE Position").setValue(is3D ? middle.concat(0) : middle);
    control.moveBefore(top);
    for (i = 0; i < layers.length; i++) {
      if (!layers[i].parent) {
        layers[i].parent = control;
      }
    }
    return "Null parented to " + H.count(layers.length, "layer");
  });

  H.define("layout.parent", "Parent to Top Layer", function () {
    var c = H.comp();
    var layers = H.byIndex(H.selection(c, 2));
    var top = layers[0];
    var n = 0;
    var node;
    for (var i = 1; i < layers.length; i++) {
      node = top;
      while (node && node !== layers[i]) {
        node = node.parent;
      }
      if (!node) {
        layers[i].parent = top;
        n++;
      }
    }
    return H.count(n, "layer") + " parented to " + top.name;
  });

  H.define("layout.split", "Split Layers", function () {
    var c = H.comp();
    var layers = H.selection(c);
    var t = c.time;
    var n = 0;
    var copy;
    for (var i = 0; i < layers.length; i++) {
      if (t <= layers[i].inPoint || t >= layers[i].outPoint) {
        continue;
      }
      copy = layers[i].duplicate();
      layers[i].outPoint = t;
      copy.inPoint = t;
      n++;
    }
    if (!n) {
      throw new Error("Move the playhead inside the selected layers");
    }
    return "Split " + H.count(n, "layer");
  });

  H.define("layout.trim", "Trim Layers", function (o) {
    var c = H.comp();
    var layers = H.selection(c);
    var start = o.edge === "work" ? c.workAreaStart : c.time;
    var end = o.edge === "work" ? c.workAreaStart + c.workAreaDuration : c.time;
    var layer;
    for (var i = 0; i < layers.length; i++) {
      layer = layers[i];
      if ((o.edge === "in" || o.edge === "work") && start > layer.inPoint && start < layer.outPoint) {
        layer.inPoint = start;
      }
      if ((o.edge === "out" || o.edge === "work") && end < layer.outPoint && end > layer.inPoint) {
        layer.outPoint = end;
      }
    }
    return "Trimmed " + H.count(layers.length, "layer");
  });

  H.define("layout.precompose", "Precompose Each", function () {
    var c = H.comp();
    var layers = H.selection(c);
    var indices = [];
    var i, layer;
    for (i = 0; i < layers.length; i++) {
      indices.push(layers[i].index);
    }
    indices.sort(function (a, b) {
      return b - a;
    });
    for (i = 0; i < indices.length; i++) {
      layer = c.layer(indices[i]);
      c.layers.precompose([indices[i]], layer.name + " Comp", true);
    }
    return "Precomposed " + H.count(indices.length, "layer");
  });

  H.define("layout.reverse", "Reverse Layer Order", function () {
    var c = H.comp();
    var layers = H.byIndex(H.selection(c, 2));
    for (var i = 1; i < layers.length; i++) {
      layers[i].moveBefore(layers[i - 1]);
    }
    return "Reversed " + H.count(layers.length, "layer");
  });

  H.define("layout.offset", "Offset Layers", function (o) {
    var c = H.comp();
    var layers = H.selection(c, 2);
    var step = H.frames(c, o.step);
    var base = Infinity;
    var i, target;
    if (o.order === "stack") {
      layers = H.byIndex(layers);
    } else if (o.order === "random") {
      layers = shuffle(layers);
    }
    for (i = 0; i < layers.length; i++) {
      base = Math.min(base, layers[i].inPoint);
    }
    for (i = 0; i < layers.length; i++) {
      if (o.mode === "chain") {
        target = i === 0 ? base : layers[i - 1].outPoint + step;
      } else {
        target = base + step * i;
      }
      shiftLayer(layers[i], target - layers[i].inPoint);
    }
    return (o.mode === "chain" ? "Chained " : "Staggered ") + H.count(layers.length, "layer");
  });

  H.define("layout.rename", "Rename Layers", function (o) {
    var c = H.comp();
    var layers = H.byIndex(H.selection(c));
    var width = String(layers.length).length;
    var name, number;
    for (var i = 0; i < layers.length; i++) {
      name = layers[i].name;
      if (o.find) {
        name = name.split(o.find).join(o.replace || "");
      }
      name = (o.prefix || "") + name;
      if (o.numbered) {
        number = String(i + 1);
        while (number.length < Math.max(2, width)) {
          number = "0" + number;
        }
        name += " " + number;
      }
      layers[i].name = name;
    }
    return "Renamed " + H.count(layers.length, "layer");
  });

  H.define("layout.create", "Create Layer", function (o) {
    var c = H.comp();
    var top = H.topSelected(c);
    var layer, rig;
    switch (o.kind) {
      case "adjustment":
        H.adjustment(c, "Adjustment", top);
        return "Adjustment layer added";
      case "solid":
        layer = H.solid(c, H.color(o.color), "Solid", top);
        return "Solid added";
      case "null":
        layer = c.layers.addNull();
        layer.name = "Null";
        if (top) {
          layer.moveBefore(top);
        }
        return "Null added";
      case "camera":
        rig = c.layers.addNull();
        rig.name = "Camera Control";
        rig.threeDLayer = true;
        rig.label = 14;
        H.transform(rig, "ADBE Position").setValue([c.width / 2, c.height / 2, 0]);
        layer = c.layers.addCamera("Camera", [c.width / 2, c.height / 2]);
        layer.parent = rig;
        return "Camera rig added";
      case "shape":
        layer = c.layers.addShape();
        layer.name = "Shape";
        if (top) {
          layer.moveBefore(top);
        }
        return "Shape layer added";
    }
    throw new Error("Unknown layer type");
  });

  function remap(layer) {
    var prop;
    if (!layer.canSetTimeRemapEnabled) {
      throw new Error(layer.name + " has no footage time to remap");
    }
    layer.timeRemapEnabled = true;
    prop = layer.property("ADBE Time Remapping");
    prop.expression = "";
    return prop;
  }

  H.define("layout.time", "Time Remap", function (o) {
    var c = H.comp();
    var layers = H.visual(H.selection(c));
    var t = c.time;
    var i, k, tr, value, values;
    for (i = 0; i < layers.length; i++) {
      tr = remap(layers[i]);
      if (o.mode === "freeze") {
        value = tr.valueAtTime(t, false);
        tr.setValueAtTime(t, value);
        for (k = tr.numKeys; k > 0; k--) {
          if (Math.abs(tr.keyTime(k) - t) > c.frameDuration / 2) {
            tr.removeKey(k);
          }
        }
      } else if (o.mode === "reverse") {
        values = [];
        for (k = 1; k <= tr.numKeys; k++) {
          values.push(tr.keyValue(k));
        }
        for (k = 1; k <= tr.numKeys; k++) {
          tr.setValueAtKey(k, values[values.length - k]);
        }
      } else {
        tr.expression = "loopOut(\"cycle\")";
        if (layers[i].outPoint < c.duration) {
          layers[i].outPoint = c.duration;
        }
      }
    }
    return (o.label || o.mode) + " · " + H.count(layers.length, "layer");
  });

  H.define("comp.trim", "Trim Comp to Work Area", function () {
    var c = H.comp();
    var start = c.workAreaStart;
    var length = c.workAreaDuration;
    for (var i = 1; i <= c.numLayers; i++) {
      shiftLayer(c.layer(i), -start);
    }
    c.duration = length;
    c.workAreaStart = 0;
    c.workAreaDuration = length;
    c.time = 0;
    return "Comp trimmed to " + Math.round(length / c.frameDuration) + " frames";
  });
})();
