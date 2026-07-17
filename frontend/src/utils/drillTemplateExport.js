export const exportDrillTemplate = (chassisSize, placedComponents) => {
  const w = chassisSize?.width_mm || 200;
  const h = chassisSize?.height_mm || 200;
  
  const svg = [
    `<svg width="${w}mm" height="${h}mm" viewBox="0 0 ${w} ${h}" xmlns="http://www.w3.org/2000/svg">`,
    `  <!-- Contorno do Chassi -->`,
    `  <rect x="0" y="0" width="${w}" height="${h}" fill="none" stroke="#64748b" stroke-width="1" stroke-dasharray="2,2"/>`
  ];

  placedComponents.forEach(comp => {
    if (comp.footprint && comp.footprint.mount_holes) {
      svg.push(`  <!-- Furos de montagem para ${comp.name} -->`);
      const holeRadius = (comp.footprint.hole_diameter_mm || 3.0) / 2;
      comp.footprint.mount_holes.forEach(hole => {
        const cx = comp.x + hole.x;
        const cy = comp.y + hole.y;
        svg.push(`  <circle cx="${cx}" cy="${cy}" r="${holeRadius}" fill="none" stroke="#ef4444" stroke-width="0.3"/>`);
        svg.push(`  <line x1="${cx - 1}" y1="${cy}" x2="${cx + 1}" y2="${cy}" stroke="#ef4444" stroke-width="0.1"/>`);
        svg.push(`  <line x1="${cx}" y1="${cy - 1}" x2="${cx}" y2="${cy + 1}" stroke="#ef4444" stroke-width="0.1"/>`);
      });
    }
  });

  svg.push('</svg>');
  return svg.join('\n');
};
