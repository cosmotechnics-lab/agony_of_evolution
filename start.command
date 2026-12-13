#!/bin/bash
# ダブルクリックで serve.py を起動し、ブラウザで完成版（index.html）を開く。終了はこのウィンドウで Ctrl+C。
# 調整パネル付きの版は http://localhost:8000/_index.html（tune.command でも開ける）。
cd "$(dirname "$0")"
(sleep 1; open "http://localhost:8000/index.html") &
python3 serve.py
