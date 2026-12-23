#!/bin/sh
# Deploy committed HEAD to the Oracle VM (Alpha): sh deploy/deploy.sh
# Config lives on the VM only, in ~/pal-bridge-data/env (see deploy/alpha.env for the template).
set -e
git archive --format=tar HEAD | ssh oci 'set -e
mkdir -p ~/pal-bridge ~/pal-bridge-data ~/.config/systemd/user
cd ~/pal-bridge && tar -x
[ -f ~/pal-bridge-data/env ] || cp deploy/alpha.env ~/pal-bridge-data/env
PATH=~/opt/node-v22.22.1-linux-arm64/bin:$PATH npm ci --omit=dev --ignore-scripts --silent  # native deps ship prebuilds; the VM has no compiler
cp deploy/pal-bridge.service ~/.config/systemd/user/
systemctl --user daemon-reload
systemctl --user enable pal-bridge --quiet
systemctl --user restart pal-bridge
sleep 2; curl -sf localhost:3490/healthz && echo " deployed"'
