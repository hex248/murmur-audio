#!/usr/bin/env bash
# exports the fuzzball from blender (baku) and compresses it for the website.
# writes site/public/models/fuzzball.glb. run from anywhere.
set -eo pipefail
cd "$(dirname "$0")"

session=murmur-monster
ba --session "$session" script fuzzball.js --root "$PWD" --module_paths "$PWD" \
	--params "{\"dir\":\"$PWD\",\"export\":true}" >/dev/null
ba --session "$session" session.shutdown >/dev/null

# meshopt and quantisation, keeping the node tree so the eye and mouth pivots survive
bunx @gltf-transform/cli optimize fuzzball.glb ../../site/public/models/fuzzball.glb \
	--compress meshopt --join false --flatten false --instance false --simplify false \
	--palette false --texture-compress false
rm fuzzball.glb
