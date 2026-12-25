import { describe, expect, it } from "vitest";
import {
  computeAreaRatioPercent,
  computeSeverityV2Term,
  formatBbox,
  formatCoords,
  getModeBadgeLabel,
  getModeBadgeVariant,
} from "@/utils/formatting";

describe("formatting & severity v2 helpers", () => {
  it("computes relative bounding-box area percentage and guards edge cases", () => {
    expect(computeAreaRatioPercent([0, 0, 100, 100], 1000, 1000)).toBeCloseTo(1, 5);
    expect(computeAreaRatioPercent([100, 100, 600, 500], 1000, 1000)).toBeCloseTo(20, 5);
    // Explicit server area_ratio wins when present (fraction 0..1 -> percent 0..100).
    expect(computeAreaRatioPercent([0, 0, 1, 1], 1000, 1000, 0.25)).toBeCloseTo(25, 5);
    // Missing or zero image dimensions fall back cleanly to 0 (never NaN).
    expect(computeAreaRatioPercent([0, 0, 50, 50], 0, 500)).toBe(0);
    expect(computeAreaRatioPercent([0, 0, 50, 50], 500, 0)).toBe(0);
    // Inverted box clamps to 0.
    expect(computeAreaRatioPercent([200, 200, 100, 100], 500, 500)).toBe(0);
  });

  it("computes decoupled confidence and area-scaled severity v2 term", () => {
    expect(computeSeverityV2Term(0, 0.99, 0.5)).toEqual({ sizeFactor: 1, confFactor: 0, term: 0 });

    const small = computeSeverityV2Term(4, 0.8, 0.01);
    const large = computeSeverityV2Term(4, 0.8, 0.25);
    expect(small.confFactor).toBeCloseTo(0.7 + 0.3 * 0.8, 5);
    expect(large.term).toBeGreaterThan(small.term);

    // sizeFactor caps at 1.5 for giant boxes.
    const huge = computeSeverityV2Term(4, 1.0, 1.0);
    expect(huge.sizeFactor).toBe(1.5);
    expect(huge.term).toBeCloseTo(6.0, 5);
  });

  it("formats GPS coordinates and handles null/invalid inputs", () => {
    expect(formatCoords(12.9715987, 77.5945627)).toBe("12.97160, 77.59456");
    expect(formatCoords(null, 77.5)).toBeNull();
    expect(formatCoords(12.9, undefined)).toBeNull();
    expect(formatCoords(Number.NaN, 77.5)).toBeNull();
  });

  it("maps 3-mode labels and badge variants consistently", () => {
    expect(getModeBadgeLabel("standard")).toBe("Local · v1");
    expect(getModeBadgeLabel("local_closeup")).toBe("Local · v2");
    expect(getModeBadgeLabel("experimental_cloud")).toBe("Cloud");

    expect(getModeBadgeVariant("standard")).toBe("default");
    expect(getModeBadgeVariant("local_closeup")).toBe("success");
    expect(getModeBadgeVariant("experimental_cloud")).toBe("sage");
  });

  it("formats integer bbox tuples cleanly", () => {
    expect(formatBbox([0, 12, 340, 280])).toBe("[0, 12, 340, 280]");
  });
});
