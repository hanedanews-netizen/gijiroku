"""Run with python tests/haebaru_calendar.py [extracted demo directory]."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import os
import sys
from threading import Thread
from playwright.sync_api import sync_playwright

root = Path(sys.argv[1]) if len(sys.argv) > 1 else Path(__file__).resolve().parents[1]
handler = partial(SimpleHTTPRequestHandler, directory=str(root))
with ThreadingHTTPServer(('127.0.0.1', 0), handler) as server, sync_playwright() as pw:
    Thread(target=server.serve_forever, daemon=True).start()
    browser = pw.chromium.launch(executable_path=os.getenv('CHROME'))
    for corrupt in (False, True):
        page = browser.new_page()
        if corrupt:
            page.route('**/hdi-text-v2.wasm', lambda route: route.fulfill(
                body=b'broken', content_type='application/wasm'))
        page.goto(f'http://127.0.0.1:{server.server_port}/update-demo/?council=47350')
        result = page.evaluate("""async () => {
          const {initTextRust}=await import('../assets/rust-text.mjs?v=3');
          const {detectErrors}=await import('./err-tools.mjs?v=calendar4');
          await initTextRust();
          const text='令和８年２月２９日、2024年2月29日（金曜日）、１，２３，４５６円、1.2.3人';
          const items=detectErrors(text,{engine:'rust'});
          return [document.documentElement.dataset.hdiErrCalendar,items.map(x=>x.suggestion)];
        }""")
        assert result == ['javascript' if corrupt else 'rust-wasm',
                          [None, '2024年2月29日（木曜日）', '123,456', None]], result
        print('PASS', result[0])
        page.close()
    browser.close()
    server.shutdown()
