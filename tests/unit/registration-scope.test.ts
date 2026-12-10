import { describe, expect, test } from "bun:test";
import {
  parseRegistrationScope,
  registrationScopeLabel,
} from "../../lib/registration/scope";

describe("registration scope", () => {
  test("menerima open dan single_entry", () => {
    expect(parseRegistrationScope("open")).toBe("open");
    expect(parseRegistrationScope("single_entry")).toBe("single_entry");
  });

  test("menolak nilai lain", () => {
    expect(parseRegistrationScope("bebas")).toBeNull();
    expect(parseRegistrationScope(null)).toBeNull();
    expect(parseRegistrationScope(1)).toBeNull();
  });

  test("label Indonesia dengan fallback open", () => {
    expect(registrationScopeLabel("open")).toBe("Bebas lintas kategori");
    expect(registrationScopeLabel("single_entry")).toBe(
      "Hanya satu entri per atlet",
    );
    expect(registrationScopeLabel("rusak")).toBe("Bebas lintas kategori");
  });
});
