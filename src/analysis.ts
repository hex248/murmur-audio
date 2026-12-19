import type { StereoBuffer } from "./buffer.ts";

const SILENCE_DB = -60;
const CLIP_LEVEL = 0.999;

export interface DecayTimes {
	/** seconds from the loudest moment until the level is 20, 40 and 60 dB lower; null if it never gets there */
	db20: number | null;
	db40: number | null;
	db60: number | null;
}

export interface Analysis {
	duration: number;
	sampleRate: number;
	/** highest sample level in dBFS */
	peak: number;
	/** when the peak happens, in seconds */
	peakTime: number;
	/** average level in dBFS */
	rms: number;
	/** integrated loudness (ITU-R BS.1770) in LUFS; null for silence */
	loudness: number | null;
	/** spectral centroid in Hz: higher sounds brighter; null for silence */
	brightness: number | null;
	decay: DecayTimes;
	/** seconds of silence (below -60 dBFS) at the start and end */
	leadingSilence: number;
	trailingSilence: number;
	/** share of the file below -60 dBFS, from 0 to 1 */
	silentShare: number;
	/** samples at or above full scale */
	clippedSamples: number;
	/** largest average offset from zero across channels */
	dcOffset: number;
	/** 1 is mono, 0 is unrelated channels, -1 is channels in opposite phase */
	stereoCorrelation: number;
	/** plain-language problems worth fixing */
	warnings: string[];
}

const toDb = (amplitude: number) =>
	amplitude > 0 ? 20 * Math.log10(amplitude) : Number.NEGATIVE_INFINITY;

/** Measure a buffer so an agent can check a sound it can't hear. */
export function analyze(buffer: StereoBuffer): Analysis {
	const { left, right, frames, sampleRate } = buffer;
	const duration = frames / sampleRate;

	let peakValue = 0;
	let peakFrame = 0;
	let sumSquares = 0;
	let sumL = 0;
	let sumR = 0;
	let sumLR = 0;
	let sumLL = 0;
	let sumRR = 0;
	let clippedSamples = 0;
	for (let i = 0; i < frames; i++) {
		const l = left[i];
		const r = right[i];
		const level = Math.max(Math.abs(l), Math.abs(r));
		if (level > peakValue) {
			peakValue = level;
			peakFrame = i;
		}
		if (Math.abs(l) >= CLIP_LEVEL) clippedSamples++;
		if (Math.abs(r) >= CLIP_LEVEL) clippedSamples++;
		sumSquares += l * l + r * r;
		sumL += l;
		sumR += r;
		sumLR += l * r;
		sumLL += l * l;
		sumRR += r * r;
	}

	const rmsValue = frames > 0 ? Math.sqrt(sumSquares / (frames * 2)) : 0;
	const dcOffset = frames > 0 ? Math.max(Math.abs(sumL / frames), Math.abs(sumR / frames)) : 0;
	const correlationDenominator = Math.sqrt(sumLL * sumRR);
	const stereoCorrelation = correlationDenominator > 0 ? sumLR / correlationDenominator : 1;

	const windows = windowLevels(buffer, 0.01);
	const silent = windows.map((level) => toDb(level) < SILENCE_DB);
	const windowSeconds = 0.01;
	const leading = silent.findIndex((s) => !s);
	const trailing = [...silent].reverse().findIndex((s) => !s);
	const allSilent = leading === -1;

	const analysis: Analysis = {
		duration,
		sampleRate,
		peak: toDb(peakValue),
		peakTime: peakFrame / sampleRate,
		rms: toDb(rmsValue),
		loudness: allSilent ? null : integratedLoudness(buffer),
		brightness: allSilent ? null : spectralCentroid(buffer),
		decay: decayTimes(windows, windowSeconds),
		leadingSilence: allSilent ? duration : Math.min(duration, leading * windowSeconds),
		trailingSilence: allSilent ? duration : Math.min(duration, trailing * windowSeconds),
		silentShare: windows.length > 0 ? silent.filter(Boolean).length / windows.length : 1,
		clippedSamples,
		dcOffset,
		stereoCorrelation,
		warnings: [],
	};
	analysis.warnings = warningsFor(analysis);
	return analysis;
}

