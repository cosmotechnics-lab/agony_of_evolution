#!/bin/bash
# ダブルクリックで serve.py を起動し、ブラウザで調整パネル付きの版（_index.html）を開く。終了はこのウィンドウで Ctrl+C。
cd "$(dirname "$0")"
(sleep 1; open "http://localhost:8000/_index.html") &
python3 serve.py
