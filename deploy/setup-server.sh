#!/bin/sh
# Prepares a new Ubuntu server. Run once, as root.
set -eu

apt-get update
apt-get install --yes docker.io docker-buildx docker-compose-v2 git

# Building the web app needs more memory than a 1 GB server has.
if [ ! -f /swapfile ]; then
  fallocate -l 2G /swapfile
  chmod 600 /swapfile
  mkswap /swapfile
  swapon /swapfile
  echo "/swapfile none swap sw 0 0" >>/etc/fstab
fi
