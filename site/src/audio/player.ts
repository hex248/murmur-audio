/**
 * Plays rendered buffers through Web Audio. One-shots play on demand; loops
 * keep going and crossfade into each new render, so edits sound continuous.
 * An analyser exposes the output level for the monster's mouth.
 */
export class Player {
	private ctx: AudioContext | null = null;
	private analyser: AnalyserNode | null = null;
	private master: GainNode | null = null;
	private current: { source: AudioBufferSourceNode; gain: GainNode } | null = null;
	private samples = new Float32Array(1024);
	private smoothed = 0;
	// start gently: some examples, like the explosion, are loud
	volume = 0.35;

	/** must be called from a user gesture the first time */
	async unlock(): Promise<void> {
		if (!this.ctx) {
			this.ctx = new AudioContext();
			this.master = this.ctx.createGain();
			this.master.gain.value = this.volume;
			this.analyser = this.ctx.createAnalyser();
			this.analyser.fftSize = 1024;
			this.master.connect(this.analyser);
			this.analyser.connect(this.ctx.destination);
		}
		if (this.ctx.state !== "running") await this.ctx.resume();
	}

	get unlocked(): boolean {
		return this.ctx?.state === "running";
	}

	setVolume(volume: number): void {
		this.volume = volume;
		if (this.master && this.ctx)
			this.master.gain.setTargetAtTime(volume, this.ctx.currentTime, 0.02);
	}

	/** fade: how long the previous sound takes to hand over, quick unless set */
	play(
		left: Float32Array,
		right: Float32Array,
		sampleRate: number,
		loop: boolean,
		fade = 0.03,
	): void {
		const { ctx, master } = this;
		if (!ctx || !master) return;
		const buffer = ctx.createBuffer(2, left.length, sampleRate);
		buffer.copyToChannel(left as Float32Array<ArrayBuffer>, 0);
		buffer.copyToChannel(right as Float32Array<ArrayBuffer>, 1);

		const source = ctx.createBufferSource();
		source.buffer = buffer;
		source.loop = loop;
		const gain = ctx.createGain();
		source.connect(gain).connect(master);

		// loops fade in over the handover; one-shots start at full level
		const now = ctx.currentTime;
		gain.gain.setValueAtTime(loop ? 0 : 1, now);
		if (loop) gain.gain.linearRampToValueAtTime(1, now + fade);
		this.fadeOut(fade);
		source.start(now);
		this.current = { source, gain };
		source.onended = () => {
			if (this.current?.source === source) this.current = null;
		};
	}

	stop(): void {
		this.fadeOut(0.15);
	}

	get playing(): boolean {
		return this.current !== null;
	}

	private fadeOut(seconds: number): void {
		const { ctx, current } = this;
		if (!ctx || !current) return;
		const now = ctx.currentTime;
		current.gain.gain.cancelScheduledValues(now);
		current.gain.gain.setValueAtTime(current.gain.gain.value, now);
		current.gain.gain.linearRampToValueAtTime(0, now + seconds);
		current.source.stop(now + seconds + 0.02);
		this.current = null;
	}

	/**
	 * Output loudness from 0 to 1, fast to rise and slower to fall like a mouth.
	 * Mapped on a decibel scale from -50 dBFS (closed) to -10 dBFS (wide open), so
	 * quiet ambience still moves the mouth and loud hits open it all the way.
	 */
	level(): number {
		const { analyser } = this;
		if (!analyser) return 0;
		analyser.getFloatTimeDomainData(this.samples);
		let sum = 0;
		for (const v of this.samples) sum += v * v;
		const rms = Math.sqrt(sum / this.samples.length);
		const db = 20 * Math.log10(rms + 1e-9);
		const target = Math.min(1, Math.max(0, (db + 50) / 40));
		this.smoothed += (target - this.smoothed) * (target > this.smoothed ? 0.6 : 0.15);
		return this.smoothed;
	}
}

export const player = new Player();
