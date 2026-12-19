/** Flags that never take a value. */
const BOOLEAN_FLAGS = new Set(["watch", "no-limiter", "loop", "json", "help", "version"]);

const SHORT_NAMES: Record<string, string> = { o: "out", h: "help", v: "version" };

export interface ParsedArgs {
	positionals: string[];
	/** every value given for each option, in order */
	options: Map<string, string[]>;
	flags: Set<string>;
}

/** Split argv into positionals, `--name value` / `--name=value` options and boolean flags. */
export function parseArgs(argv: readonly string[]): ParsedArgs {
	const parsed: ParsedArgs = { positionals: [], options: new Map(), flags: new Set() };

	for (let i = 0; i < argv.length; i++) {
		const token = argv[i];
		if (token === "--") {
			parsed.positionals.push(...argv.slice(i + 1));
			break;
		}

		const long = token.startsWith("--") ? token.slice(2) : undefined;
		const short = !long && /^-[a-z]$/i.test(token) ? SHORT_NAMES[token.slice(1)] : undefined;
		if (long === undefined && short === undefined) {
			if (/^-[a-z]$/i.test(token)) throw new Error(`unknown option "${token}"`);
			parsed.positionals.push(token);
			continue;
		}

		const raw = long ?? (short as string);
		const equals = raw.indexOf("=");
		const name = equals === -1 ? raw : raw.slice(0, equals);
		if (BOOLEAN_FLAGS.has(name)) {
			if (equals !== -1) throw new Error(`--${name} does not take a value`);
			parsed.flags.add(name);
			continue;
		}

		let value: string | undefined;
		if (equals !== -1) {
			value = raw.slice(equals + 1);
		} else {
			value = argv[i + 1];
			// negative numbers such as "-6" are values, not options
			if (value === undefined || (value.startsWith("-") && !/^-[\d.]/.test(value))) {
				throw new Error(`--${name} needs a value`);
			}
			i++;
		}
		const values = parsed.options.get(name) ?? [];
		values.push(value);
		parsed.options.set(name, values);
	}

	return parsed;
}

/** "drip-rate" to "dripRate", so flags can be written in kebab case. */
export function camelCase(name: string): string {
	return name.replace(/-([a-z0-9])/g, (_, letter: string) => letter.toUpperCase());
}

/** "dripRate" to "drip-rate". */
export function kebabCase(name: string): string {
	return name.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`);
}
