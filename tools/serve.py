"""Local server: python3 tools/serve.py [port]  ->  http://localhost:8000"""
import functools, http.server, sys
from pathlib import Path
class Handler(http.server.SimpleHTTPRequestHandler):
    extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map, '.js': 'text/javascript', '.json': 'application/json', '.woff': 'font/woff'}
    def end_headers(self):
        self.send_header('Cache-Control', 'no-cache'); super().end_headers()
port = int(sys.argv[1]) if len(sys.argv) > 1 else 8000
print(f'Hearth Library: http://localhost:{port}')
http.server.ThreadingHTTPServer(('127.0.0.1', port), functools.partial(Handler, directory=str(Path(__file__).resolve().parent.parent))).serve_forever()
