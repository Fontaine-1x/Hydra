const CURVES = (() => {
  const families = [['Sine', 40], ['Quad', 55], ['Cubic', 68], ['Quart', 80], ['Circ', 74], ['Expo', 94]];
  const fast = (strength) => Math.max(1, Math.round((100 - strength) / 2.5));
  return [
    {
      group: 'Essentials',
      items: [
        ['Linear', 'linear'],
        ['Easy Ease', [33, 33]],
        ['Soft', [50, 50]],
        ['Smooth', [66, 66]],
        ['Firm', [85, 85]],
        ['Snap', [4, 96]]
      ]
    },
    { group: 'Ease Out', items: families.map(([name, s]) => [`${name} Out`, [fast(s), s]]) },
    { group: 'Ease In', items: families.map(([name, s]) => [`${name} In`, [s, fast(s)]]) },
    { group: 'Ease In-Out', items: families.map(([name, s]) => [`${name} In-Out`, [s, s]]) },
    {
      group: 'Overshoot',
      items: [
        ['Back Out', [34, 36, 156, 100]],
        ['Back In', [36, 34, 0, -56]],
        ['Back In-Out', [68, 68, -60, 160]],
        ['Soft Back', [30, 40, 125, 100]],
        ['Punch', [18, 60, 190, 100]],
        ['Anticipate', [60, 20, -30, 100]]
      ]
    }
  ];
})();

const CATALOG = [
  {
    group: 'Blur',
    items: [
      ['Gaussian Blur', 'ADBE Gaussian Blur 2'],
      ['Directional Blur', 'ADBE Motion Blur'],
      ['Radial Blur', 'ADBE Radial Blur'],
      ['Camera Lens Blur', 'ADBE Camera Lens Blur'],
      ['Radial Fast Blur', 'CC Radial Fast Blur'],
      ['Sharpen', 'ADBE Sharpen']
    ]
  },
  {
    group: 'Color',
    items: [
      ['Lumetri Color', 'ADBE Lumetri'],
      ['Curves', 'ADBE CurvesCustom'],
      ['Levels', 'ADBE Easy Levels2'],
      ['Hue/Saturation', 'ADBE HUE SATURATION'],
      ['Exposure', 'ADBE Exposure2'],
      ['Tint', 'ADBE Tint'],
      ['Tritone', 'ADBE Tritone'],
      ['Fill', 'ADBE Fill'],
      ['Invert', 'ADBE Invert']
    ]
  },
  {
    group: 'Stylize',
    items: [
      ['Glow', 'ADBE Glo2'],
      ['Drop Shadow', 'ADBE Drop Shadow'],
      ['Mosaic', 'ADBE Mosaic'],
      ['Posterize', 'ADBE Posterize'],
      ['Find Edges', 'ADBE Find Edges'],
      ['Motion Tile', 'ADBE Tile'],
      ['Echo', 'ADBE Echo'],
      ['Posterize Time', 'ADBE Posterize Time']
    ]
  },
  {
    group: 'Distort',
    items: [
      ['Transform', 'ADBE Geometry2'],
      ['Turbulent Displace', 'ADBE Turbulent Displace'],
      ['Wave Warp', 'ADBE Wave Warp'],
      ['Displacement Map', 'ADBE Displacement Map'],
      ['Bulge', 'ADBE Bulge'],
      ['Mirror', 'ADBE Mirror']
    ]
  },
  {
    group: 'Generate',
    items: [
      ['Fractal Noise', 'ADBE Fractal Noise'],
      ['Gradient Ramp', 'ADBE Ramp'],
      ['4-Color Gradient', 'ADBE 4ColorGradient'],
      ['Light Rays', 'CC Light Rays'],
      ['Noise', 'ADBE Noise']
    ]
  },
  {
    group: 'Controls',
    layerOnly: true,
    items: [
      ['Slider Control', 'ADBE Slider Control'],
      ['Point Control', 'ADBE Point Control'],
      ['Angle Control', 'ADBE Angle Control'],
      ['Color Control', 'ADBE Color Control'],
      ['Checkbox Control', 'ADBE Checkbox Control'],
      ['Layer Control', 'ADBE Layer Control']
    ]
  }
];
