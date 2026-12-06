import { describe, it, expect } from "vitest";
import { decodeLep, buildMinimalLep } from "../src/lib/lep.js";

function tlv(type: number, value: number[]): number[] {
  const len = value.length;
  return [type & 0xff, (type >> 8) & 0xff, len & 0xff, (len >> 8) & 0xff, ...value];
}

function u16le(n: number): number[] { return [n & 0xff, (n >> 8) & 0xff]; }
function u32le(n: number): number[] { return [n & 0xff, (n >> 8) & 0xff, (n >> 16) & 0xff, (n >> 24) & 0xff]; }
function u64le(n: bigint): number[] { const b = Buffer.alloc(8); b.writeBigUInt64LE(n); return [...b]; }

function decodeOne(payload: number[]) {
  const buf = buildMinimalLep({ version: 2, payload: Buffer.from(payload) });
  const d = decodeLep(new Uint8Array(buf));
  expect(d.ok).toBe(true);
  expect(d.tlvs.length).toBe(1);
  return d.tlvs[0];
}

describe("LEP v2 semantic TLV (registry-exact)", () => {
  it("TLV16 CPU64 complete: fields decoded", () => {
    const regs = Array.from({ length: 36 }, (_, i) => 0n);
    regs[2] = 0xdeadbeefn;
    regs[31] = 0x1234567890abcdefn;
    regs[32] = 0x8000000000000001n; // mstatus
    regs[33] = 2n; // mcause
    regs[34] = 0xfeedn; // mtval
    regs[35] = 0x1000n; // mepc
    const value = [1, 0x01, 5, 8, ...regs.flatMap((r) => u64le(r))];
    expect(value.length).toBe(292);
    const t = decodeOne(tlv(16, value));
    expect(t.type).toBe(16);
    expect(t.name).toBe("CPU64");
    expect(t.len).toBe(292);
    // consumer exposes raw value; assert semantic fields from extracted bytes
    const raw = Buffer.from(t.valueHex, "hex");
    expect(raw[0]).toBe(1); // encoding
    expect(raw[1]).toBe(0x01); // COMPLETE
    expect(raw[2]).toBe(5); // RISCV64
    expect(raw[3]).toBe(8); // word size
    expect(raw.readBigUInt64LE(4 + 2 * 8)).toBe(0xdeadbeefn);
    expect(raw.readBigUInt64LE(4 + 31 * 8)).toBe(0x1234567890abcdefn);
    expect(raw.readBigUInt64LE(4 + 32 * 8)).toBe(0x8000000000000001n);
    expect(raw.readBigUInt64LE(4 + 33 * 8)).toBe(2n);
    expect(raw.readBigUInt64LE(4 + 34 * 8)).toBe(0xfeedn);
    expect(raw.readBigUInt64LE(4 + 35 * 8)).toBe(0x1000n);
  });

  it("TLV16 CPU64 unavailable: 4 bytes, no inferred upper words", () => {
    const t = decodeOne(tlv(16, [1, 0x02, 5, 8]));
    expect(t.type).toBe(16);
    expect(t.len).toBe(4);
    const raw = Buffer.from(t.valueHex, "hex");
    expect(raw[1]).toBe(0x02); // UNAVAILABLE
  });

  it("TLV23 POWERFAIL_SEAL (13 bytes): fields decoded", () => {
    const value = [1, 1, 1, ...u16le(3300), ...u32le(7), ...u32le(0xdeadbeef)];
    expect(value.length).toBe(13);
    const t = decodeOne(tlv(23, value));
    expect(t.type).toBe(23);
    expect(t.name).toBe("POWERFAIL_SEAL");
    expect(t.len).toBe(13);
    const raw = Buffer.from(t.valueHex, "hex");
    expect(raw[0]).toBe(1); // encoding
    expect(raw[1]).toBe(1); // reason brownout
    expect(raw[2]).toBe(1); // tier backup RAM
    expect(raw.readUInt16LE(3)).toBe(3300); // vcap_mv
    expect(raw.readUInt32LE(5)).toBe(7); // boot_id
    expect(raw.readUInt32LE(9)).toBe(0xdeadbeef); // fault
  });

  it("TLV24 CAPABILITIES (8 bytes): fields decoded, unknown bits preserved", () => {
    const value = [1, 2, 5, 0, ...u32le(0x00000109)];
    expect(value.length).toBe(8);
    const t = decodeOne(tlv(24, value));
    expect(t.type).toBe(24);
    expect(t.name).toBe("CAPABILITIES");
    expect(t.len).toBe(8);
    const raw = Buffer.from(t.valueHex, "hex");
    expect(raw[0]).toBe(1); // encoding
    expect(raw[1]).toBe(2); // profile standard
    expect(raw[2]).toBe(5); // arch
    expect(raw.readUInt32LE(4)).toBe(0x00000109); // feature_bits incl unknown
  });
});
