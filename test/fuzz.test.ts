import { describe, it, expect } from "vitest";
import fc from "fast-check";
import { crc32, hex } from "../src/lib/crc32.js";
import { decodeLep, deframe, cobsEncode, cobsDecode } from "../src/lib/lep.js";
import { validateRelayConfigYaml } from "../src/lib/validate.js";

// Property-based fuzzing (OpenSSF Scorecard "Fuzzing" check: fast-check).
// These properties must hold for ANY input, including adversarial/garbage bytes.

const anyBytes = fc.uint8Array({ minLength: 0, maxLength: 512 });

describe("fuzz: crc32", () => {
  it("always returns an unsigned 32-bit integer", () => {
    fc.assert(
      fc.property(anyBytes, (buf) => {
        const c = crc32(buf);
        expect(Number.isInteger(c)).toBe(true);
        expect(c).toBeGreaterThanOrEqual(0);
        expect(c).toBeLessThanOrEqual(0xffffffff);
      }),
    );
  });

  it("start/end slicing equals subarray slicing", () => {
    fc.assert(
      fc.property(
        anyBytes,
        fc.integer({ min: 0, max: 512 }),
        fc.integer({ min: 0, max: 512 }),
        (buf, a, b) => {
          const start = Math.min(a, buf.length);
          const end = Math.min(Math.max(b, start), buf.length);
          expect(crc32(buf, start, end)).toBe(crc32(buf.subarray(start, end)));
        },
      ),
    );
  });

  it("empty input has crc32 0 and hex is 8-padded lowercase", () => {
    expect(crc32(new Uint8Array(0))).toBe(0);
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 0xffffffff }), (n) => {
        const h = hex(n);
        expect(h).toMatch(/^0x[0-9a-f]{8}$/);
        expect(parseInt(h.slice(2), 16)).toBe(n);
      }),
    );
  });
});

describe("fuzz: LEP parsing never throws on arbitrary bytes", () => {
  it("decodeLep is total", () => {
    fc.assert(
      fc.property(anyBytes, (buf) => {
        const d = decodeLep(buf);
        expect(typeof d.magicOk).toBe("boolean");
        expect(d.version === null || typeof d.version === "number").toBe(true);
      }),
    );
  });

  it("deframe is total and returns a payload", () => {
    fc.assert(
      fc.property(anyBytes, (buf) => {
        const { payload } = deframe(buf);
        expect(payload).toBeInstanceOf(Uint8Array);
      }),
    );
  });

  it("cobsEncode -> cobsDecode round-trips arbitrary bytes", () => {
    fc.assert(
      fc.property(anyBytes, (buf) => {
        const round = cobsDecode(cobsEncode(buf));
        expect(new Uint8Array(round)).toEqual(buf);
      }),
    );
  });
});

describe("fuzz: validateRelayConfigYaml never throws", () => {
  it("returns well-formed issues for arbitrary text", () => {
    fc.assert(
      fc.property(fc.string(), (text) => {
        const issues = validateRelayConfigYaml(text);
        expect(Array.isArray(issues)).toBe(true);
        for (const i of issues) {
          expect(["pass", "fail", "skip"]).toContain(i.state);
          expect(typeof i.check).toBe("string");
          expect(typeof i.hint).toBe("string");
        }
      }),
    );
  });
});
