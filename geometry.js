(() => {
  'use strict';

  const positive = n => Number.isFinite(n) && n > 0;
  const isPoint = p => Number.isFinite(p?.x) && Number.isFinite(p?.y);
  const dot = (a, b) => a.x * b.x + a.y * b.y;
  const normal = v => ({ x: -v.y, y: v.x });
  const tolerance = (...values) => 64 * Number.EPSILON * Math.max(1, ...values.map(Math.abs));

  // A and B define the first edge. Only the perpendicular component of C
  // sets the depth, so a slightly off-axis third click still closes squarely.
  function rectangle(points) {
    if (!Array.isArray(points) || points.length !== 3 || !Array.from(points).every(isPoint)) {
      throw new TypeError('Choose three points on the plan.');
    }
    const [a, b, c] = points;
    const dx = b.x - a.x, dy = b.y - a.y;
    const w = Math.hypot(dx, dy);
    const eps = tolerance(a.x, a.y, b.x, b.y, c.x, c.y);
    if (!Number.isFinite(w) || w <= eps) {
      throw new RangeError('Choose two different ends of the first edge.');
    }
    const n = normal({ x: dx / w, y: dy / w });
    const depth = dot(n, { x: c.x - b.x, y: c.y - b.y });
    const h = Math.abs(depth);
    if (!Number.isFinite(h) || h <= eps) {
      throw new RangeError('Choose a third point away from the first edge.');
    }
    const across = p => ({ x: p.x + n.x * depth, y: p.y + n.y * depth });
    const corners = [{ x: a.x, y: a.y }, { x: b.x, y: b.y }, across(b), across(a)];
    return {
      x: a.x + dx / 2 + n.x * depth / 2,
      y: a.y + dy / 2 + n.y * depth / 2,
      w, h, angle: Math.atan2(dy, dx) * 180 / Math.PI, side: Math.sign(depth), corners
    };
  }

  // Normalize the proportions to fit the traced bank. Both courts and
  // spans use these same boundaries, including the exact final edge.
  function cuts(size, count, weights, description) {
    if (weights == null) weights = Array(count).fill(1);
    if (!Array.isArray(weights) || weights.length !== count || !Array.from(weights).every(positive)) {
      throw new RangeError('Enter one positive ' + description + '.');
    }
    const total = weights.reduce((sum, n) => sum + n, 0);
    const positions = [-size / 2];
    let offset = 0;
    for (let i = 0; i < count; i++) {
      offset += weights[i];
      const next = i === count - 1 ? size / 2 : size * (offset / total) - size / 2;
      if (!(next > positions[i])) throw new RangeError('Check the court proportions.');
      positions.push(next);
    }
    return positions;
  }

  function grid({ w, h, cols, rows, widths, depths }) {
    if (!positive(w) || !positive(h)) throw new RangeError('Check the bank dimensions.');
    if (![cols, rows].every(n => Number.isSafeInteger(n) && n > 0)) {
      throw new RangeError('Use whole numbers of courts across and down.');
    }
    return {
      xs: cuts(w, cols, widths, 'width per column'),
      ys: cuts(h, rows, depths, 'depth per row')
    };
  }

  function cells(bank) {
    const { xs, ys } = grid(bank);
    const result = [];
    for (let row = 0; row < bank.rows; row++) {
      for (let col = 0; col < bank.cols; col++) {
        result.push({
          x: xs[col], y: ys[row], w: xs[col + 1] - xs[col], h: ys[row + 1] - ys[row], col, row
        });
      }
    }
    return result;
  }

  // Build one set of grid lines per bank, splitting at every intersection.
  // Positions are in local drawing units. Only the reported lengths use feet.
  function spans(bank, feetPerUnit) {
    const { id, cols, rows } = bank;
    if (!id || !positive(feetPerUnit)) throw new RangeError('Check the bank and drawing scale.');
    const { xs, ys } = grid(bank);
    const result = [];
    for (const vertical of [false, true]) {
      for (let j = 0; j < (vertical ? rows : rows + 1); j++) {
        for (let i = 0; i < (vertical ? cols + 1 : cols); i++) {
          const len = (vertical ? ys[j + 1] - ys[j] : xs[i + 1] - xs[i]) * feetPerUnit;
          result.push({
            id: id + (vertical ? 'V' : 'H') + i + '-' + j, bank: id,
            outside: vertical ? i === 0 || i === cols : j === 0 || j === rows,
            vertical, len, x: xs[i], y: ys[j]
          });
        }
      }
    }
    return result;
  }

  // Two oriented rectangles intersect only when their projected intervals
  // overlap on both local axes of each rectangle. Touching is allowed.
  function overlaps(a, b) {
    function axes(bank) {
      const { w, h, angle } = bank;
      if (!isPoint(bank) || !positive(w) || !positive(h) || !Number.isFinite(angle)) {
        throw new RangeError('Check the bank location, dimensions and angle.');
      }
      const rad = angle * Math.PI / 180;
      const u = { x: Math.cos(rad), y: Math.sin(rad) };
      return [u, normal(u)];
    }
    const aa = axes(a), bb = axes(b);
    const delta = { x: b.x - a.x, y: b.y - a.y };
    const eps = tolerance(a.x, a.y, b.x, b.y, a.w, a.h, b.w, b.h);
    const radius = (bank, [u, v], axis) =>
      (bank.w * Math.abs(dot(u, axis)) + bank.h * Math.abs(dot(v, axis))) / 2;
    return [...aa, ...bb].every(axis =>
      Math.abs(dot(delta, axis)) < radius(a, aa, axis) + radius(b, bb, axis) - eps);
  }

  globalThis.LayoutGeometry = { rectangle, cells, spans, overlaps };
})();
