// Linux: start DeTrim through a small launcher. On systems that block the Chromium sandbox
// (Ubuntu 24.04 and newer restrict user namespaces) and where the setuid helper is not available,
// for example inside an AppImage, it adds --no-sandbox so the app opens instead of crashing.
const fs = require('fs'), path = require('path');
exports.default = async ctx => {
  if (ctx.electronPlatformName !== 'linux') return;
  const name = ctx.packager.executableName, exe = path.join(ctx.appOutDir, name);
  if (!fs.existsSync(exe) || fs.existsSync(exe + '-bin')) return;
  fs.renameSync(exe, exe + '-bin');
  fs.writeFileSync(exe, `#!/bin/bash
HERE="$(dirname "$(readlink -f "$0")")"
ARGS=()
if [ ! -u "$HERE/chrome-sandbox" ] && [ "$(cat /proc/sys/kernel/apparmor_restrict_unprivileged_userns 2>/dev/null)" = "1" ]; then ARGS+=(--no-sandbox); fi
exec "$HERE/${name}-bin" "\${ARGS[@]}" "$@"
`, {mode: 0o755});
};
