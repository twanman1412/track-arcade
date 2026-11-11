#!/usr/bin/env bash
# Builds a self-contained release: one server process that serves the web app.
# Usage: scripts/package-release.sh [version]
set -euo pipefail

RAW_VERSION="${1:-${GITHUB_REF_NAME:-0.0.0}}"
VERSION="${RAW_VERSION#v}"
NAME="track-arcade-${VERSION}"
STAGE="tmp/release/${NAME}"

echo "Building Track Arcade ${VERSION}..."
npx nx run-many -t build

rm -rf "tmp/release"
mkdir -p "${STAGE}/dist/apps"
cp -r dist/apps/server dist/apps/web "${STAGE}/dist/apps/"
cp .env.dist LICENSE "${STAGE}/"
cp docs/guides/server-setup.md "${STAGE}/README.md"

# Production dependencies, pinned to the versions in the workspace lockfile.
node - "${VERSION}" "${STAGE}/package.json" <<'NODE'
const [version, out] = process.argv.slice(2);
const root = require('./package.json');
const runtime = [
  '@nestjs/common', '@nestjs/core', '@nestjs/platform-express', '@nestjs/platform-socket.io',
  '@nestjs/websockets', 'dotenv', 'reflect-metadata', 'rxjs', 'socket.io',
];
const dependencies = Object.fromEntries(runtime.map((name) => [name, JSON.parse(require('fs').readFileSync(`node_modules/${name}/package.json`, 'utf8')).version]));
const pkg = {
  name: 'track-arcade',
  version,
  private: true,
  license: root.license,
  engines: root.engines,
  scripts: { start: 'node --enable-source-maps dist/apps/server/apps/server/src/main.js' },
  dependencies,
};
require('fs').writeFileSync(out, JSON.stringify(pkg, null, 2) + '\n');
NODE

(cd "${STAGE}" && npm install --omit=dev --no-audit --no-fund --loglevel=error)
tar -czf "${NAME}.tar.gz" -C tmp/release "${NAME}"
echo "Created ${NAME}.tar.gz"
