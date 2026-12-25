import { describe, expect, it } from "vitest";
import {
  API_BASE_URL,
  getCombinedCsvExportUrl,
  getInspectionReportDownloadUrl,
  resolveAssetUrl,
} from "@/services/api";

describe("API URL builders & asset resolution", () => {
  it("resolves relative, absolute, data, and blob asset URLs", () => {
    expect(resolveAssetUrl("/api/inspections/abc/annotated-image")).toBe(
      `${API_BASE_URL}/api/inspections/abc/annotated-image`,
    );
    expect(resolveAssetUrl("api/inspections/abc/original-image")).toBe(
      `${API_BASE_URL}/api/inspections/abc/original-image`,
    );
    expect(resolveAssetUrl("https://cdn.example.com/road.jpg")).toBe(
      "https://cdn.example.com/road.jpg",
    );
    expect(resolveAssetUrl("data:image/png;base64,iVBORw0KGgo=")).toBe(
      "data:image/png;base64,iVBORw0KGgo=",
    );
    expect(resolveAssetUrl("blob:http://localhost:5173/1234-5678")).toBe(
      "blob:http://localhost:5173/1234-5678",
    );
  });

  it("builds single report CSV and JSON download URLs", () => {
    expect(getInspectionReportDownloadUrl("id with/slash", "csv")).toBe(
      `${API_BASE_URL}/api/inspections/id%20with%2Fslash/report?format=csv`,
    );
    expect(getInspectionReportDownloadUrl("abc-123", "json")).toBe(
      `${API_BASE_URL}/api/inspections/abc-123/report?format=json&download=true`,
    );
  });

  it("serializes combined CSV filters while omitting empty/undefined fields", () => {
    expect(getCombinedCsvExportUrl({})).toBe(`${API_BASE_URL}/api/inspections/export.csv`);
    const url = getCombinedCsvExportUrl({
      inspection_mode: "local_closeup",
      model_provider: "",
      status: "completed",
      date_from: "2026-12-01",
      search: "NH-50",
    });
    expect(url).toBe(
      `${API_BASE_URL}/api/inspections/export.csv?inspection_mode=local_closeup&status=completed&date_from=2026-12-01&search=NH-50`,
    );
  });
});
