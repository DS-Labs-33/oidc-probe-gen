#!/usr/bin/env bash
set -e

if [ "$(id -u)" -ne 0 ]; then
  echo "Please run as root: sudo bash $0"
  exit 1
fi

echo "Setting net.core.somaxconn = 65535 in /etc/sysctl.conf..."
if grep -q "net.core.somaxconn" /etc/sysctl.conf; then
  sed -i 's/.*net.core.somaxconn.*/net.core.somaxconn = 65535/' /etc/sysctl.conf
else
  echo "net.core.somaxconn = 65535" >> /etc/sysctl.conf
fi
sysctl -p /etc/sysctl.conf

echo "Setting nofile 65535 in /etc/security/limits.conf..."
for line in "* soft nofile 65535" "* hard nofile 65535" "root soft nofile 65535" "root hard nofile 65535"; do
  if ! grep -Fq "$line" /etc/security/limits.conf; then
    echo "$line" >> /etc/security/limits.conf
  fi
done

echo "Done! Limits applied."
