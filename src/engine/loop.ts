import { createStereoBuffer, type StereoBuffer } from "../buffer.ts";
import { type LimiterOptions, limit } from "./limiter.ts";

/**
 * Fold a longer render into a seamless loop of `frames` samples.
 *
 * `source` holds `preroll + frames + crossfade` samples. The preroll is
 * dropped so reverbs and drifting layers have settled, and the extra tail is
 * crossfaded over the start: playing the loop end to start continues exactly
 * as the original render did.
 */
export function foldLoop(
	source: StereoBuffer,
	frames: number,
	crossfade: number,
	preroll: number,
): StereoBuffer {
	if (source.frames < preroll + frames + crossfade) {
		throw new RangeError("loop source is shorter than preroll, length and crossfade combined");
	}
	if (crossfade > frames) throw new RangeError("loop crossfade can't be longer than the loop");

	const out = createStereoBuffer(frames, source.sampleRate);
	out.left.set(source.left.subarray(preroll, preroll + frames));
	out.right.set(source.right.subarray(preroll, preroll + frames));

	// equal-power fade, which keeps the level steady for ambience and noise
	for (let i = 0; i < crossfade; i++) {
		const t = ((i + 0.5) / crossfade) * (Math.PI / 2);
		const fadeIn = Math.sin(t);
		const fadeOut = Math.cos(t);
		const tail = preroll + frames + i;
		out.left[i] = out.left[i] * fadeIn + source.left[tail] * fadeOut;
		out.right[i] = out.right[i] * fadeIn + source.right[tail] * fadeOut;
	}
	return out;
}

/**
 * Limit a loop as if it repeats, so gain changes near the seam match on both
 * sides. The loop is tiled three times, limited, and the middle copy kept.
 */
export function limitLoop(loop: StereoBuffer, options: LimiterOptions = {}): void {
	const { frames } = loop;
	if (frames === 0) return;
	const tiled = createStereoBuffer(frames * 3, loop.sampleRate);
	for (let copy = 0; copy < 3; copy++) {
		tiled.left.set(loop.left, copy * frames);
		tiled.right.set(loop.right, copy * frames);
	}
	limit(tiled, options);
	loop.left.set(tiled.left.subarray(frames, frames * 2));
	loop.right.set(tiled.right.subarray(frames, frames * 2));
}
