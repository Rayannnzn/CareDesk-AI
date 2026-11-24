import { describe, expect, it } from "vitest";

import { formatUsPhone, normalizeUsPhone } from "@/server/phone";

describe("normalizeUsPhone", () => {
  it("accepts the common ways of writing a US number", () => {
    for (const input of [
      "(202) 555-0123",
      "202-555-0123",
      "202.555.0123",
      "2025550123",
      "1 202 555 0123",
      "+12025550123",
    ]) {
      expect(normalizeUsPhone(input)).toBe("+12025550123");
    }
  });

  it("rejects numbers that are not valid US numbers", () => {
    for (const input of ["", "555-0123", "+44 20 7946 0958", "102-555-0123", "202-155-0123", "20255501234", "abc"]) {
      expect(normalizeUsPhone(input)).toBeNull();
    }
  });
});

describe("formatUsPhone", () => {
  it("formats E.164 US numbers and leaves anything else alone", () => {
    expect(formatUsPhone("+12025550123")).toBe("(202) 555-0123");
    expect(formatUsPhone("unknown")).toBe("unknown");
  });
});
