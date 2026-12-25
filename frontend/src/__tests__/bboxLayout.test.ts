import { describe, expect, it } from "vitest";
import {
  computeLabelLayouts,
  fromCloudDetections,
  fromLocalDetections,
  fromUnifiedDetections,
  type OverlayDetection,
} from "@/components/inspection/InteractiveBboxImage";

function hasOverlap(
  a: { lx: number; ly: number; lw: number; lh: number },
  b: { lx: number; ly: number; lw: number; lh: number },
): boolean {
  const ox = Math.max(0, Math.min(a.lx + a.lw, b.lx + b.lw) - Math.max(a.lx, b.lx));
  const oy = Math.max(0, Math.min(a.ly + a.lh, b.ly + b.lh) - Math.max(a.ly, b.ly));
  return ox > 0 && oy > 0;
}

describe("SVG bounding-box normalizers & collision-avoidance layout", () => {
  it("normalizes local, cloud, and unified detections without losing labels", () => {
    const local = fromLocalDetections([
      {
        class_index: 3,
        class_code: "D40",
        class_name: "Pothole",
        confidence: 0.91,
        bbox_xyxy: [10, 20, 200, 180],
        severity: "High",
        priority_weight: 4,
      },
    ]);
    expect(local[0]).toMatchObject({ id: "local-0", label: "D40", isCloud: false, severity: "High" });

    const cloud = fromCloudDetections([
      {
        class_id: 4,
        class_name: "pothole",
        confidence: 0.83,
        bbox_xyxy: [10, 20, 200, 180],
        bbox_center_wh: null,
        severity_applied: false,
      },
    ]);
    expect(cloud[0]).toMatchObject({ id: "cloud-0", label: "pothole", isCloud: true, severity: null });

    const unified = fromUnifiedDetections(
      [
        {
          id: "u1",
          inspection_id: "i1",
          original_class_id: 2,
          original_class_name: "D20",
          display_class_name: "Alligator Crack",
          normalized_class_name: "Alligator Crack",
          confidence: 0.77,
          bbox_xyxy: [5, 15, 150, 120],
          severity_level: "High",
          priority_weight: 3,
        },
      ],
      false,
    );
    expect(unified[0]).toMatchObject({ id: "u1", label: "D20", displayName: "Alligator Crack" });
  });

  it("clamps invalid/out-of-bounds boxes cleanly with zero negative or NaN values", () => {
    const dets: OverlayDetection[] = [
      { id: "edge-1", label: "D40", confidence: 0.88, bbox: [-40, -10, 9999, 9999] },
      { id: "edge-2", label: "D20", confidence: 0.65, bbox: [300, 200, 100, 50] },
    ];
    const layouts = computeLabelLayouts(dets, 640, 480, 1);
    for (const l of layouts) {
      for (const n of [l.bx, l.by, l.bw, l.bh, l.lx, l.ly, l.lw, l.lh]) {
        expect(Number.isFinite(n)).toBe(true);
        expect(n).toBeGreaterThanOrEqual(0);
      }
      expect(l.bx + l.bw).toBeLessThanOrEqual(640);
      expect(l.by + l.bh).toBeLessThanOrEqual(480);
      expect(l.lx + l.lw).toBeLessThanOrEqual(640);
      expect(l.ly + l.lh).toBeLessThanOrEqual(480);
    }
  });

  it("separates label pills for clustered overlapping detections", () => {
    const clustered: OverlayDetection[] = Array.from({ length: 5 }, (_, idx) => ({
      id: `c-${idx}`,
      label: "pothole",
      confidence: 0.9 - idx * 0.05,
      bbox: [100 + idx * 4, 120 + idx * 3, 260 + idx * 4, 260 + idx * 3],
      isCloud: true,
    }));
    const layouts = computeLabelLayouts(clustered, 960, 540, 1.5);
    expect(layouts).toHaveLength(5);

    for (let i = 0; i < layouts.length; i += 1) {
      for (let j = i + 1; j < layouts.length; j += 1) {
        expect(hasOverlap(layouts[i], layouts[j])).toBe(false);
      }
    }
  });
});
