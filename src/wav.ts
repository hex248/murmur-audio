import { createStereoBuffer, type StereoBuffer } from "./buffer.ts";

export type BitDepth = 16 | 24 | 32;

export const BIT_DEPTHS: readonly BitDepth[] = [16, 24, 32];

const FORMAT_PCM = 1;
const FORMAT_FLOAT = 3;
const FORMAT_EXTENSIBLE = 0xfffe;

/**
 * Encode a stereo buffer as a WAV file. 16 and 24-bit are integer PCM;
 * 32-bit is IEEE float. Integer samples are clamped to [-1, 1].
 */
export function encodeWav(buffer: StereoBuffer, bits: BitDepth = 24): Uint8Array {
	const channels = 2;
	const bytesPerSample = bits / 8;
	const blockAlign = channels * bytesPerSample;
	const dataSize = buffer.frames * blockAlign;
	const isFloat = bits === 32;
	// float files carry a fact chunk, as the spec asks for non-pcm formats
	const factSize = isFloat ? 12 : 0;
	const headerSize = 44 + factSize;

	const bytes = new Uint8Array(headerSize + dataSize);
	const view = new DataView(bytes.buffer);
	let offset = 0;
	const text = (value: string) => {
		for (let i = 0; i < value.length; i++) view.setUint8(offset++, value.charCodeAt(i));
	};
	const u32 = (value: number) => {
		view.setUint32(offset, value, true);
		offset += 4;
	};
	const u16 = (value: number) => {
		view.setUint16(offset, value, true);
		offset += 2;
	};

	text("RIFF");
	u32(bytes.length - 8);
	text("WAVE");

	text("fmt ");
	u32(16);
	u16(isFloat ? FORMAT_FLOAT : FORMAT_PCM);
	u16(channels);
	u32(buffer.sampleRate);
	u32(buffer.sampleRate * blockAlign);
	u16(blockAlign);
	u16(bits);

	if (isFloat) {
		text("fact");
		u32(4);
		u32(buffer.frames);
	}

	text("data");
	u32(dataSize);

	const write = (sample: number) => {
		if (bits === 32) {
			view.setFloat32(offset, sample, true);
		} else if (bits === 24) {
			const value = toInt(sample, 0x7fffff);
			view.setUint8(offset, value & 0xff);
			view.setUint8(offset + 1, (value >> 8) & 0xff);
			view.setUint8(offset + 2, (value >> 16) & 0xff);
		} else {
			view.setInt16(offset, toInt(sample, 0x7fff), true);
		}
		offset += bytesPerSample;
	};

	for (let i = 0; i < buffer.frames; i++) {
		write(buffer.left[i]);
		write(buffer.right[i]);
	}

	return bytes;
}

function toInt(sample: number, max: number): number {
	const clamped = Math.max(-1, Math.min(1, sample));
	return Math.round(clamped * max);
}

export interface DecodedWav {
	buffer: StereoBuffer;
	bits: number;
	/** channels in the file; mono files are copied to both sides of the buffer */
	channels: number;
}

/** Decode a PCM (8, 16, 24 or 32-bit) or float (32 or 64-bit) WAV file. */
export function decodeWav(bytes: Uint8Array): DecodedWav {
	const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
	const text = (at: number) =>
		String.fromCharCode(
			view.getUint8(at),
			view.getUint8(at + 1),
			view.getUint8(at + 2),
			view.getUint8(at + 3),
		);

	if (bytes.length < 12 || text(0) !== "RIFF" || text(8) !== "WAVE") {
		throw new Error("not a WAV file");
	}

	let format: { code: number; channels: number; sampleRate: number; bits: number } | undefined;
	let data: { offset: number; size: number } | undefined;

	let offset = 12;
	while (offset + 8 <= bytes.length) {
		const id = text(offset);
		const size = view.getUint32(offset + 4, true);
		const body = offset + 8;
		if (id === "fmt ") {
			let code = view.getUint16(body, true);
			if (code === FORMAT_EXTENSIBLE && size >= 26) code = view.getUint16(body + 24, true);
			format = {
				code,
				channels: view.getUint16(body + 2, true),
				sampleRate: view.getUint32(body + 4, true),
				bits: view.getUint16(body + 14, true),
			};
		} else if (id === "data") {
			data = { offset: body, size: Math.min(size, bytes.length - body) };
		}
		// chunks are padded to an even length
		offset = body + size + (size % 2);
	}

	if (format === undefined) throw new Error("WAV file has no fmt chunk");
	if (data === undefined) throw new Error("WAV file has no data chunk");
	if (format.channels < 1) throw new Error("WAV file has no channels");

	const read = sampleReader(view, format.code, format.bits);
	const bytesPerSample = format.bits / 8;
	const frameSize = bytesPerSample * format.channels;
	const frames = Math.floor(data.size / frameSize);
	const buffer = createStereoBuffer(frames, format.sampleRate);

	for (let i = 0; i < frames; i++) {
		const at = data.offset + i * frameSize;
		const l = read(at);
		buffer.left[i] = l;
		buffer.right[i] = format.channels > 1 ? read(at + bytesPerSample) : l;
	}

	return { buffer, bits: format.bits, channels: format.channels };
}

function sampleReader(view: DataView, code: number, bits: number): (at: number) => number {
	if (code === FORMAT_FLOAT && bits === 32) return (at) => view.getFloat32(at, true);
	if (code === FORMAT_FLOAT && bits === 64) return (at) => view.getFloat64(at, true);
	if (code === FORMAT_PCM) {
		if (bits === 8) return (at) => (view.getUint8(at) - 128) / 128;
		if (bits === 16) return (at) => view.getInt16(at, true) / 0x8000;
		if (bits === 24) {
			return (at) => {
				const value =
					view.getUint8(at) | (view.getUint8(at + 1) << 8) | (view.getInt8(at + 2) << 16);
				return value / 0x800000;
			};
		}
		if (bits === 32) return (at) => view.getInt32(at, true) / 0x80000000;
	}
	throw new Error(`unsupported WAV format (code ${code}, ${bits}-bit)`);
}