function warningsFor(a: Analysis): string[] {
	const warnings: string[] = [];
	if (a.loudness === null) {
		warnings.push("the file is silent");
		return warnings;
	}
	if (a.clippedSamples > 0) warnings.push(`${a.clippedSamples} samples are clipped at full scale`);
	if (a.dcOffset > 0.01)
		warnings.push(`DC offset of ${a.dcOffset.toFixed(3)}; a highpass around 20 Hz removes it`);
	if (a.loudness < -40) warnings.push(`very quiet at ${a.loudness.toFixed(1)} LUFS`);
	if (a.loudness > -8) warnings.push(`very loud at ${a.loudness.toFixed(1)} LUFS`);
	if (a.leadingSilence > 0.1)
		warnings.push(`${a.leadingSilence.toFixed(2)} s of silence at the start`);
	if (a.trailingSilence > 0.5)
		warnings.push(`${a.trailingSilence.toFixed(2)} s of silence at the end`);
	if (a.stereoCorrelation < -0.2) warnings.push("channels are out of phase and may cancel in mono");
	return warnings;
}

/** rms level of consecutive windows, louder channel wins */
function windowLevels(buffer: StereoBuffer, seconds: number): number[] {
	const size = Math.max(1, Math.round(seconds * buffer.sampleRate));
	const levels: number[] = [];
	for (let start = 0; start < buffer.frames; start += size) {
		const end = Math.min(buffer.frames, start + size);
		let l = 0;
		let r = 0;
		for (let i = start; i < end; i++) {
			l += buffer.left[i] ** 2;
			r += buffer.right[i] ** 2;
		}
		levels.push(Math.sqrt(Math.max(l, r) / (end - start)));
	}
	return levels;
}

function decayTimes(levels: number[], windowSeconds: number): DecayTimes {
	let peakIndex = 0;
	for (let i = 1; i < levels.length; i++) if (levels[i] > levels[peakIndex]) peakIndex = i;
	const peakDb = toDb(levels[peakIndex] ?? 0);
	const timeTo = (drop: number): number | null => {
		if (!Number.isFinite(peakDb)) return null;
		for (let i = peakIndex + 1; i < levels.length; i++) {
			if (toDb(levels[i]) <= peakDb - drop) return (i - peakIndex) * windowSeconds;
		}
		return null;
	};
	return { db20: timeTo(20), db40: timeTo(40), db60: timeTo(60) };
}

interface Biquad {
	b0: number;
	b1: number;
	b2: number;
	a1: number;
	a2: number;
}

// k-weighting filters from BS.1770, derived for any sample rate as in libebur128
function kWeighting(sampleRate: number): Biquad[] {
	const shelf = (() => {
		const k = Math.tan((Math.PI * 1681.974450955533) / sampleRate);
		const q = 0.7071752369554196;
		const vh = 10 ** (3.999843853973347 / 20);
		const vb = vh ** 0.4996667741545416;
		const a0 = 1 + k / q + k * k;
		return {
			b0: (vh + (vb * k) / q + k * k) / a0,
			b1: (2 * (k * k - vh)) / a0,
			b2: (vh - (vb * k) / q + k * k) / a0,
			a1: (2 * (k * k - 1)) / a0,
			a2: (1 - k / q + k * k) / a0,
		};
	})();
	const highpass = (() => {
		const k = Math.tan((Math.PI * 38.13547087602444) / sampleRate);
		const q = 0.5003270373238773;
		const a0 = 1 + k / q + k * k;
		return { b0: 1, b1: -2, b2: 1, a1: (2 * (k * k - 1)) / a0, a2: (1 - k / q + k * k) / a0 };
	})();
	return [shelf, highpass];
}

function applyBiquad(input: Float32Array, f: Biquad): Float64Array {
	const out = new Float64Array(input.length);
	let x1 = 0;
	let x2 = 0;
	let y1 = 0;
	let y2 = 0;
	for (let i = 0; i < input.length; i++) {
		const x = input[i];
		const y = f.b0 * x + f.b1 * x1 + f.b2 * x2 - f.a1 * y1 - f.a2 * y2;
		x2 = x1;
		x1 = x;
		y2 = y1;
		y1 = y;
		out[i] = y;
	}
	return out;
}

