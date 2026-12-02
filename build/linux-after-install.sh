#!/bin/bash
# DeTrim .deb: command line link, sandbox helper and desktop integration
if type update-alternatives >/dev/null 2>&1; then
  if [ -L '/usr/bin/detrim' ] && [ -e '/usr/bin/detrim' ] && [ "$(readlink '/usr/bin/detrim')" != '/etc/alternatives/detrim' ]; then rm -f '/usr/bin/detrim'; fi
  update-alternatives --install '/usr/bin/detrim' 'detrim' '/opt/DeTrim/detrim' 100 || ln -sf '/opt/DeTrim/detrim' '/usr/bin/detrim'
else
  ln -sf '/opt/DeTrim/detrim' '/usr/bin/detrim'
fi
# the Chromium sandbox helper must be owned by root with the setuid bit, or DeTrim cannot start on Ubuntu 24.04 and newer
chown root:root '/opt/DeTrim/chrome-sandbox' 2>/dev/null || true
chmod 4755 '/opt/DeTrim/chrome-sandbox' || true
# AppArmor 4 (Ubuntu 24.04+): allow DeTrim to use user namespaces for its sandbox
if [ -d /etc/apparmor.d ] && [ -f /etc/apparmor.d/abi/4.0 ]; then
  cat > /etc/apparmor.d/detrim <<'PROFILE'
abi <abi/4.0>,
include <tunables/global>
profile detrim /opt/DeTrim/detrim-bin flags=(unconfined) {
  userns,
  include if exists <local/detrim>
}
PROFILE
  if hash apparmor_parser 2>/dev/null; then apparmor_parser --replace --write-cache --skip-read-cache /etc/apparmor.d/detrim 2>/dev/null || true; fi
fi
if hash update-mime-database 2>/dev/null; then update-mime-database /usr/share/mime || true; fi
if hash update-desktop-database 2>/dev/null; then update-desktop-database /usr/share/applications || true; fi
