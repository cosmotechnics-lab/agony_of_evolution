#!/usr/bin/env python3
"""Homeostasis 調整版のためのローカルサーバー。

このフォルダーを http://localhost:8000/ で配信し、index2.html のプリセットを
parameter.txt に直接保存できるようにする（ファイル選択のダイアログは出ない）。

使い方:
    cd Homeostasis
    python3 serve.py
    # → ブラウザで http://localhost:8000/index2.html を開く（Ctrl+C で終了）

書き込めるのは同じフォルダーの parameter.txt だけ。自分のマシンからの接続（127.0.0.1）だけを受け付ける。
"""
import http.server
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
PARAM = os.path.join(HERE, "parameter.txt")
PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 8000
MAX_BYTES = 200_000


class Handler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=HERE, **kwargs)

    def end_headers(self):
        if self.path.split("?")[0] == "/parameter.txt":
            self.send_header("Cache-Control", "no-store")
            self.send_header("X-Homeostasis-Save", "1")
        super().end_headers()

    def do_POST(self):
        if self.path.split("?")[0] != "/parameter.txt":
            self.send_error(404)
            return
        n = int(self.headers.get("Content-Length") or 0)
        if n <= 0 or n > MAX_BYTES:
            self.send_error(413)
            return
        body = self.rfile.read(n).decode("utf-8")
        try:
            data = json.loads(body)
            if not isinstance(data, dict) or not isinstance(data.get("slots"), list):
                raise ValueError("slots がない")
        except ValueError:
            self.send_error(400, "parameter.txt の形式ではありません")
            return
        tmp = PARAM + ".tmp"
        with open(tmp, "w", encoding="utf-8") as f:
            f.write(body)
        os.replace(tmp, PARAM)
        self.send_response(204)
        self.end_headers()


if __name__ == "__main__":
    if not os.path.exists(PARAM):
        with open(PARAM, "w", encoding="utf-8") as f:
            f.write(json.dumps({"app": "Homeostasis", "version": 1, "slots": [None, None, None]}, indent=2) + "\n")
    srv = http.server.ThreadingHTTPServer(("127.0.0.1", PORT), Handler)
    print(f"http://localhost:{PORT}/index2.html を開いてください（終了は Ctrl+C）")
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        pass
