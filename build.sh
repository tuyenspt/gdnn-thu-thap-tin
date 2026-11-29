#!/bin/sh
# Gộp toàn bộ mã thành một file dist/TatCa.gs để dán vào trình soạn thảo Apps Script.
cd "$(dirname "$0")"
mkdir -p dist
: > dist/TatCa.gs
for f in Config Util SheetStore Feeds Gemini Serper Collector Social Scoring Setup Notify Api; do
  printf '\n// ===== %s.gs =====\n' "$f" >> dist/TatCa.gs
  cat "src/$f.gs" >> dist/TatCa.gs
done
cp src/appsscript.json dist/appsscript.json
echo "Đã tạo dist/TatCa.gs"
