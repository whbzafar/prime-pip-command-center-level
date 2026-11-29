#!/bin/bash
# One-time setup for a fresh Ubuntu server (Oracle Cloud Always Free, or any VPS). Run as: curl -fsSL <raw url> | sudo bash
set -e
REPO="${REPO:-https://github.com/whbzafar/prime-pip-command-center-level.git}"; DIR=/opt/primepipfx
apt-get update -y && apt-get install -y ca-certificates curl git ufw cron
command -v docker >/dev/null || curl -fsSL https://get.docker.com | sh
# swap file so a build never runs out of memory
[ -f /swapfile ] || { fallocate -l 4G /swapfile && chmod 600 /swapfile && mkswap /swapfile && swapon /swapfile && echo '/swapfile none swap sw 0 0' >> /etc/fstab; }
# open web ports (Oracle images also ship iptables rules that block 80/443)
iptables -I INPUT -p tcp --dport 80 -j ACCEPT 2>/dev/null || true; iptables -I INPUT -p tcp --dport 443 -j ACCEPT 2>/dev/null || true
command -v netfilter-persistent >/dev/null && netfilter-persistent save || true
[ -d $DIR/.git ] || git clone "$REPO" $DIR
cd $DIR
[ -f .env ] || { cp deploy/env.example .env; echo ">>> Edit $DIR/.env (paste the secrets from Render), then run:  cd $DIR && docker compose up -d --build"; }
chmod +x deploy/*.sh
( crontab -l 2>/dev/null | grep -v primepipfx-backup; echo "30 3 * * * $DIR/deploy/backup.sh # primepipfx-backup" ) | crontab -
systemctl enable docker
echo "Setup finished."
