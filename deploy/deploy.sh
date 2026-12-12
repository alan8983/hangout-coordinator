#!/bin/sh
# Deploy committed HEAD to the Oracle VM (Alpha): sh deploy/deploy.sh
# Config lives on the VM only, in ~/hangout-data/env (see deploy/alpha.env for the template).
set -e
git archive --format=tar HEAD | ssh oci 'set -e
mkdir -p ~/hangout-coordinator ~/hangout-data ~/.config/systemd/user
cd ~/hangout-coordinator && tar -x
[ -f ~/hangout-data/env ] || cp deploy/alpha.env ~/hangout-data/env
PATH=~/opt/node-v22.22.1-linux-arm64/bin:$PATH npm ci --omit=dev --ignore-scripts --silent  # native deps ship prebuilds; the VM has no compiler
cp deploy/hangout.service ~/.config/systemd/user/
systemctl --user daemon-reload
systemctl --user enable hangout --quiet
systemctl --user restart hangout
sleep 2; curl -sf localhost:3490/healthz && echo " deployed"'
