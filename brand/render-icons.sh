#!/usr/bin/env bash
# renders the murmuration icon at every size into icons/, plus favicon.ico.
# needs baku (ba) and imagemagick. run from this folder.
set -eo pipefail
cd "$(dirname "$0")"
mkdir -p icons

session=murmur-icons
light='"light":[0.8879,0.3864,0.5271]'

render() {
	local size=$1 extra=$2
	ba --session "$session" script murmuration.js --root "$PWD" --module_paths "$PWD" \
		--params "{\"out\":\"$PWD/icons/icon-$size.png\",\"size\":$size,$light$extra}" >/dev/null
	echo "icon-$size.png"
}

# full flock for large sizes
for size in 1024 512 256 192 180 128; do render "$size" ""; done
# fewer, larger birds so the flock still reads when small
for size in 64 48 32 16; do render "$size" ',"count":700,"birdScale":2.6'; done

magick icons/icon-16.png icons/icon-32.png icons/icon-48.png icons/favicon.ico
echo "favicon.ico"

ba --session "$session" session.shutdown >/dev/null
