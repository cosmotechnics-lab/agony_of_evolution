#!/usr/bin/env python3
"""Agony of Evolution 調整版のためのローカルサーバー。

このフォルダーを http://localhost:8000/ で配信し、_index.html（調整版）のプリセットを
parameter.txt に直接保存できるようにする（ファイル選択のダイアログは出ない）。

使い方:
    cd agony_of_evolution
    python3 serve.py
    # → 完成版は http://localhost:8000/index.html、調整版は http://localhost:8000/_index.html（Ctrl+C で終了）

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
            self.send_header("X-Agony-Save", "1")
        super().end_headers()

    def send_head(self):
        # 音声の早送り・巻き戻しのため、Range（ファイルの一部だけ要求）に対応する
        rng = self.headers.get("Range")
        path = self.translate_path(self.path)
        if not rng or not os.path.isfile(path):
            return super().send_head()
        try:
            unit, spec = rng.split("=", 1)
            start_s, end_s = spec.split(",")[0].strip().split("-", 1)
            size = os.path.getsize(path)
            if start_s == "":
                start, end = max(0, size - int(end_s)), size - 1
            else:
                start = int(start_s)
                end = int(end_s) if end_s else size - 1
            end = min(end, size - 1)
            if unit.strip() != "bytes" or start > end:
                raise ValueError
        except ValueError:
            self.send_error(416)
            return None
        f = open(path, "rb")
        f.seek(start)
        self.send_response(206)
        self.send_header("Content-Type", self.guess_type(path))
        self.send_header("Content-Range", f"bytes {start}-{end}/{size}")
        self.send_header("Content-Length", str(end - start + 1))
        self.send_header("Accept-Ranges", "bytes")
        self.end_headers()
        self._range_left = end - start + 1
        return f

    def copyfile(self, source, outputfile):
        left = getattr(self, "_range_left", None)
        if left is None:
            return super().copyfile(source, outputfile)
        self._range_left = None
        while left > 0:
            chunk = source.read(min(65536, left))
            if not chunk:
                break
            try:
                outputfile.write(chunk)
            except (BrokenPipeError, ConnectionResetError):
                break
            left -= len(chunk)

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
            f.write(json.dumps({"app": "Agony of Evolution", "version": 1, "slots": [None] * 8}, indent=2) + "\n")
    srv = http.server.ThreadingHTTPServer(("127.0.0.1", PORT), Handler)
    print(f"完成版: http://localhost:{PORT}/index.html　調整版: http://localhost:{PORT}/_index.html（終了は Ctrl+C）")
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        pass
