function assertFinite(value: number, unit: string): void {
	if (!Number.isFinite(value)) {
		throw new RangeError(`${unit} must be a finite number, got ${value}`);
	}
}

/** A frequency in hertz. Create with `hz()`. */
export class Frequency {
	readonly unit = "hz";
	readonly hz: number;

	constructor(hz: number) {
		assertFinite(hz, "frequency");
		this.hz = hz;
	}

	times(factor: number): Frequency {
		return new Frequency(this.hz * factor);
	}

	plus(other: Frequency): Frequency {
		return new Frequency(this.hz + other.hz);
	}

	minus(other: Frequency): Frequency {
		return new Frequency(this.hz - other.hz);
	}

	/** shift by a number of octaves, e.g. `-1` for an octave down */
	octaves(count: number): Frequency {
		return new Frequency(this.hz * 2 ** count);
	}

	/** shift by a number of semitones in equal temperament */
	semitones(count: number): Frequency {
		return new Frequency(this.hz * 2 ** (count / 12));
	}

	/** length of one cycle */
	get period(): Duration {
		return new Duration(1 / this.hz);
	}

	toString(): string {
		return `${this.hz} Hz`;
	}
}

/** A length of time, stored in seconds. Create with `seconds()` or `ms()`. */
export class Duration {
	readonly unit = "seconds";
	readonly seconds: number;

	constructor(seconds: number) {
		assertFinite(seconds, "duration");
		if (seconds < 0) throw new RangeError(`duration cannot be negative, got ${seconds}`);
		this.seconds = seconds;
	}

	get ms(): number {
		return this.seconds * 1000;
	}

	/** number of whole samples at a sample rate */
	samples(sampleRate: number): number {
		return Math.round(this.seconds * sampleRate);
	}

	times(factor: number): Duration {
		return new Duration(this.seconds * factor);
	}

	plus(other: Duration): Duration {
		return new Duration(this.seconds + other.seconds);
	}

	minus(other: Duration): Duration {
		return new Duration(this.seconds - other.seconds);
	}

	toString(): string {
		return `${this.seconds} s`;
	}
}

/** A level in decibels. `db(0)` is unity, `db(-6)` roughly halves the amplitude. */
export class Decibels {
	readonly unit = "db";
	readonly db: number;

	constructor(db: number) {
		// -Infinity is allowed and means silence
		if (Number.isNaN(db) || db === Number.POSITIVE_INFINITY) {
			throw new RangeError(`decibels must be a number below infinity, got ${db}`);
		}
		this.db = db;
	}

	static fromLinear(amplitude: number): Decibels {
		if (!(amplitude >= 0)) throw new RangeError(`amplitude cannot be negative, got ${amplitude}`);
		return new Decibels(20 * Math.log10(amplitude));
	}

	/** amplitude multiplier */
	get linear(): number {
		return 10 ** (this.db / 20);
	}

	plus(other: Decibels): Decibels {
		return new Decibels(this.db + other.db);
	}

	minus(other: Decibels): Decibels {
		return new Decibels(this.db - other.db);
	}

	toString(): string {
		return `${this.db} dB`;
	}
}

/** How often something happens. Create with `perMinute()` or `perSecond()`. */
export class Rate {
	readonly unit = "rate";
	readonly perSecond: number;

	constructor(perSecond: number) {
		assertFinite(perSecond, "rate");
		if (perSecond < 0) throw new RangeError(`rate cannot be negative, got ${perSecond}`);
		this.perSecond = perSecond;
	}

	get perMinute(): number {
		return this.perSecond * 60;
	}

	/** average time between events */
	get interval(): Duration {
		return new Duration(this.perSecond > 0 ? 1 / this.perSecond : Number.MAX_VALUE);
	}

	times(factor: number): Rate {
		return new Rate(this.perSecond * factor);
	}

	toString(): string {
		return `${this.perMinute}/min`;
	}
}

export const hz = (value: number): Frequency => new Frequency(value);
export const perSecond = (value: number): Rate => new Rate(value);
export const perMinute = (value: number): Rate => new Rate(value / 60);
export const seconds = (value: number): Duration => new Duration(value);
export const ms = (value: number): Duration => new Duration(value / 1000);
export const db = (value: number): Decibels => new Decibels(value);
