"""Start the portable game on this computer when direct HTML is unavailable."""
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import webbrowser

FILE = Path(__file__).with_name("A Bell for Two.html")

class GamePage(BaseHTTPRequestHandler):
    def do_GET(self):
        if self.path.split("?", 1)[0] not in ("/", "/index.html"):
            self.send_error(404)
            return
        self.send_response(200)
        self.send_header("Content-Type", "text/html; charset=utf-8")
        self.send_header("Content-Length", str(FILE.stat().st_size))
        self.end_headers()
        with FILE.open("rb") as source:
            while chunk := source.read(1024 * 1024):
                self.wfile.write(chunk)

if __name__ == "__main__":
    with ThreadingHTTPServer(("127.0.0.1", 8764), GamePage) as server:
        print("A Bell for Two  •  http://127.0.0.1:8764/  •  Ctrl+C", flush=True)
        webbrowser.open("http://127.0.0.1:8764/")
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass
