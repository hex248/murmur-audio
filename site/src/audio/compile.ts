import * as murmur from "murmur-audio";
import { isSoundDefinition, type SoundDefinition } from "murmur-audio";
import { transform } from "sucrase";

/**
 * Turn the TypeScript in the editor into a sound definition. Types are
 * stripped, imports become a `require` that only knows murmur-audio, and the
 * module's default export must be a `define()` result.
 */
export function compileSound(source: string): SoundDefinition {
	let code: string;
	try {
		code = transform(source, { transforms: ["typescript", "imports"], production: true }).code;
	} catch (error) {
		throw new Error(`syntax error: ${message(error)}`);
	}

	const module = { exports: {} as Record<string, unknown> };
	const require = (name: string) => {
		if (name === "murmur-audio") return murmur;
		throw new Error(`only "murmur-audio" can be imported here, not "${name}"`);
	};

	try {
		new Function("require", "module", "exports", code)(require, module, module.exports);
	} catch (error) {
		throw new Error(message(error));
	}

	const sound = module.exports.default;
	if (!isSoundDefinition(sound)) {
		throw new Error("the file needs a default export made with define({ ... })");
	}
	return sound;
}

export function message(error: unknown): string {
	return error instanceof Error ? error.message : String(error);
}
