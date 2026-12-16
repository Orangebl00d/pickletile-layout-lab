(() => {
  'use strict';

  // Calculate the union of checked openings on each fence. On unscaled
  // drawings offsets are fractions, so doors can still be located.
  function measure({ scale, items }) {
    const feet = Number.isFinite(scale) && scale > 0 ? scale : 0;
    const fences = new Map(), doors = new Map();
    for (const item of items) {
      if (item.type !== 'fence') continue;
      const { a, b } = item;
      const gross = Math.hypot(b.x - a.x, b.y - a.y) * feet;
      fences.set(item.id, { item, gross, openings: [], deductions: 0 });
    }
    for (const door of items) {
      if (door.type !== 'door') continue;
      const fence = fences.get(door.parent);
      const { offset, width } = door;
      const opening = { fence, check: '' };
      doors.set(door, opening);
      if (!fence) {
        opening.check = 'Missing parent fence';
        continue;
      }
      if ((feet && !fence.gross) || !Number.isFinite(offset)) {
        opening.check = 'Check fence, offset and opening width';
        continue;
      }
      const a = fence.item.a, b = fence.item.b;
      const fraction = feet ? offset / fence.gross : offset;
      opening.x = a.x + (b.x - a.x) * fraction;
      opening.y = a.y + (b.y - a.y) * fraction;
      if (!feet) continue;
      if (!Number.isFinite(width) || width <= 0) {
        opening.check = 'Check opening width';
        continue;
      }
      opening.start = Math.max(0, offset - width / 2);
      opening.end = Math.min(fence.gross, offset + width / 2);
      if (opening.end - opening.start < width - 1e-8) opening.check = 'Opening extends beyond parent fence';
      if (door.deduct === true && opening.end > opening.start) fence.openings.push(opening);
    }
    for (const fence of fences.values()) {
      let end = 0;
      for (const opening of fence.openings.sort((a, b) => a.start - b.start)) {
        if (opening.start < end - 1e-8) opening.check = 'Overlapping deductions counted once';
        fence.deductions += Math.max(0, opening.end - Math.max(end, opening.start));
        end = Math.max(end, opening.end);
      }
      fence.deductions = Math.min(fence.deductions, fence.gross);
      fence.net = fence.gross - fence.deductions;
    }
    return { feet, fences, doors };
  }

  function footprint(points, feet) {
    let twiceArea = 0;
    for (let i = 0; i < points.length; i++) {
      const a = points[i], b = points[(i + 1) % points.length];
      twiceArea += a.x * b.y - b.x * a.y;
    }
    return Math.abs(twiceArea) / 2 * feet * feet;
  }

  function summarize(project) {
    const { feet, fences } = measure(project);
    const groups = new Map();
    const result = {
      courts: 0, doors: 0, lights: 0, fixtures: 0, canopies: 0, area: 0,
      gross: 0, deductions: 0, net: 0, materials: []
    };
    for (const { item, gross, deductions } of fences.values()) {
      const { material, height } = item;
      const key = JSON.stringify([material, height]);
      if (!groups.has(key)) groups.set(key, { material, height, gross: 0, deductions: 0, net: 0 });
      const group = groups.get(key);
      group.gross += gross;
      group.deductions += deductions;
      group.net = group.gross - group.deductions;
      result.gross += gross;
      result.deductions += deductions;
    }
    result.materials = Array.from(groups.values());
    result.net = result.gross - result.deductions;
    for (const item of project.items) {
      switch (item.type) {
        case 'court': result.courts += item.cols * item.rows; break;
        case 'door': result.doors++; break;
        case 'light': result.lights++; result.fixtures += item.fixtures; break;
        case 'canopy': result.canopies++; result.area += footprint(item.points, feet); break;
      }
    }
    return result;
  }

  function cell(value) {
    if (value == null) return '';
    if (typeof value === 'number') return Number.isFinite(value) ? String(+value.toFixed(10)) : '';
    // Imported text (especially notes) must never be evaluated as a formula.
    let text = String(value).replace(/[\u0000-\u001f\u007f]+/g, ' ').trim();
    if (/^[\s\u200b-\u200f\u202a-\u202e\u2060-\u206f]*[=+@\-＝＋＠－]/u.test(text)) text = "'" + text;
    return /[",;]/.test(text) ? '"' + text.replace(/"/g, '""') + '"' : text;
  }

  // Only fence rows carry linear totals, so summing rows never counts a
  // door twice. Position anchors are in original drawing units from top left.
  function csv(project, scaleNote='') {
    const { feet, fences, doors } = measure(project);
    const columns = [
      'ID', 'Type', 'Role', 'Parent_fence', 'Material', 'Height_ft',
      'Gross_LF', 'Deductions_LF', 'Net_LF', 'Door_kind', 'Opening_ft',
      'Center_offset_ft', 'Center_fraction', 'Deduct_opening', 'Sport', 'Courts_across',
      'Courts_down', 'Courts', 'Bank_width_ft', 'Bank_depth_ft', 'Column_widths_ft',
      'Row_depths_ft', 'Angle_deg',
      'Fixtures', 'Aim_deg', 'Support', 'Canopy_SF', 'Anchor', 'X_units', 'Y_units',
      'End_X_units', 'End_Y_units', 'Vertices_XY_units', 'Ft_per_unit', 'Check', 'Note'
    ];
    const lines = [columns.join(',')];
    for (const item of project.items) {
      const row = {
        ID: item.id, Type: item.type, Parent_fence: item.parent, Height_ft: item.height,
        Ft_per_unit: feet || '', Note: item.note
      };
      if (item.type === 'fence') {
        const fence = fences.get(item.id);
        Object.assign(row, {
          Role: item.role, Material: item.material, Gross_LF: feet ? fence.gross : '',
          Deductions_LF: feet ? fence.deductions : '', Net_LF: feet ? fence.net : '', Anchor: 'Start',
          X_units: item.a.x, Y_units: item.a.y, End_X_units: item.b.x, End_Y_units: item.b.y
        });
      } else if (item.type === 'door') {
        const opening = doors.get(item);
        Object.assign(row, {
          Door_kind: item.kind, Material: opening.fence?.item.material,
          Opening_ft: item.width, Center_offset_ft: feet ? item.offset : '',
          Center_fraction: feet ? '' : item.offset,
          Deduct_opening: feet ? (item.deduct === true ? 'Yes' : 'No') : '', Anchor: 'Center',
          X_units: opening.x, Y_units: opening.y, Check: opening.check
        });
      } else if (item.type === 'court') {
        Object.assign(row, {
          Sport: item.sport, Courts_across: item.cols, Courts_down: item.rows,
          Courts: item.cols * item.rows, Bank_width_ft: feet ? item.w * feet : '',
          Bank_depth_ft: feet ? item.h * feet : '', Angle_deg: item.angle,
          Column_widths_ft: item.widths?.join(' | '), Row_depths_ft: item.depths?.join(' | '),
          Anchor: 'Center', X_units: item.x, Y_units: item.y
        });
      } else if (item.type === 'light') {
        Object.assign(row, {
          Fixtures: item.fixtures, Aim_deg: item.aim, Anchor: 'Pole', X_units: item.x, Y_units: item.y
        });
      } else if (item.type === 'canopy') {
        Object.assign(row, {
          Support: item.support, Canopy_SF: feet ? footprint(item.points, feet) : '',
          Anchor: 'First vertex', X_units: item.points[0]?.x, Y_units: item.points[0]?.y,
          Vertices_XY_units: item.points.map(p => cell(p.x) + ' ' + cell(p.y)).join(' | ')
        });
      }
      if (!feet) row.Check = 'Not to scale. Measured quantities omitted.';
      else if (scaleNote) row.Check = [row.Check, scaleNote].filter(Boolean).join(' · ');
      lines.push(columns.map(key => cell(row[key])).join(','));
    }
    return lines.join('\r\n');
  }

  globalThis.Scope = { summarize, csv };
})();
