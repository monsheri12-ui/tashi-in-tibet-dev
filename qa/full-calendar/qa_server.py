from functools import lru_cache
from http.server import ThreadingHTTPServer, BaseHTTPRequestHandler
from http.client import HTTPException
from pathlib import Path
from urllib.parse import urlsplit, unquote, parse_qs
from urllib.parse import quote
from urllib.request import Request, urlopen
import json
import mimetypes
import os
import re
import sys

here = Path(__file__).resolve().parent
outputs = here.parents[1] / "outputs"
builds = {"before": outputs / "Tashi-dialogues-2026-12-04", "tested": outputs / "Tashi-release-ready-2026-12-04"}


@lru_cache(maxsize=384)
def fetch(site, asset):
    req = Request(f"https://monsheri12-ui.github.io/{site}/{asset}",headers={"User-Agent":"Tashi-release-QA"})
    for attempt in range(3):
        try:
            with urlopen(req,timeout=27) as stream:
                return stream.read()
        except (OSError,HTTPException):
            if attempt==2:
                raise


class Handler(BaseHTTPRequestHandler):
    def send_bytes(self, data, mime, cache=False):
        self.send_response(200)
        self.send_header("Content-Type", mime)
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", "public, max-age=3600" if cache else "no-store")
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self):
        uri = urlsplit(self.path)
        match = re.fullmatch(r"/report/([A-Za-z0-9_-]+)",uri.path)
        if match:
            record=here/(match[1]+'.json')
            if record.is_file():
                self.send_bytes(record.read_bytes(),'application/json')
            else:
                self.send_error(404)
            return
        parts = unquote(uri.path).strip("/").split("/", 2)
        if uri.path in ("/week.html", "/week.js", "/probe.html"):
            selected = here / parts[0]
        elif len(parts) == 3 and parts[0] in builds and parts[1] in ("game", "game-developer"):
            folder = builds[parts[0]] / parts[1]
            selected = folder / (parts[2] or "index.html")
            if folder not in selected.resolve().parents:
                self.send_error(404);return
        else:
            self.send_error(404);return
        if os.environ.get("READY_WEEK_PUBLIC") and parts[0] in builds:
            site = "tashi-in-tibet" if parts[1] == "game" else "tashi-in-tibet-dev"
            asset = quote(parts[2] or "index.html")
            try:
                body = fetch(site,asset)
            except (OSError,HTTPException) as error:
                self.send_error(502,str(error));return
        else:
            if not selected.is_file():
                self.send_error(404);return
            body = selected.read_bytes()
        if selected.name == "game-29.js" and "learn=1" in uri.query:
            cut = body.rfind(b"})();")
            body = body[:cut] + (here / "readback.js").read_bytes() + b"\n" + body[cut:]
        elif selected.name == "game-29.js" and "art=1" in uri.query:
            cut = body.rfind(b"})();")
            body = body[:cut] + (here / "artbook_qa.js").read_bytes() + b"\n" + body[cut:]
        elif selected.name == "index.html":
            config=parse_qs(uri.query)
            if "learn" in config:
                body = re.sub(rb'(assets/js/game-29\.js\?v=[^"]+)', rb'\1&learn=1', body)
                clock=(here/'animation-clock.js').read_bytes()
                body=body.replace(b'<head>',b'<head><script>'+clock+b'</script>',1)
            if "art" in config:
                body = re.sub(rb'(assets/js/game-29\.js\?v=[^"]+)', rb'\1&art=1', body)
            if config.get("storage")==["denied"]:
                guard=b"""<script>
                for(const name of ['getItem','setItem','removeItem']){
                  const normal=Storage.prototype[name];
                  Storage.prototype[name]=function(key,...args){
                    if(String(key).startsWith('tibetan-fox-working-week-v1'))throw new DOMException('Test: blocked writes and reads','SecurityError');
                    return normal.call(this,key,...args);
                  };
                }
                </script>"""
                body=body.replace(b"<head>",b"<head>"+guard,1)
        self.send_bytes(body,mimetypes.guess_type(str(selected))[0] or "application/octet-stream",cache=parts[0] in builds and selected.name not in ('index.html','game-29.js'))

    def do_POST(self):
        match = re.fullmatch(r"/report/([A-Za-z0-9_-]+)",self.path)
        if not match:
            self.send_error(404);return
        body = self.rfile.read(int(self.headers["Content-Length"]))
        json.loads(body)
        report = here / (match[1]+".json")
        pending = report.with_suffix('.new')
        pending.write_bytes(body)
        pending.replace(report)
        self.send_bytes(b"ok","text/plain")

    def log_message(self,*args):
        pass


if __name__=="__main__":
    print("Isolated release browser server",flush=True)
    ThreadingHTTPServer(("127.0.0.1",int(sys.argv[1]) if len(sys.argv)>1 else 58428),Handler).serve_forever()
