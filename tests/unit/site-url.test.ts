import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { resolveMetadataBase } from "../../lib/site-url";

const FALLBACK = "http://localhost:3000/";

let original: string | undefined;

beforeEach(() => {
  original = process.env.NEXT_PUBLIC_SITE_URL;
});

afterEach(() => {
  if (original === undefined) {
    delete process.env.NEXT_PUBLIC_SITE_URL;
  } else {
    process.env.NEXT_PUBLIC_SITE_URL = original;
  }
});

describe("resolveMetadataBase", () => {
  test("mengembalikan URL valid dari env", () => {
    process.env.NEXT_PUBLIC_SITE_URL = "https://trisula-portal.vercel.app";
    expect(resolveMetadataBase().toString()).toBe(
      "https://trisula-portal.vercel.app/",
    );
  });

  test("string kosong jatuh ke fallback localhost", () => {
    process.env.NEXT_PUBLIC_SITE_URL = "";
    expect(resolveMetadataBase().toString()).toBe(FALLBACK);
  });

  test("nilai malformed jatuh ke fallback localhost", () => {
    process.env.NEXT_PUBLIC_SITE_URL = "https//trisula-portal.vercel.app";
    expect(resolveMetadataBase().toString()).toBe(FALLBACK);
  });
});