function integratedLoudness(buffer: StereoBuffer): number | null {
	const filters = kWeighting(buffer.sampleRate);
	const weigh = (channel: Float32Array) => {
		let signal = Float32Array.from(channel);
		for (const f of filters) signal = Float32Array.from(applyBiquad(signal, f));
		return signal;
	};
	const left = weigh(buffer.left);
	const right = weigh(buffer.right);

	const blockSize = Math.round(0.4 * buffer.sampleRate);
	const step = Math.round(0.1 * buffer.sampleRate);
	const blocks: number[] = [];
	const meanSquare = (start: number, end: number) => {
		let sum = 0;
		for (let i = start; i < end; i++) sum += left[i] ** 2 + right[i] ** 2;
		return sum / (end - start);
	};
	if (buffer.frames < blockSize) {
		// shorter than one gating block: measure the whole file
		blocks.push(meanSquare(0, buffer.frames));
	} else {
		for (let start = 0; start + blockSize <= buffer.frames; start += step) {
			blocks.push(meanSquare(start, start + blockSize));
		}
	}

	const lufs = (z: number) => -0.691 + 10 * Math.log10(z);
	const absolute = blocks.filter((z) => z > 0 && lufs(z) > -70);
	if (absolute.length === 0) return null;
	const relativeGate = lufs(absolute.reduce((a, b) => a + b, 0) / absolute.length) - 10;
	const gated = absolute.filter((z) => lufs(z) > relativeGate);
	return lufs(gated.reduce((a, b) => a + b, 0) / gated.length);
}

function spectralCentroid(buffer: StereoBuffer): number | null {
	const size = 2048;
	const hop = 1024;
	const window = new Float64Array(size);
	for (let i = 0; i < size; i++) window[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (size - 1));
	const re = new Float64Array(size);
	const im = new Float64Array(size);
	let weighted = 0;
	let total = 0;

	// frames run half a window past each end, with silence beyond the file, so the
	// first and last moments count fully. otherwise the window fades out the very
	// start, where hits put their brightest content
	for (let start = -size / 2; start < buffer.frames - size / 2; start += hop) {
		for (let i = 0; i < size; i++) {
			const at = start + i;
			const mono = at >= 0 && at < buffer.frames ? (buffer.left[at] + buffer.right[at]) / 2 : 0;
			re[i] = mono * window[i];
			im[i] = 0;
		}
		fft(re, im);
		for (let bin = 1; bin < size / 2; bin++) {
			const power = re[bin] ** 2 + im[bin] ** 2;
			weighted += power * ((bin * buffer.sampleRate) / size);
			total += power;
		}
	}
	return total > 0 ? weighted / total : null;
}

/** in-place iterative radix-2 fft */
function fft(re: Float64Array, im: Float64Array): void {
	const n = re.length;
	for (let i = 1, j = 0; i < n; i++) {
		let bit = n >> 1;
		for (; j & bit; bit >>= 1) j ^= bit;
		j ^= bit;
		if (i < j) {
			[re[i], re[j]] = [re[j], re[i]];
			[im[i], im[j]] = [im[j], im[i]];
		}
	}
	for (let length = 2; length <= n; length <<= 1) {
		const angle = (-2 * Math.PI) / length;
		const stepRe = Math.cos(angle);
		const stepIm = Math.sin(angle);
		for (let start = 0; start < n; start += length) {
			let wRe = 1;
			let wIm = 0;
			for (let k = 0; k < length / 2; k++) {
				const a = start + k;
				const b = a + length / 2;
				const tRe = re[b] * wRe - im[b] * wIm;
				const tIm = re[b] * wIm + im[b] * wRe;
				re[b] = re[a] - tRe;
				im[b] = im[a] - tIm;
				re[a] += tRe;
				im[a] += tIm;
				const nextRe = wRe * stepRe - wIm * stepIm;
				wIm = wRe * stepIm + wIm * stepRe;
				wRe = nextRe;
			}
		}
	}
}
