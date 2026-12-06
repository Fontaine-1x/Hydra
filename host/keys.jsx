(function () {
  var H = Hydra;
  var KIT = KeyframeInterpolationType;
  var TRANSFORM = {
    anchor: "ADBE Anchor Point",
    position: "ADBE Position",
    scale: "ADBE Scale",
    rotation: "ADBE Rotate Z",
    opacity: "ADBE Opacity"
  };

  function selectedKeys(c) {
    var props = c.selectedProperties;
    var sets = [];
    var prop, keys;
    for (var i = 0; i < props.length; i++) {
      prop = props[i];
      if (prop.propertyType !== PropertyType.PROPERTY || !prop.numKeys) {
        continue;
      }
      keys = prop.selectedKeys;
      if (keys && keys.length) {
        sets.push({ prop: prop, keys: H.list(keys) });
      }
    }
    if (!sets.length) {
      throw new Error("Select some keyframes first");
    }
    return sets;
  }

  function eachKey(sets, fn) {
    var total = 0;
    for (var i = 0; i < sets.length; i++) {
      for (var j = 0; j < sets[i].keys.length; j++) {
        try {
          fn(sets[i].prop, sets[i].keys[j]);
          total++;
        } catch (e) {}
      }
    }
    if (!total) {
      throw new Error("These keyframes can't be changed that way");
    }
    return total;
  }

  function bounds(sets) {
    var min = Infinity;
    var max = -Infinity;
    var t;
    for (var i = 0; i < sets.length; i++) {
      for (var j = 0; j < sets[i].keys.length; j++) {
        t = sets[i].prop.keyTime(sets[i].keys[j]);
        min = Math.min(min, t);
        max = Math.max(max, t);
      }
    }
    return { min: min, max: max };
  }

  function snapshot(prop, k) {
    var s = {
      time: prop.keyTime(k),
      value: prop.keyValue(k),
      inType: prop.keyInInterpolationType(k),
      outType: prop.keyOutInterpolationType(k)
    };
    try {
      s.inEase = prop.keyInTemporalEase(k);
      s.outEase = prop.keyOutTemporalEase(k);
      s.continuous = prop.keyTemporalContinuous(k);
      s.autoBezier = prop.keyTemporalAutoBezier(k);
    } catch (e) {}
    if (prop.isSpatial) {
      s.inTangent = prop.keyInSpatialTangent(k);
      s.outTangent = prop.keyOutSpatialTangent(k);
      s.spatialContinuous = prop.keySpatialContinuous(k);
      s.spatialAuto = prop.keySpatialAutoBezier(k);
      s.roving = prop.keyRoving(k);
    }
    return s;
  }

  function restore(prop, s, time, flip) {
    var k;
    prop.setValueAtTime(time, s.value);
    k = prop.nearestKeyIndex(time);
    try {
      prop.setInterpolationTypeAtKey(k, flip ? s.outType : s.inType, flip ? s.inType : s.outType);
    } catch (e) {}
    if (s.inEase) {
      try {
        prop.setTemporalContinuousAtKey(k, s.continuous);
        prop.setTemporalAutoBezierAtKey(k, s.autoBezier);
        if (!s.autoBezier) {
          prop.setTemporalEaseAtKey(k, flip ? s.outEase : s.inEase, flip ? s.inEase : s.outEase);
        }
      } catch (e) {}
    }
    if (s.inTangent) {
      try {
        prop.setSpatialContinuousAtKey(k, s.spatialContinuous);
        prop.setSpatialAutoBezierAtKey(k, s.spatialAuto);
        prop.setSpatialTangentsAtKey(k, flip ? s.outTangent : s.inTangent, flip ? s.inTangent : s.outTangent);
      } catch (e) {}
      try {
        prop.setRovingAtKey(k, s.roving);
      } catch (e) {}
    }
  }

  function retime(prop, keys, map, flip) {
    var snaps = [];
    var order = keys.slice().sort(function (a, b) {
      return b - a;
    });
    var i;
    for (i = 0; i < keys.length; i++) {
      snaps.push(snapshot(prop, keys[i]));
    }
    for (i = 0; i < order.length; i++) {
      prop.removeKey(order[i]);
    }
    for (i = 0; i < snaps.length; i++) {
      restore(prop, snaps[i], map(snaps[i].time), flip);
    }
    return snaps.length;
  }

  function retimeAll(sets, map, flip) {
    var total = 0;
    for (var i = 0; i < sets.length; i++) {
      total += retime(sets[i].prop, sets[i].keys, map, flip);
    }
    return total;
  }

  function snap(c, t) {
    return Math.round(t / c.frameDuration) * c.frameDuration;
  }

  H.define("keys.ease", "Ease Keyframes", function (o) {
    var c = H.comp();
    var linear = o.ease === "linear";
    var ease = H.curve(o);
    var into = o.side === "out" ? null : ease.into;
    var out = o.side === "in" ? null : ease.out;
    var n = eachKey(selectedKeys(c), function (prop, k) {
      if (linear) {
        prop.setInterpolationTypeAtKey(k, KIT.LINEAR, KIT.LINEAR);
      } else {
        H.liftKey(prop, k, ease, into, out);
      }
    });
    return "Eased " + H.count(n, "keyframe");
  });

  H.define("keys.interp", "Keyframe Interpolation", function (o) {
    var c = H.comp();
    var n = eachKey(selectedKeys(c), function (prop, k) {
      switch (o.type) {
        case "linear":
          prop.setInterpolationTypeAtKey(k, KIT.LINEAR, KIT.LINEAR);
          break;
        case "hold":
          prop.setInterpolationTypeAtKey(k, prop.keyInInterpolationType(k), KIT.HOLD);
          break;
        case "auto":
          prop.setInterpolationTypeAtKey(k, KIT.BEZIER, KIT.BEZIER);
          prop.setTemporalContinuousAtKey(k, true);
          prop.setTemporalAutoBezierAtKey(k, true);
          break;
        case "rove":
          if (!prop.isSpatial || k === 1 || k === prop.numKeys) {
            throw new Error("skip");
          }
          prop.setRovingAtKey(k, true);
          break;
      }
    });
    return (o.label || o.type) + " · " + H.count(n, "keyframe");
  });

  H.define("keys.nudge", "Nudge Keyframes", function (o) {
    var c = H.comp();
    var shift = H.frames(c, o.step) * (o.sign < 0 ? -1 : 1);
    var n = retimeAll(selectedKeys(c), function (t) {
      return t + shift;
    });
    return "Moved " + H.count(n, "keyframe") + " " + (shift < 0 ? "back" : "forward");
  });

  H.define("keys.playhead", "Keys to Playhead", function () {
    var c = H.comp();
    var sets = selectedKeys(c);
    var start = bounds(sets).min;
    var n = retimeAll(sets, function (t) {
      return t - start + c.time;
    });
    return H.count(n, "keyframe") + " moved to playhead";
  });

  H.define("keys.reverse", "Reverse Keyframes", function () {
    var c = H.comp();
    var sets = selectedKeys(c);
    var range = bounds(sets);
    var n = retimeAll(sets, function (t) {
      return range.min + range.max - t;
    }, true);
    return "Reversed " + H.count(n, "keyframe");
  });

  H.define("keys.stretch", "Stretch Keyframes", function (o) {
    var c = H.comp();
    var sets = selectedKeys(c);
    var start = bounds(sets).min;
    var factor = Math.max(1, Number(o.percent) || 100) / 100;
    var n = retimeAll(sets, function (t) {
      return snap(c, start + (t - start) * factor);
    });
    return "Stretched " + H.count(n, "keyframe") + " to " + Math.round(factor * 100) + "%";
  });

  H.define("keys.stagger", "Stagger Keyframes", function (o) {
    var c = H.comp();
    var sets = selectedKeys(c);
    var step = H.frames(c, o.step);
    var order = [];
    var seen = {};
    var i, layer, shift;
    for (i = 0; i < sets.length; i++) {
      layer = sets[i].prop.propertyGroup(sets[i].prop.propertyDepth);
      sets[i].layer = layer.index;
      if (!seen[layer.index]) {
        seen[layer.index] = true;
        order.push(layer.index);
      }
    }
    order.sort(function (a, b) {
      return a - b;
    });
    for (i = 0; i < sets.length; i++) {
      for (var j = 0; j < order.length; j++) {
        if (order[j] === sets[i].layer) {
          shift = step * j;
        }
      }
      retime(sets[i].prop, sets[i].keys, function (t) {
        return t + shift;
      });
    }
    return "Staggered " + H.count(order.length, "layer") + " by " + o.step + "f";
  });

  H.define("keys.shape", "Motion Curve", function (o) {
    var c = H.comp();
    var sets = selectedKeys(c);
    var profile = H.profiles[o.shape];
    var strength = (Number(o.strength) || 100) / 100;
    var done = 0;
    var i, j, k, prop, keys, first, last, t0, t1, v0, v1, f, stamps, values, sharp;
    if (!profile) {
      throw new Error("Unknown motion curve: " + o.shape);
    }
    for (i = 0; i < sets.length; i++) {
      prop = sets[i].prop;
      keys = sets[i].keys.sort(function (a, b) {
        return a - b;
      });
      if (keys.length < 2) {
        continue;
      }
      first = keys[0];
      last = keys[keys.length - 1];
      v0 = prop.keyValue(first);
      v1 = prop.keyValue(last);
      if (typeof v0 !== "number" && !(v0 instanceof Array)) {
        continue;
      }
      t0 = prop.keyTime(first);
      t1 = prop.keyTime(last);
      for (k = last - 1; k > first; k--) {
        prop.removeKey(k);
      }
      stamps = [];
      values = [];
      sharp = [];
      for (j = 0; j < profile.length; j++) {
        f = profile[j][1];
        if (j > 0 && j < profile.length - 1) {
          f = f > 1 ? 1 + (f - 1) * strength : f * strength;
        }
        stamps.push(t0 + (t1 - t0) * profile[j][0]);
        values.push(H.mix(v1, v0, f));
        sharp.push(Boolean(profile[j][2]));
      }
      H.shapeTrack(prop, stamps, values, sharp);
      done++;
    }
    if (!done) {
      throw new Error("Select two or more keyframes on a property");
    }
    return (o.label || o.shape) + " · " + H.count(done, "property", "properties");
  });

  H.define("keys.add", "Add Keyframes", function (o) {
    var c = H.comp();
    var layers = H.visual(H.selection(c));
    var names = o.prop === "all" ? ["position", "scale", "rotation", "opacity"] : [o.prop];
    var t = c.time;
    var n = 0;
    var i, j, prop;
    function key(p) {
      p.setValueAtTime(t, p.valueAtTime(t, true));
      n++;
    }
    for (i = 0; i < layers.length; i++) {
      for (j = 0; j < names.length; j++) {
        prop = H.transform(layers[i], TRANSFORM[names[j]]);
        if (names[j] === "position" && prop.dimensionsSeparated) {
          key(H.transform(layers[i], "ADBE Position_0"));
          key(H.transform(layers[i], "ADBE Position_1"));
          if (layers[i].threeDLayer) {
            key(H.transform(layers[i], "ADBE Position_2"));
          }
        } else {
          key(prop);
        }
      }
    }
    return "Added " + H.count(n, "keyframe");
  });
})();
