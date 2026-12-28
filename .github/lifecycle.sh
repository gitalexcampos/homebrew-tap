#!/bin/bash
# Only run on disposable GitHub-hosted Macs. Never touch an existing installation.
set -euo pipefail
[[ "${GITHUB_ACTIONS:-}" == true && "${RUNNER_ENVIRONMENT:-}" == github-hosted && "$RUNNER_OS" == macOS ]]
[[ "$(uname -m)" == "$CPU" ]]
app='/Applications/Oficina CAM.app'
data="$HOME/Library/Application Support/com.alexcampos.oficinacam"
project="$HOME/Documents/Oficina CAM example.ofcam"
id=gitalexcampos/tap/oficina-cam
candidate="$PWD/Casks/oficina-cam.rb"
previous="$RUNNER_TEMP/previous.rb"
[[ ! -e "$app" && ! -e "$data" && ! -e "$project" ]]
mkdir -p "$data" "$HOME/Documents"
printf '%s\n' 'Homebrew preservation check' > "$project"
for name in settings mcp-settings recovery; do
  printf '{"sentinel":"%s"}\n' "$name" > "$data/$name.json"
done
shasum -a 256 "$project" "$data"/*.json > "$RUNNER_TEMP/user-data.txt"
export HOMEBREW_NO_AUTO_UPDATE=1
brew --version

check_app() {
  local info="$app/Contents/Info.plist" expected executable
  expected=$(awk -F'"' '/^  version / {print $2}' "$1")
  test -n "$expected"
  test "$(/usr/libexec/PlistBuddy -c 'Print :CFBundleIdentifier' "$info")" = com.alexcampos.oficinacam
  test "$(/usr/libexec/PlistBuddy -c 'Print :CFBundleShortVersionString' "$info")" = "$expected"
  executable=$(/usr/libexec/PlistBuddy -c 'Print :CFBundleExecutable' "$info")
  lipo -verify_arch "$CPU" "$app/Contents/MacOS/$executable"
  codesign --verify --deep --strict --verbose=2 "$app"
  shasum -a 256 -c "$RUNNER_TEMP/user-data.txt"
  echo "Verified $expected on $CPU"
}

remove_app() {
  brew uninstall --cask "$id"
  [[ ! -e "$app" ]]
  shasum -a 256 -c "$RUNNER_TEMP/user-data.txt"
}

# Test the public command on the published tap. Stage unmerged candidates
# only in the disposable runner's clone, never in the user's Homebrew.
if [[ "$GITHUB_EVENT_NAME" == push && "$CHANGED" == false ]]; then
  brew install --cask "$id"
  check_app "$candidate"
  remove_app
else
  brew tap gitalexcampos/tap
fi
tap="$(brew --repository gitalexcampos/tap)/Casks/oficina-cam.rb"
cp "$previous" "$tap"
brew install --cask "$id"
check_app "$previous"
cp "$candidate" "$tap"
brew upgrade --cask --greedy "$id"
check_app "$candidate"
# Package management and policy approval are distinct. Do not open the
# application or change its quarantine, signature, or macOS settings.
if spctl --assess --type execute --verbose=4 "$app"; then
  echo "Gatekeeper accepted $CPU" >> "$GITHUB_STEP_SUMMARY"
else
  echo "::warning::Gatekeeper did not approve execution on $CPU. Do not bypass macOS security."
  echo "Gatekeeper did not approve $CPU. Installation is not launch approval." >> "$GITHUB_STEP_SUMMARY"
fi
remove_app
echo "Install, upgrade, uninstall and preservation checks passed on $CPU." >> "$GITHUB_STEP_SUMMARY"
