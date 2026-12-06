(function () {
  var H = Hydra;
  var FALLBACK = {
    wiggle: "ADBE Position",
    spin: "ADBE Rotate Z",
    pulse: "ADBE Scale",
    pendulum: "ADBE Rotate Z",
    squash: "ADBE Scale",
    flicker: "ADBE Opacity",
    orbit: "ADBE Position",
    "float": "ADBE Position",
    follow: "ADBE Position"
  };
  var LINK = {
    "ADBE Position": "position",
    "ADBE Anchor Point": "anchorPoint",
    "ADBE Scale": "scale",
    "ADBE Rotate Z": "rotation",
    "ADBE Opacity": "opacity"
  };
  var KEYED = { loop: true, inertia: true };

  var RIGS = {
    wiggle: {
      params: [["freq", "Frequency"], ["amount", "Amount"]],
      code: function (p) {
        return "wiggle(" + p.freq + ", " + p.amount + ")";
      }
    },
    loop: {
      params: [],
      code: function (p, o) {
        var type = H.quote(o.loop || "cycle");
        return o.both ? "loopIn(" + type + ") + loopOut(" + type + ") - value" : "loopOut(" + type + ")";
      }
    },
    inertia: {
      params: [["amount", "Bounce"], ["freq", "Bounce Frequency"], ["decay", "Bounce Decay"]],
      code: function (p) {
        return [
          "var amp = " + p.amount + " / 100;",
          "var freq = " + p.freq + ";",
          "var decay = " + p.decay + ";",
          "var n = numKeys > 0 ? nearestKey(time).index : 0;",
          "if (n > 0 && key(n).time > time) n--;",
          "if (n === 0) {",
          "    value;",
          "} else {",
          "    var t = time - key(n).time;",
          "    var v = velocityAtTime(key(n).time - thisComp.frameDuration / 10);",
          "    value + v * amp * Math.sin(freq * t * Math.PI * 2) / Math.exp(decay * t);",
          "}"
        ].join("\n");
      }
    },
    spin: {
      params: [["speed", "Spin Speed"]],
      code: function (p) {
        return "value + (time - inPoint) * " + p.speed;
      }
    },
    pulse: {
      params: [["amount", "Pulse"], ["freq", "Pulse Rate"]],
      code: function (p) {
        return "value * (1 + " + p.amount + " / 100 * Math.sin(time * " + p.freq + " * Math.PI * 2))";
      }
    },
    pendulum: {
      params: [["amount", "Swing"], ["freq", "Swing Rate"], ["decay", "Swing Decay"]],
      code: function (p) {
        return [
          "var t = time - inPoint;",
          "value + " + p.amount + " * Math.sin(t * " + p.freq + " * Math.PI * 2) / Math.exp(" + p.decay + " * t)"
        ].join("\n");
      }
    },
    squash: {
      params: [["amount", "Squash"], ["freq", "Squash Rate"], ["decay", "Squash Decay"]],
      code: function (p) {
        return [
          "var t = time - inPoint;",
          "var s = " + p.amount + " / 100 * Math.sin(t * " + p.freq + " * Math.PI * 2)" +
            " / Math.exp(" + p.decay + " * t);",
          "var x = value[0] * (1 + s);",
          "var y = value[1] * (1 - s);",
          "value.length > 2 ? [x, y, value[2]] : [x, y]"
        ].join("\n");
      }
    },
    orbit: {
      params: [["radius", "Orbit Radius"], ["speed", "Orbit Speed"]],
      code: function (p) {
        return [
          "var a = (time - inPoint) * " + p.speed + " * Math.PI * 2;",
          "add(value, [Math.cos(a) * " + p.radius + ", Math.sin(a) * " + p.radius + "])"
        ].join("\n");
      }
    },
    "float": {
      params: [["amount", "Float Height"], ["freq", "Float Rate"]],
      code: function (p) {
        return "add(value, [0, Math.sin((time - inPoint) * " + p.freq + " * Math.PI * 2) * " + p.amount + "])";
      }
    },
    follow: {
      params: [["delay", "Follow Delay"]],
      code: function (p, o, ref) {
        var name = LINK[ref.match];
        if (!name) {
          throw new Error("Follow works on transform properties");
        }
        return [
          "var leader = thisComp.layer(index - 1);",
          "leader.transform." + name + ".valueAtTime(time - " + p.delay + " * thisComp.frameDuration)"
        ].join("\n");
      }
    },
    flicker: {
      params: [["rate", "Flicker Rate"], ["floor", "Flicker Floor"]],
      code: function (p) {
        return [
          "posterizeTime(" + p.rate + ");",
          "random() < 0.3 ? value * " + p.floor + " / 100 : value"
        ].join("\n");
      }
    }
  };

  function expressionProps(group, out) {
    var prop;
    for (var i = 1; i <= group.numProperties; i++) {
      prop = group.property(i);
      if (prop.propertyType === PropertyType.PROPERTY) {
        if (prop.canSetExpression && prop.expression !== "") {
          out.push(prop);
        }
      } else {
        expressionProps(prop, out);
      }
    }
    return out;
  }

  function selectedProps(c, test) {
    var picked = [];
    var props = c.selectedProperties;
    for (var i = 0; i < props.length; i++) {
      if (props[i].propertyType === PropertyType.PROPERTY && props[i].canSetExpression && test(props[i])) {
        picked.push(props[i]);
      }
    }
    return picked;
  }

  function fallback(layer, match) {
    var prop = H.transform(layer, match);
    if (match === "ADBE Position" && prop.dimensionsSeparated) {
      return [H.transform(layer, "ADBE Position_0"), H.transform(layer, "ADBE Position_1")];
    }
    return [prop];
  }

  function targets(c, kind) {
    var picked = selectedProps(c, function () {
      return true;
    });
    var layers, group, prop, i, j;
    if (picked.length) {
      return picked;
    }
    layers = H.visual(H.selection(c));
    for (i = 0; i < layers.length; i++) {
      if (KEYED[kind]) {
        group = layers[i].property("ADBE Transform Group");
        for (j = 1; j <= group.numProperties; j++) {
          prop = group.property(j);
          if (prop.canSetExpression && prop.numKeys > 1) {
            picked.push(prop);
          }
        }
      } else {
        picked = picked.concat(fallback(layers[i], FALLBACK[kind]));
      }
    }
    if (!picked.length) {
      throw new Error("Needs a property with at least two keyframes");
    }
    return picked;
  }

  function withExpressions(c) {
    var picked = selectedProps(c, function (p) {
      return p.expression !== "";
    });
    var layers;
    if (picked.length) {
      return picked;
    }
    layers = H.selection(c);
    for (var i = 0; i < layers.length; i++) {
      expressionProps(layers[i], picked);
    }
    if (!picked.length) {
      throw new Error("No expressions found on the selection");
    }
    return picked;
  }

  function reference(prop) {
    var depth = prop.propertyDepth;
    var path = [];
    var node = prop;
    for (var i = 0; i < depth; i++) {
      path.unshift(node.propertyIndex);
      node = node.parentProperty;
    }
    return { layer: prop.propertyGroup(depth), path: path, name: prop.name, match: prop.matchName };
  }

  function resolve(ref) {
    var node = ref.layer;
    for (var i = 0; i < ref.path.length; i++) {
      node = node.property(ref.path[i]);
    }
    return node;
  }

  function control(ref, label, value) {
    var fx = H.addEffect(ref.layer, "ADBE Slider Control", ref.name + " " + label);
    fx.property(1).setValue(value);
    return "effect(" + H.quote(fx.name) + ")(1)";
  }

  H.define("rig.apply", "Apply Expression", function (o) {
    var c = H.comp();
    var rig = RIGS[o.kind];
    var refs = [];
    var props, values, key, i, j;
    if (!rig) {
      throw new Error("Unknown rig: " + o.kind);
    }
    props = targets(c, o.kind);
    for (i = 0; i < props.length; i++) {
      refs.push(reference(props[i]));
    }
    for (i = 0; i < refs.length; i++) {
      values = {};
      for (j = 0; j < rig.params.length; j++) {
        key = rig.params[j][0];
        values[key] = o.controls
          ? control(refs[i], rig.params[j][1], Number(o[key]) || 0)
          : String(Number(o[key]) || 0);
      }
      resolve(refs[i]).expression = rig.code(values, o, refs[i]);
    }
    return (o.label || o.kind) + " → " + H.count(refs.length, "property", "properties");
  });

  H.define("rig.bake", "Bake Expressions", function () {
    var c = H.comp();
    var props = withExpressions(c);
    var prop, layer, first, last, stamps, values, f, k;
    for (var i = 0; i < props.length; i++) {
      prop = props[i];
      layer = prop.propertyGroup(prop.propertyDepth);
      first = Math.round(Math.max(0, layer.inPoint) / c.frameDuration);
      last = Math.round(Math.min(c.duration, layer.outPoint) / c.frameDuration);
      stamps = [];
      values = [];
      for (f = first; f <= last && stamps.length < 10000; f++) {
        stamps.push(f * c.frameDuration);
        values.push(prop.valueAtTime(f * c.frameDuration, false));
      }
      prop.expression = "";
      for (k = prop.numKeys; k > 0; k--) {
        prop.removeKey(k);
      }
      prop.setValuesAtTimes(stamps, values);
    }
    return "Baked " + H.count(props.length, "property", "properties");
  });

  H.define("rig.toggle", "Toggle Expressions", function () {
    var c = H.comp();
    var props = withExpressions(c);
    var state = !props[0].expressionEnabled;
    for (var i = 0; i < props.length; i++) {
      props[i].expressionEnabled = state;
    }
    return "Expressions " + (state ? "enabled" : "disabled") + " · " + H.count(props.length, "property", "properties");
  });

  H.define("rig.remove", "Remove Expressions", function () {
    var c = H.comp();
    var props = withExpressions(c);
    for (var i = 0; i < props.length; i++) {
      props[i].expression = "";
    }
    return "Removed " + H.count(props.length, "expression");
  });
})();
