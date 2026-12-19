import { describe, expect, test } from "bun:test";
import { createStereoBuffer } from "./buffer.ts";
import { decodeWav, encodeWav } from "./wav.ts";

function sampleBuffer() {
	const buffer = createStereoBuffer(4, 48000);
	buffer.left.set([0, 0.5, -0.5, 1]);
	buffer.right.set([0.25, -1, 0.75, -0.25]);
	return buffer;
}

const ascii = (bytes: Uint8Array, start: number) =>
	String.fromCharCode(...bytes.subarray(start, start + 4));

describe("encodeWav", () => {
	test("writes a valid 16-bit header", () => {
		const bytes = encodeWav(sampleBuffer(), 16);
		const view = new DataView(bytes.buffer);
		expect(ascii(bytes, 0)).toBe("RIFF");
		expect(view.getUint32(4, true)).toBe(bytes.length - 8);
		expect(ascii(bytes, 8)).toBe("WAVE");
		expect(ascii(bytes, 12)).toBe("fmt ");
		expect(view.getUint16(20, true)).toBe(1); // pcm
		expect(view.getUint16(22, true)).toBe(2); // stereo
		expect(view.getUint32(24, true)).toBe(48000);
		expect(view.getUint32(28, true)).toBe(48000 * 4); // byte rate
		expect(view.getUint16(32, true)).toBe(4); // block align
		expect(view.getUint16(34, true)).toBe(16);
		expect(ascii(bytes, 36)).toBe("data");
		expect(view.getUint32(40, true)).toBe(16);
		expect(bytes.length).toBe(44 + 16);
		expect(view.getInt16(44 + 4, true)).toBe(Math.round(0.5 * 0x7fff));
	});

	test("writes 24-bit samples little-endian", () => {
		const bytes = encodeWav(sampleBuffer(), 24);
		expect(bytes.length).toBe(44 + 4 * 6);
		expect(new DataView(bytes.buffer).getUint16(34, true)).toBe(24);
		// last left sample is full scale positive: 0x7fffff
		const at = 44 + 3 * 6;
		expect([bytes[at], bytes[at + 1], bytes[at + 2]]).toEqual([0xff, 0xff, 0x7f]);
	});

	test("writes 32-bit float with a fact chunk", () => {
		const bytes = encodeWav(sampleBuffer(), 32);
		const view = new DataView(bytes.buffer);
		expect(view.getUint16(20, true)).toBe(3);
		expect(ascii(bytes, 36)).toBe("fact");
		expect(view.getUint32(44, true)).toBe(4);
		expect(ascii(bytes, 48)).toBe("data");
		expect(view.getFloat32(56 + 8, true)).toBe(0.5);
	});

	test("clamps integer output", () => {
		const buffer = createStereoBuffer(1, 48000);
		buffer.left[0] = 3;
		buffer.right[0] = -3;
		const view = new DataView(encodeWav(buffer, 16).buffer);
		expect(view.getInt16(44, true)).toBe(0x7fff);
		expect(view.getInt16(46, true)).toBe(-0x7fff);
	});
});

describe("decodeWav", () => {
	test.each([16, 24, 32] as const)("round-trips %i-bit audio", (bits) => {
		const original = sampleBuffer();
		const { buffer, channels } = decodeWav(encodeWav(original, bits));
		expect(channels).toBe(2);
		expect(buffer.sampleRate).toBe(48000);
		expect(buffer.frames).toBe(4);
		const tolerance = bits === 16 ? 1e-4 : 1e-6;
		for (let i = 0; i < 4; i++) {
			expect(Math.abs(buffer.left[i] - original.left[i])).toBeLessThan(tolerance);
			expect(Math.abs(buffer.right[i] - original.right[i])).toBeLessThan(tolerance);
		}
	});

	test("copies mono to both channels", () => {
		const bytes = new Uint8Array(44 + 4);
		const view = new DataView(bytes.buffer);
		const write = (at: number, s: string) => {
			for (let i = 0; i < 4; i++) bytes[at + i] = s.charCodeAt(i);
		};
		write(0, "RIFF");
		view.setUint32(4, bytes.length - 8, true);
		write(8, "WAVE");
		write(12, "fmt ");
		view.setUint32(16, 16, true);
		view.setUint16(20, 1, true);
		view.setUint16(22, 1, true);
		view.setUint32(24, 8000, true);
		view.setUint32(28, 16000, true);
		view.setUint16(32, 2, true);
		view.setUint16(34, 16, true);
		write(36, "data");
		view.setUint32(40, 4, true);
		view.setInt16(44, 16384, true);
		const { buffer, channels } = decodeWav(bytes);
		expect(channels).toBe(1);
		expect(buffer.left[0]).toBe(0.5);
		expect(buffer.right[0]).toBe(0.5);
	});

	test("rejects files that aren't WAV", () => {
		expect(() => decodeWav(new TextEncoder().encode("definitely not audio"))).toThrow("not a WAV");
	});
});
