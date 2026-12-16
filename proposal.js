(() => {
  'use strict';
  const EPS = 1e-4;
  const distance = (a, b) => Math.hypot(b.x - a.x, b.y - a.y);
  const positive = n => Number.isFinite(n) && n > 0;
  const near = (a, b) => distance(a, b) < EPS;
  const same = (a, b, f) => near(a, f.a) && near(b, f.b) || near(b, f.a) && near(a, f.b);
  const prefix = { fence: 'F', door: 'D', canopy: 'S', light: 'L' };

  // A new post may meet a continuous manual run, but not in its doorway.
  function inOpening(point, fence, center, halfWidth) {
    const { a, b } = fence;
    const length = distance(a, b);
    const dx = (b.x - a.x) / length, dy = (b.y - a.y) / length;
    const x = point.x - a.x, y = point.y - a.y;
    return Math.abs(y * dx - x * dy) < EPS && Math.abs(x * dx + y * dy - center) < halfWidth;
  }

  // Use the court's own axes for left, right, top and bottom, even on a rotated plan.
  function frame(bank) {
    const angle = bank.angle * Math.PI / 180;
    const c = Math.cos(angle), s = Math.sin(angle);
    const x = bank.w / 2, y = bank.h / 2;
    const at = (u, v) => ({ x: bank.x + u * c - v * s, y: bank.y + u * s + v * c });
    const local = p => ({
      x: (p.x - bank.x) * c + (p.y - bank.y) * s,
      y: (p.y - bank.y) * c - (p.x - bank.x) * s
    });
    const gap = p => {
      const q = local(p);
      return Math.max(Math.abs(q.x) - x, Math.abs(q.y) - y);
    };
    return { bank, x, y, at, local, gap, corners: [at(-x,-y), at(x,-y), at(x,y), at(-x,y)] };
  }

  // Project the other segment onto the proposed fence. Shared endpoints are
  // allowed. Partial coverage cannot be replaced without splitting a run.
  function conflict(a, b, f) {
    const len = distance(a, b);
    const dx = (b.x - a.x) / len, dy = (b.y - a.y) / len;
    const off = p => (p.y - a.y) * dx - (p.x - a.x) * dy;
    const along = p => (p.x - a.x) * dx + (p.y - a.y) * dy;
    const u = off(f.a), v = off(f.b), l = along(f.a), r = along(f.b);
    if (Math.max(Math.abs(u), Math.abs(v)) < EPS) {
      return Math.min(len, Math.max(l, r)) - Math.max(0, Math.min(l, r)) > EPS;
    }
    if (Math.min(u, v) >= -EPS || Math.max(u, v) <= EPS) return false;
    const cross = l + (r - l) * u / (u - v);
    return cross > EPS && cross < len - EPS;
  }

  // Clip a roof to the proposed footprint. Touching at a shared edge alone
  // does not cover any of this court group.
  function covers(box, points) {
    let polygon = points.map(box.local);
    for (const axis of ['x', 'y']) for (const sign of [-1, 1]) {
      if (!polygon.length) return false;
      const next = [];
      let a = polygon.at(-1);
      for (const b of polygon) {
        const u = box[axis] - sign * a[axis], v = box[axis] - sign * b[axis];
        if ((u < 0) !== (v < 0)) {
          const t = u / (u - v);
          next.push({ x: a.x + t * (b.x - a.x), y: a.y + t * (b.y - a.y) });
        }
        if (v >= 0) next.push(b);
        a = b;
      }
      polygon = next;
    }
    let sum = 0;
    polygon.forEach((p, i) => {
      const q = polygon.at(i - 1);
      sum += p.x * q.y - p.y * q.x;
    });
    return Math.abs(sum) > EPS;
  }

  function proposeDetails(project, banks, spec = {}) {
    const items = structuredClone(project.items);
    const ofType = t => items.filter(i => i.type === t);
    const warnings = new Set();
    const warn = message => warnings.add(message);
    const scale = project.scale;
    const fences = ofType('fence'), roofs = ofType('canopy'), doors = ofType('door');
    let serial = project.serial || 1, added = 0, changed = 0;
    for (const item of items) serial = Math.max(serial, Number(item.id.slice(1)) + 1);
    function add(type, owner, props) {
      if (items.length >= 10000 || serial >= 99999999) throw Error('This plan is too large. Work with fewer court groups.');
      const item = { type, id: prefix[type] + serial++, owner, ...props };
      items.push(item);
      added++;
      return item;
    }

    const all = ofType('court').map(frame);
    const openings = doors.flatMap(door => {
      const fence = fences.find(f => f.id === door.parent);
      if (!fence) return [];
      const center = scale ? door.offset / scale : door.offset * distance(fence.a, fence.b);
      const half = scale ? door.width / (2 * scale) - EPS : EPS;
      return [point => inOpening(point, fence, center, half)];
    });
    const target = new Set(banks.map(b => b.id));
    const boxes = banks.filter(b => {
      if (!all.some(x => x.bank.id === b.id)) {
        warn(b.id + ' is missing from this plan.');
        return false;
      }
      if (all.some(x => x.bank.id !== b.id && LayoutGeometry.overlaps(x.bank, b))) {
        warn(b.id + ' overlaps another court group. Separate the groups first.');
        return false;
      }
      return true;
    }).map(frame);
    if (!banks.length) warn('Place a court group first.');

    for (const { bank, at } of boxes) {
      if (!spec.perimeter && !spec.dividers) break;
      if (spec.dividers && bank.rows * bank.cols === 1) warn(bank.id + ' has one court and no shared dividers.');
      for (const run of LayoutGeometry.spans(bank, 1)) {
        const style = run.outside ? spec.perimeter : spec.dividers;
        if (!style) continue;
        let { material, height } = style;
        const a = at(run.x, run.y);
        const b = at(run.x + (run.vertical ? 0 : run.len), run.y + (run.vertical ? run.len : 0));
        const current = fences.find(f => same(a, b, f));
        if (current) {
          if (style.keepHeight) height = current.height;
          if (style.keepMaterial) material = current.material;
          if (current.material === material && current.height === height) continue;
          if (material !== 'PickleGlass' && roofs.some(r => r.parent === current.id)) {
            warn(current.id + ' supports an integrated canopy. Reassign the canopy before changing the glass.');
            continue;
          }
          // Keep the direction, ID, role, notes and attached doors.
          Object.assign(current, { material, height });
          changed++;
        } else if (openings.some(blocked => blocked(a) || blocked(b))) {
          warn(bank.id + ' has a proposed post inside a door. Check the skipped spans.');
        } else if (run.len < EPS || fences.some(f => conflict(a, b, f))) {
          warn(bank.id + ' has runs that overlap or cross a fence. Check the skipped spans.');
        } else {
          const role = run.outside ? 'Perimeter' : 'Divider';
          fences.push(add('fence', bank.id, { a, b, material, height, role }));
        }
      }
    }

    function addDoor(box, request) {
      const { bank, x, y, local } = box;
      const { width, offset, from, side } = request;
      const feet = scale || bank.widths?.reduce((a, b) => a + b, 0) / bank.w;
      if (!positive(feet)) return warn('Set the scale or enter the court widths to locate the door.');
      if (!positive(width) || !Number.isFinite(offset) || offset < width / 2 || offset + width / 2 > bank.w * feet + EPS) {
        return warn('The opening must fit inside the edge. Check door width and center offset.');
      }
      const center = from === 'right' ? x - offset / feet : -x + offset / feet;
      const line = side === 'bottom' ? y : -y;
      for (const f of fences) {
        const a = local(f.a), b = local(f.b);
        if (Math.abs(a.y - line) > EPS || Math.abs(b.y - line) > EPS) continue;
        const length = distance(f.a, f.b) * feet;
        const along = (center - a.x) * Math.sign(b.x - a.x) * feet;
        if (along < width / 2 - 1e-6 || along + width / 2 > length + 1e-6) continue;
        const blocked = point => inOpening(point, f, along / feet, width / (2 * feet) - EPS);
        if (fences.some(other => other !== f && (blocked(other.a) || blocked(other.b)))) {
          return warn('A fence post is inside this opening. Choose a different door offset.');
        }
        for (const d of doors.filter(d => d.parent === f.id)) {
          const diff = Math.abs(along - (scale ? d.offset : d.offset * length));
          if (diff < EPS && Math.abs(d.width - width) < EPS) return;
          if (diff < (width + d.width) / 2 - 1e-5 || (!scale && diff / length < .001)) {
            return warn('That door would overlap ' + d.id + '. Choose a different offset.');
          }
        }
        add('door', bank.id, { parent: f.id, offset: scale ? along : along / length,
          width, height: 7, kind: 'Single', deduct: false });
        return;
      }
      warn('No single fence span fits the door. Check for a missing fence or a post in the opening.');
    }
    if (spec.door && boxes.length && boxes[0].bank.id === banks[0].id) addDoor(boxes[0], spec.door);

    if (spec.canopy) for (const box of boxes) {
      const { bank, x, y, local, corners } = box;
      const { height, support } = spec.canopy;
      const roof = roofs.find(r => r.owner === bank.id || covers(box, r.points));
      if (roof) {
        if (roof.height !== height || roof.support !== support || roof.points.length !== 4 ||
            !corners.every(c => roof.points.some(p => near(c, p)))) {
          warn('Kept existing canopy ' + roof.id + '. Check its outline and support before editing it.');
        }
        continue;
      }
      let parent = '';
      if (support === 'Glass integrated') {
        const glass = fences.find(f => {
          if (f.material !== 'PickleGlass') return false;
          const a = local(f.a), b = local(f.b);
          return [['x', 'y', x, y], ['y', 'x', y, x]].some(([u, v, edge, length]) =>
            Math.abs(Math.abs(a[u]) - edge) < EPS && Math.abs(a[u] - b[u]) < EPS &&
            Math.min(length, Math.max(a[v], b[v])) - Math.max(-length, Math.min(a[v], b[v])) > EPS);
        });
        if (!glass) {
          warn(bank.id + ' needs a perimeter PickleGlass run for an integrated canopy.');
          continue;
        }
        parent = glass.id;
      }
      roofs.push(add('canopy', bank.id, { points: corners, support, height, parent }));
    }

    if (spec.lights && boxes.length) {
      const { count, height } = spec.lights;
      const poles = ofType('light');
      const spacing = box => scale ? 2 / scale : Math.min(box.x, box.y) * .08;
      // Include existing poles near a targeted group in the requested total.
      // Manual poles and poles the user moved are never repositioned.
      const existing = poles.filter(light => light.owner ? target.has(light.owner) :
        boxes.some(box => box.gap(light) <= 2 * spacing(box) + EPS));
      let remaining = count - existing.length;
      if (remaining < 0) warn('More poles already exist than requested. No poles were removed.');
      if (existing.some(p => p.height !== height)) warn('Kept existing pole heights. Review them in Select.');
      if (!Number.isSafeInteger(count) || count < 1 || count > 10000) {
        warn('Choose a valid number of light poles.');
      } else {
        const slots = [];
        boxes.forEach((box, index) => {
          const { x, y, at, bank } = box;
          const total = Math.floor(count / boxes.length) + (index < count % boxes.length ? 1 : 0);
          const horizontal = x >= y;
          const offset = spacing(box);
          const locate = (t,side) => horizontal ? at(x * t, side * (y + offset)) : at(side * (x + offset), y * t);
          // Keep suggestions out of narrow aisles between facing court groups.
          const clear = side => [-.9,-.5,0,.5,.9].every(t=>{
            const q=locate(t,side);
            return !all.some(b=>b.bank.id!==bank.id && b.gap(q)<1.5*offset)
          });
          const first=clear(-1),second=clear(1);
          if(!first&&!second) return;
          const both=first&&second;
          for (let k = 0; k < total; k++) {
            const n = !both ? total : k % 2 ? Math.floor(total / 2) : Math.ceil(total / 2);
            // Stagger suggested poles for neighboring banks to keep the inside
            // markers distinguishable on either side of a narrow walkway.
            const stagger = !both || boxes.length < 2 ? 0 : (index % 2 ? .28 : -.28);
            const t = (2 * (both ? Math.floor(k / 2) : k) + 1 + stagger) / n - 1;
            const side = both ? (k % 2 ? 1 : -1) : (first ? -1 : 1);
            const q = locate(t,side);
            const direction = horizontal ? (side < 0 ? 180 : 0) : (side < 0 ? 90 : 270);
            const aim = ((bank.angle + direction) % 360 + 360) % 360;
            const sheet = project.sheet;
            if (sheet && (q.x < 0 || q.y < 0 || q.x > sheet.width || q.y > sheet.height)) continue;
            if (all.some(b => b.gap(q) <= EPS || b.bank.id!==bank.id && b.gap(q)<1.5*offset)) continue;
            slots.push({ ...q, owner: bank.id, aim, offset });
          }
        });
        // Match the nearest planned slot to each existing light before filling gaps.
        for (const light of existing) {
          if (!slots.length) break;
          let nearest = 0;
          for (let k = 1; k < slots.length; k++) if (distance(slots[k], light) < distance(slots[nearest], light)) nearest = k;
          slots.splice(nearest, 1);
        }
        for (const { x, y, owner, aim, offset } of slots) {
          if (remaining <= 0) break;
          if (poles.some(l => distance(l, { x, y }) < Math.max(EPS, offset / 2))) continue;
          poles.push(add('light', owner, { x, y, aim, height, fixtures: 2 }));
          remaining--;
        }
        if (remaining > 0) warn('Could not fit every pole outside the courts on this sheet. Place the remaining lights manually.');
      }
    }
    return { items, serial, warnings: [...warnings], added, changed };
  }
  globalThis.proposeDetails = proposeDetails;
})();
