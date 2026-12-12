#!/bin/bash
# ダブルクリックで serve.py を起動し、ブラウザで調整版（index.html）を開く。終了はこのウィンドウで Ctrl+C。
cd "$(dirname "$0")"
(sleep 1; open "http://localhost:8000/index.html") &
python3 serve.py
