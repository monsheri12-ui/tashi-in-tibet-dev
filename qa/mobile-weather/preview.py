"""Serve the candidate JS and CSS against untouched, current Pages assets in CI."""
from http.server import BaseHTTPRequestHandler,ThreadingHTTPServer
from urllib.request import urlopen
from urllib.parse import urlparse
from pathlib import Path
from threading import Thread
from functools import lru_cache
import mimetypes
DIR=Path(__file__).resolve().parent

def serve():
 class Proxy(BaseHTTPRequestHandler):
    @lru_cache(maxsize=1536)
    def read_asset(path):
        live='https://monsheri12-ui.github.io/tashi-in-tibet/'
        with urlopen(live+path,timeout=75) as resp:
            data=resp.read();mime=resp.headers.get('Content-Type','application/octet-stream')
        if path=='assets/js/game-16.js':data=(DIR/'preview-shell.js').read_bytes()
        if path=='assets/journey-layout.css':data+= (DIR/'narrow.css').read_bytes()
        return data,mime
    def do_GET(self):
        path=urlparse(self.path).path.lstrip('/')
        if not path:
            with urlopen('https://foxsaywawa.tilda.ws/tashi-in-tibet',timeout=60) as r: data=r.read()
            data=data.replace(b'https://monsheri12-ui.github.io/tashi-in-tibet/',b'http://127.0.0.1:8383/game/');mime='text/html; charset=utf-8'
        elif path.startswith('game/'):
            try:data,mime=Proxy.read_asset(path[5:] or 'index.html')
            except Exception:
                self.send_error(404);return
        else:self.send_error(404);return
        self.send_response(200);self.send_header('Content-Type',mime);self.send_header('Content-Length',str(len(data)));self.end_headers()
        self.wfile.write(data)
    def log_message(self,*args):pass
 server=ThreadingHTTPServer(('127.0.0.1',8383),Proxy)
 Thread(target=server.serve_forever,daemon=True).start()
 return server
