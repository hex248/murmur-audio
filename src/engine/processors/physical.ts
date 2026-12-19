import type { ProcessorFactory } from "../types.ts";

/**
 * Extended Karplus-Strong (Jaffe and Smith): a noise burst circulates in a
 * delay line one period long, losing a little energy and treble each trip.
 */
export const pluckProcessor: ProcessorFactory = (node, env) => {
	const { sampleRate } = env.ctx;
	const frequency = Math.min(node.options.frequency as number, sampleRate / 4);
	const decay = node.options.decay as number;
	const brightness = node.options.brightness as number;
	const pick = node.options.pick as number;
	const period = sampleRate / frequency;

	// loss filter: a two-point weighted average. weight 0.5 is the classic dull
	// string; closer to 1 lets more treble survive each trip
	const w0 = (2 * Math.PI * frequency) / sampleRate;
	const filterGainAt = (w: number) => Math.sqrt(1 - 2 * w * (1 - w) * (1 - Math.cos(w0)));
	// how much the fundamental may lose per trip to fade by 60 dB over the decay time
	const perTrip = 10 ** (-3 / (decay * frequency));
	let weight = 0.5 + brightness * 0.45;
	if (filterGainAt(weight) < perTrip) {
		// the filter alone would kill the note too soon (high notes, long decays), so
		// stretch the decay by easing the filter until it loses exactly enough
		const k = (1 - perTrip * perTrip) / (2 * (1 - Math.cos(w0)));
		weight = (1 + Math.sqrt(Math.max(0, 1 - 4 * k))) / 2;
	}
	const filterDelay = 1 - weight;

	// the rest of the period is split into whole samples and an allpass for the fraction,
	// which keeps high notes in tune
	let whole = Math.floor(period - filterDelay);
	let fraction = period - filterDelay - whole;
	if (fraction < 0.1) {
		whole -= 1;
		fraction += 1;
	}
	whole = Math.max(1, whole);
	const allpass = (1 - fraction) / (1 + fraction);

	// the rest of the loss comes from the loop gain
	const loopGain = Math.min(0.99999, perTrip / filterGainAt(weight));

	const line = new Float32Array(whole);
	let index = 0;
	let previous = 0;
	let allpassIn = 0;
	let allpassOut = 0;

	// excitation: one period of noise, darkened for duller strings, with the pick
	// position notching harmonics as a real pluck point does
	const burstLength = Math.max(1, Math.round(period));
	const burst = new Float32Array(burstLength);
	let smooth = 0;
	const smoothing = 0.2 + brightness * 0.8;
	for (let i = 0; i < burstLength; i++) {
		smooth += (env.random.bipolar() - smooth) * smoothing;
		burst[i] = smooth;
	}
	const pickOffset = Math.round(pick * burstLength);
	if (pickOffset > 0) {
		for (let i = burstLength - 1; i >= pickOffset; i--) burst[i] -= burst[i - pickOffset];
	}
	const mean = burst.reduce((sum, v) => sum + v, 0) / burstLength;
	let peak = 0;
	for (let i = 0; i < burstLength; i++) {
		burst[i] -= mean;
		peak = Math.max(peak, Math.abs(burst[i]));
	}
	// the same strength whatever the brightness and pick, peaking around -3 dBFS
	if (peak > 0) for (let i = 0; i < burstLength; i++) burst[i] *= 0.7 / peak;
	let frame = 0;

	return {
		process(_inputs, output, frames) {
			for (let i = 0; i < frames; i++) {
				const delayed = line[index];
				const filtered = weight * delayed + (1 - weight) * previous;
				previous = delayed;
				const tuned = allpass * filtered + allpassIn - allpass * allpassOut;
				allpassIn = filtered;
				allpassOut = tuned;

				const excitation = frame < burstLength ? burst[frame] : 0;
				const value = excitation + loopGain * tuned;
				line[index] = value;
				index = (index + 1) % whole;
				frame++;

				output.left[i] = value;
				output.right[i] = value;
			}
		},
	};
};
