#!/usr/bin/env bash
set -euo pipefail

ubuntu_sources=/etc/apt/sources.list.d/ubuntu.sources
if [[ "${GITHUB_ACTIONS:-}" != true || "${RUNNER_OS:-}" != Linux || ! -r "$ubuntu_sources" ]]; then
  exec npx --no-install playwright install --with-deps "$@"
fi

# The hosted image also configures third-party feeds unrelated to Playwright.
# APT must still verify Ubuntu metadata while installing the browser libraries.
source_directory="$(mktemp -d "${RUNNER_TEMP}/iva-playwright-apt.XXXXXXXX")"
apt_settings=
cleanup() {
  if [[ -n "$apt_settings" ]]; then sudo rm -f -- "$apt_settings"; fi
  rm -f -- "$source_directory/ubuntu.sources"
  rmdir -- "$source_directory"
}
trap cleanup EXIT
chmod 0755 "$source_directory"
ln -s "$ubuntu_sources" "$source_directory/ubuntu.sources"
apt_settings="$(sudo mktemp /etc/apt/apt.conf.d/99-iva-playwright-XXXXXXXX)"
sudo tee "$apt_settings" >/dev/null <<APT
Dir::Etc::sourcelist "/dev/null";
Dir::Etc::sourceparts "$source_directory";
Acquire::Retries "3";
APT

npx --no-install playwright install --with-deps "$@"
