"""Smoke-test the real public entry points. No network needed for local tests."""
import os,re,sys,threading,shutil
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
from playwright.sync_api import sync_playwright

class Quiet(SimpleHTTPRequestHandler):
    def log_message(self,*args):pass

def check(base):
    with sync_playwright() as w:
        b=w.chromium.launch(executable_path=shutil.which('chromium') or shutil.which('google-chrome'),args=['--no-sandbox'])
        p=b.new_page(ignore_https_errors=True)
        p.set_default_timeout(60000)
        errors=[]
        p.on('pageerror',lambda exc:errors.append(str(exc)))
        p.goto(base+'archive120/index.html?council=47328',wait_until='domcontentloaded')
        target=p.locator('article button').filter(has_text='第1回中城村議会臨時会').first
        target.click()
        p.wait_for_selector('dialog[open]')
        s=p.locator('#body').inner_text()
        assert not re.search(r'─ *[0-9]+ *─',s)
        assert p.locator('#body table.minutes-grid').count()>=7
        assert '招集年月日' in s and '議席番号' in s
        p.set_viewport_size(dict(width=360,height=740))
        assert p.locator('dialog').evaluate('e=>e.scrollWidth<=e.clientWidth+1')
        for q in ['招集年月日','議席番号氏名','石原昌雄']:
            p.locator('#close').click()
            p.fill('#q',q)
            p.press('#q','Enter')
            target.click()
            p.wait_for_selector('dialog[open]')
            assert p.locator('#body table mark').count()
            p.locator('#next').click()
        print('archive120 OK',flush=True)
        for path in ('31401/minutes.html','01610/bulletins.html','13204/index.html','13208/index.html'):
            p.goto(base+path,wait_until='domcontentloaded')
            p.locator('#items article button').first.click()
            p.wait_for_selector('#reader[open]')
            assert p.locator('#body').inner_text().strip()
            if path in ('31401/minutes.html','13208/index.html'):assert p.locator('#body .minutes-grid').count()>0
            print(path,'OK',flush=True)
            p.select_option('#mode','raw')
            assert p.locator('#body pre').inner_text().strip()
            p.select_option('#mode','standard')
        p.goto(base+'01407/reader/?id=acd2edf3b10c9427',wait_until='domcontentloaded')
        p.wait_for_selector('.hdi-reader-source',state='attached')
        assert p.locator('.minutes-grid').count()>0
        print('reader OK',flush=True)
        assert not errors,errors
        b.close()
if __name__=='__main__':
    if len(sys.argv)>1:check(sys.argv[1])
    else:
        server=ThreadingHTTPServer(('127.0.0.1',0),Quiet)
        threading.Thread(target=server.serve_forever,daemon=True).start()
        try:check('http://127.0.0.1:'+str(server.server_port)+'/')
        finally:server.shutdown()
