import { describe, it, expect } from 'vitest';
import { checkAABBCollision, isFullyContained } from '../utils/footprintCollision';
import { exportDrillTemplate } from '../utils/drillTemplateExport';

describe('AABB Collision', () => {
  it('should detect overlap when boxes cross', () => {
    const box1 = { minX: 0, maxX: 10, minY: 0, maxY: 10, minZ: 0, maxZ: 10 };
    const box2 = { minX: 5, maxX: 15, minY: 5, maxY: 15, minZ: 5, maxZ: 15 };
    expect(checkAABBCollision(box1, box2)).toBe(true);
  });

  it('should not detect overlap when boxes are separate', () => {
    const box1 = { minX: 0, maxX: 4, minY: 0, maxY: 4, minZ: 0, maxZ: 4 };
    const box2 = { minX: 5, maxX: 15, minY: 5, maxY: 15, minZ: 5, maxZ: 15 };
    expect(checkAABBCollision(box1, box2)).toBe(false);
  });

  it('should verify containment', () => {
    const parent = { minX: 0, maxX: 20, minY: 0, maxY: 20, minZ: 0, maxZ: 20 };
    const child = { minX: 2, maxX: 18, minY: 2, maxY: 18, minZ: 2, maxZ: 18 };
    expect(isFullyContained(child, parent)).toBe(true);
    expect(isFullyContained(parent, child)).toBe(false);
  });
});

describe('Drill Template Export', () => {
  it('should produce valid SVG containing circles and lines for mount holes', () => {
    const chassisSize = { width_mm: 100, height_mm: 100 };
    const placedComponents = [
      {
        name: 'Arduino R3',
        x: 10,
        y: 20,
        footprint: {
          hole_diameter_mm: 3.2,
          mount_holes: [{ x: 5, y: 5 }]
        }
      }
    ];

    const svg = exportDrillTemplate(chassisSize, placedComponents);
    expect(svg).toContain('<svg');
    expect(svg).toContain('width="100mm"');
    // Hole is at 10 + 5 = 15, and 20 + 5 = 25
    expect(svg).toContain('cx="15"');
    expect(svg).toContain('cy="25"');
    expect(svg).toContain('r="1.6"');
    expect(svg).toContain('</svg>');
  });
});
