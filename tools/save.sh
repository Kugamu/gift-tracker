#!/usr/bin/env bash
# Зберігає d/*.json у гілку data одним комітом, без історії. $1 — адреса репозиторію
set -e
cd d
rm -rf .git
git init -q
git checkout -q -b data
git add market.json stats.json
if [ -f alerts.json ]; then git add alerts.json; fi
if [ -f report.json ]; then git add report.json; fi
if [ -f cfg.json ]; then git add cfg.json; fi
if [ -f hist.json ]; then git add hist.json; fi
if [ -f my.enc ]; then git add my.enc; fi
if [ -f app.enc ]; then git add app.enc; fi
if [ -f upg.json ]; then git add upg.json; fi
if [ -f mods.json ]; then git add mods.json; fi
git -c user.name="github-actions[bot]" -c user.email="41898282+github-actions[bot]@users.noreply.github.com" commit -qm "Дані ринку"
for i in 1 2 3; do git push -qf "$1" data && exit 0; sleep $((i*5)); done
echo "дані не збереглися"; exit 1
