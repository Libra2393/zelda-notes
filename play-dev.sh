#!/bin/sh
# Play Longshot with this folder linked in (not copied): save a file here and the running game reloads the mod within
# about 2 seconds. A change to mod.toml still needs the game closed and this run again.
#   ./play-dev.sh                 the console profile
#   ./play-dev.sh <profile dir>   another profile (the PC one)
# Uses the build-linux builder, built from local/mark-build (Porter crash fix, placements scale/rotation, merged upstream) and its source tree.
here=$(cd "$(dirname "$0")" && pwd)
profile=${1:-"$HOME/Games/LongshotProfile-console"}
# A copy of this mod in the profile's own mods folder claims the same id, and then neither loads: say so and stop.
for copy in "$profile/mods/local~zelda-notes" "$profile/mods/zelda-notes"; do
  if [ -e "$copy" ]; then
    echo "A copy of Zelda Notes is in the profile: $copy" >&2
    echo "Move it out of the mods folder (it blocks the linked one), then run this again." >&2
    exit 1
  fi
done
export LONGSHOT_ROOT="$HOME/LongshotSetup/Longshot-src"
exec "$HOME/LongshotSetup/Longshot-src/build-linux/longshot-builder" mod --profile "$profile" run "$here"
