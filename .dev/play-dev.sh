#!/bin/sh
# Play Longshot with this folder linked in (not copied): save a file here and the running game reloads the mod within
# about 2 seconds. A change to mod.toml still needs the game closed and this run again.
#   ./play-dev.sh                 the console profile
#   ./play-dev.sh <profile dir>   another profile
# Where your Longshot is: set these, or keep the defaults (Libra2393's setup: a builder built from his Longshot branch).
#   LONGSHOT        the Longshot program (a builder, or Longshot itself)
#   LONGSHOT_ROOT   its source tree, when it is a source build
#   LONGSHOT_PROFILE_DIR  the profile played when none is given
here=$(cd "$(dirname "$0")" && pwd)
longshot=${LONGSHOT:-"$HOME/LongshotSetup/Longshot-src/build-linux/longshot-builder"}
profile=${1:-${LONGSHOT_PROFILE_DIR:-"$HOME/Games/LongshotProfile-console"}}
# A copy of this mod in the profile's own mods folder claims the same id, and then neither loads: say so and stop.
for copy in "$profile/mods/local~zelda-notes" "$profile/mods/markt93~zelda-notes" "$profile/mods/libra2393~zelda-notes" "$profile/mods/zelda-notes"; do
  if [ -e "$copy" ]; then
    echo "A copy of Zelda Notes is in the profile: $copy" >&2
    echo "Move it out of the mods folder (it blocks the linked one), then run this again." >&2
    exit 1
  fi
done
export LONGSHOT_ROOT="${LONGSHOT_ROOT:-$HOME/LongshotSetup/Longshot-src}"
exec "$longshot" mod --profile "$profile" run "$here"
