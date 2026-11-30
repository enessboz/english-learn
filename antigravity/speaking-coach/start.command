#!/bin/bash
set -e

cd "$(dirname "$0")"

echo "🎙️  Speaking Coach başlatılıyor..."

if [ ! -d "node_modules" ]; then
  echo "📦 Bağımlılıklar ilk kez kuruluyor (yaklaşık 20-30 saniye)..."
  npm install
fi

# Tarayıcıyı 3 saniye sonra otomatik aç
(sleep 3 && open "http://localhost:3000") &

npm run dev
