#!/bin/bash
# DeTrim .deb removal: command line link and AppArmor profile
if type update-alternatives >/dev/null 2>&1; then update-alternatives --remove 'detrim' '/opt/DeTrim/detrim' 2>/dev/null || true; else rm -f '/usr/bin/detrim'; fi
if [ -f /etc/apparmor.d/detrim ]; then
  if hash apparmor_parser 2>/dev/null; then apparmor_parser -R /etc/apparmor.d/detrim 2>/dev/null || true; fi
  rm -f /etc/apparmor.d/detrim
fi
