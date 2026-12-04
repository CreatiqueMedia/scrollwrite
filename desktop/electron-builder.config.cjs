'use strict';
// electron-builder configuration for ScrollWrite Studio. Run through desktop/scripts/package.mjs
// (npm run desktop:build / desktop:dist from the repository root).
//
// Optional environment:
//   SCROLLWRITE_STAGE_DIR    the staged Next.js server (default desktop/.stage/server)
//   SCROLLWRITE_DESKTOP_OUT  where installers go (default desktop/dist)
//   CSC_LINK, CSC_KEY_PASSWORD                         code-signing certificate (macOS Developer ID .p12, or Windows .pfx)
//   APPLE_ID, APPLE_APP_SPECIFIC_PASSWORD, APPLE_TEAM_ID  macOS notarization
const path = require('node:path');

const stageDir = process.env.SCROLLWRITE_STAGE_DIR || path.join(__dirname, '.stage', 'server');
const outDir = process.env.SCROLLWRITE_DESKTOP_OUT || path.join(__dirname, 'dist');
const icon = path.join(__dirname, '..', 'public', 'icon-512.png');
const hasCert = Boolean(process.env.CSC_LINK || process.env.CSC_NAME);
const canNotarize = Boolean(process.env.APPLE_ID && process.env.APPLE_APP_SPECIFIC_PASSWORD && process.env.APPLE_TEAM_ID);

/** @type {import('electron-builder').Configuration} */
module.exports = {
  appId: 'com.creatiquemedia.scrollwrite',
  productName: 'ScrollWrite Studio',
  copyright: 'Copyright © 2026 CreatiqueMedia LLC',
  directories: { output: outDir, buildResources: 'build' },
  files: ['main.cjs', 'preload.cjs', 'lib/**/*', 'package.json'],
  // Programs cannot run from inside app.asar, so FFmpeg and FFprobe stay as real files beside it.
  asarUnpack: ['node_modules/ffmpeg-static/**/*', 'node_modules/ffprobe-static/**/*'],
  extraResources: [
    { from: stageDir, to: 'server', filter: ['**/*'] },
    // electron-builder always drops a copied folder's top-level node_modules, so it is copied as its own entry.
    { from: path.join(stageDir, 'node_modules'), to: 'server/node_modules', filter: ['**/*'] },
    { from: 'THIRD_PARTY_NOTICES.md', to: 'THIRD_PARTY_NOTICES.md' },
  ],
  npmRebuild: false,
  beforePack: './scripts/before-pack.cjs',
  afterPack: './scripts/after-pack.cjs',
  publish: [{ provider: 'github', owner: 'CreatiqueMedia', repo: 'scrollwrite', releaseType: 'draft' }],

  mac: {
    icon,
    category: 'public.app-category.video',
    target: [
      { target: 'dmg', arch: ['x64', 'arm64'] },
      // electron-updater updates a Mac app from the zip, so it is published beside the dmg.
      { target: 'zip', arch: ['x64', 'arm64'] },
    ],
    hardenedRuntime: true,
    gatekeeperAssess: false,
    entitlements: 'build/entitlements.mac.plist',
    entitlementsInherit: 'build/entitlements.mac.plist',
    // Without a Developer ID certificate the app is ad-hoc signed (Apple Silicon refuses unsigned code entirely).
    identity: hasCert ? undefined : '-',
    notarize: canNotarize,
  },
  dmg: {
    artifactName: 'ScrollWrite-Studio-${version}-${arch}.${ext}',
  },
  win: {
    icon,
    target: [{ target: 'nsis', arch: ['x64'] }],
  },
  nsis: {
    oneClick: false,
    perMachine: false,
    allowToChangeInstallationDirectory: true,
    createDesktopShortcut: true,
    createStartMenuShortcut: true,
    shortcutName: 'ScrollWrite Studio',
    artifactName: 'ScrollWrite-Studio-Setup-${version}.${ext}',
  },
};
