#!/bin/bash
# Speaking Coach'u başlatır (macOS). İlk çalıştırmada sanal ortamı kurar.
cd "$(dirname "$0")"
if [ ! -d .venv ]; then
  echo "İlk kurulum yapılıyor..."
  python3 -m venv .venv && .venv/bin/pip install -q -r requirements.txt || exit 1
fi
if [ ! -f .env ] && [ -z "$ANTHROPIC_API_KEY" ]; then
  echo "Uyarı: .env yok. 'cp .env.example .env' yapıp API anahtarını yaz."
fi
exec .venv/bin/python server.py
