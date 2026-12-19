import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// the site runs murmur straight from the library source, so it always matches the code
const library = fileURLToPath(new URL("../src/index.ts", import.meta.url));

export default defineConfig({
	plugins: [react(), tailwindcss()],
	resolve: {
		alias: { "murmur-audio": library },
	},
	worker: { format: "es" },
	server: {
		// the example sounds live in the repo root, one level up
		fs: { allow: [".."] },
	},
});
