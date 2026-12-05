"""Serve the unchanged build and the candidate on an isolated test origin."""
from base64 import b64decode
from hashlib import sha256
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from functools import lru_cache
import json
import mimetypes
from pathlib import Path
import re
import sys
from urllib.parse import parse_qs, unquote, urlsplit, quote
from urllib.request import Request, urlopen

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
BUILDS = {
    "before": ROOT / "outputs/Tashi-release-ready-2026-12-04",
    "tested": ROOT / "outputs/Tashi-calendar-visual-2026-12-05",
}
# The remote audit downloads the public baseline to this neutral path.
if (HERE / "fixtures").exists():
    BUILDS = {name: HERE / "fixtures" / name for name in BUILDS}
REPORTS = HERE / "frames"
REMOTE = {"game": "tashi-in-tibet", "game-developer": "tashi-in-tibet-dev"}


@lru_cache(maxsize=430)
def public_asset(edition, asset):
    request=Request("https://monsheri12-ui.github.io/" + REMOTE[edition] + "/" + quote(asset),
        headers={"User-Agent":"Tashi-visual-QA"})
    for attempt in range(3):
        try:
            with urlopen(request,timeout=20) as response:
                return response.read()
        except OSError:
            if attempt==2:
                raise


class Handler(BaseHTTPRequestHandler):
    def send_bytes(self, body, name, cached=False):
        self.send_response(200)
        self.send_header("Content-Type", mimetypes.guess_type(name)[0] or "application/octet-stream")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "public,max-age=300" if cached else "no-store")
        self.end_headers()
        try:
            self.wfile.write(body)
        except (BrokenPipeError, ConnectionResetError):
            pass

    def do_GET(self):
        url = urlsplit(self.path)
        parts = unquote(url.path).strip("/").split("/",2)
        if url.path in ("/visual.html", "/visual.js"):
            selected = HERE / parts[0]
        elif len(parts)==3 and parts[0] in BUILDS and parts[1] in ("game","game-developer"):
            folder = BUILDS[parts[0]] / parts[1]
            selected = folder / (parts[2] or "index.html")
            if folder not in selected.resolve().parents:
                return self.send_error(404)
        else:
            return self.send_error(404)
        if selected.is_file():
            body = selected.read_bytes()
        elif (HERE / "fixtures").exists() and len(parts)==3 and parts[0] in BUILDS:
            try:
                body = public_asset(parts[1],parts[2] or "index.html")
            except OSError:
                return self.send_error(404)
        else:
            return self.send_error(404)
        if parse_qs(url.query).get("visual") == ["1"]:
            if selected.name == "index.html":
                body = re.sub(rb'(assets/js/game-29\.js\?v=[^"]+)', rb'\1&visual=1', body)
            elif selected.name == "game-29.js":
                end = body.rindex(b"})();")
                body = body[:end] + b"\n" + (HERE / "visual-hook.js").read_bytes() + b"\n" + body[end:]
        self.send_bytes(body,selected.name,cached=selected.name not in ("index.html","visual.js","game-29.js"))

    def do_POST(self):
        match = re.fullmatch(r"/record/([a-zA-Z0-9_-]+)/([a-zA-Z0-9_-]+)", self.path)
        size = int(self.headers.get("Content-Length","0"))
        if not match or not 0 < size < 3_000_000:
            return self.send_error(400)
        directory = REPORTS / match[1]
        directory.mkdir(parents=True,exist_ok=True)
        record = json.loads(self.rfile.read(size))
        if "image" in record:
            picture = b64decode(record.pop("image").split(",",1)[1])
            record["imageSha256"] = sha256(picture).hexdigest()
            (directory / (match[2] + ".jpg")).write_bytes(picture)
        target = directory / (match[2] + ".json")
        target.write_text(json.dumps(record,ensure_ascii=False))
        self.send_bytes(b"ok","ok.txt")

    def log_message(self, *args):
        pass


if __name__ == "__main__":
    class Server(ThreadingHTTPServer):
        request_queue_size = 128
    Server(("127.0.0.1",int(sys.argv[1]) if len(sys.argv)>1 else 19847),Handler).serve_forever()
