#!/bin/sh
# No, You Go: opens the game full screen, with sound from the first second.
# Put this file next to no-you-go.html.
here=$(cd "$(dirname "$0")" && pwd)
url="file://$(printf %s "$here" | sed 's/%/%25/g; s/ /%20/g; s/#/%23/g; s/?/%3F/g')/no-you-go.html"
flags="--app=$url --start-fullscreen --user-data-dir=$HOME/.no-you-go --autoplay-policy=no-user-gesture-required --no-first-run --no-default-browser-check --hide-crash-restore-bubble"
if [ -d "/Applications/Google Chrome.app" ]; then
  # shellcheck disable=SC2086
  exec "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" $flags
fi
for browser in google-chrome google-chrome-stable chromium chromium-browser microsoft-edge; do
  # shellcheck disable=SC2086
  command -v "$browser" >/dev/null 2>&1 && exec "$browser" $flags
done
echo "Chrome or Edge is needed. Neither was found." >&2
exit 1
