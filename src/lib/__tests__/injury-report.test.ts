import { describe, expect, test } from "bun:test";
import { formatReportAge, returnText } from "@cv/core/lib/injury-report";

describe("formatReportAge", () => {
  test("reads the backend's age in days", () => {
    expect(formatReportAge({ report_date: "2026-09-21", report_age_days: 0 })).toBe("today");
    expect(formatReportAge({ report_date: "2026-09-20", report_age_days: 1 })).toBe("yesterday");
    expect(formatReportAge({ report_date: "2026-09-14", report_age_days: 7 })).toBe("7d ago");
  });

  test("without an age, shows the report's date rather than implying it is current", () => {
    expect(formatReportAge({ report_date: "2026-04-12" })).toBe("Apr 12, 2026");
    expect(formatReportAge({ report_date: "2026-12-01", report_age_days: null })).toBe("Dec 1, 2026");
  });

  test("the fallback keeps the year, so last season is not this season", () => {
    expect(formatReportAge({ report_date: "2025-09-24" })).toBe("Sep 24, 2025");
    expect(formatReportAge({ report_date: "2026-09-24" })).toBe("Sep 24, 2026");
  });

  test("nothing to say without a date or an age", () => {
    expect(formatReportAge({ report_date: null })).toBeNull();
    expect(formatReportAge({ report_date: "not-a-date" })).toBeNull();
  });

  test("a day the month does not have is not a date", () => {
    expect(formatReportAge({ report_date: "2026-02-31" })).toBeNull();
    expect(formatReportAge({ report_date: "2026-02-29" })).toBeNull();
    expect(formatReportAge({ report_date: "2028-02-29" })).toBe("Feb 29, 2028");
    expect(formatReportAge({ report_date: "2026-04-30" })).toBe("Apr 30, 2026");
  });
});

describe("returnText", () => {
  const END = "2027-04-11";

  test("says about when, since the day is an estimate", () => {
    expect(returnText("2027-03-02", END)).toBe("back about Mar 2");
    expect(returnText(END, END)).toBe("back about Apr 11");
  });

  test("a day past the season is not a date to wait for", () => {
    expect(returnText("2027-10-01", END)).toBe("not back this season");
  });

  test("a phone's column has the flag and then only the day", () => {
    expect(["2027-03-02", "2027-10-01", null].map((day) => returnText(day, END, true))).toEqual(["to Mar 2", "for year", null]);
  });

  test("nothing when nobody says", () => {
    expect(returnText(null, END)).toBeNull();
    expect(returnText(undefined, END)).toBeNull();
  });
});
