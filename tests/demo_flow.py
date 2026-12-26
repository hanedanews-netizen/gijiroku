"""Run with Python Playwright and Chromium. Optional arguments: site root, then council codes."""
from playwright.async_api import async_playwright
import json,sys,os,threading,asyncio,re
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from pathlib import Path
class Files(SimpleHTTPRequestHandler):
 def log_message(self,*args):pass
root=sys.argv[1] if len(sys.argv)>1 else Path(__file__).resolve().parents[1]
os.chdir(root)
server=ThreadingHTTPServer(('127.0.0.1',0),Files)
threading.Thread(target=server.serve_forever,daemon=True).start()
base=f'http://127.0.0.1:{server.server_port}/'
async def main():
 async with async_playwright() as pw:
  b=await pw.chromium.launch(executable_path=os.environ.get('CHROME'))
  sem=asyncio.Semaphore(4)
  ctx=await b.new_context(viewport={'width':390,'height':820})
  failed=[]
  codes=re.findall(r'option value="(\d{5})"',Path('update-demo/index.html').read_text())
  async def run(c):
   async with sem:
    p=await ctx.new_page()
    p.set_default_timeout(15000)
    errors=[]
    p.on('pageerror',lambda e:errors.append(str(e)))
    try:
     await p.goto(base+'update-demo/?council='+c)
     assert await p.input_value('#council')==c
     await p.click('#start')
     await p.get_by_text('架空のWordで追加・更新を体験',exact=True).click()
     await p.get_by_text('訂正して次へ',exact=True).click()
     await p.wait_for_selector('.routebox')

     await p.evaluate("""()=>{const click=t=>{const e=[...document.querySelectorAll('#review button')].find(e=>e.textContent===t);if(!e)throw Error(t);e.click()}
     window.launch=()=>{document.querySelector('.final-review input[type=checkbox]').click();click(document.querySelector('.final-review button:last-of-type').previousElementSibling.textContent)}
     window.act=(r,back=false)=>{let select=document.querySelector('.flow>label select');select.value=r;select.dispatchEvent(new Event('change'));if(!document.querySelector('.flow .mail').textContent.includes('未読 1件'))throw Error(r);if(back){document.querySelector('.flow textarea').value='再確認をお願いします';click('担当者に差し戻す');return}
     document.querySelector('.flow>label input').click();[...document.querySelectorAll('.flow>button:not(.secondary)')].at(-1).click()}
     window.launch()}""")
     await p.wait_for_selector('.flow')
     await p.evaluate("""()=>{act('上司・係長');act('議員・署名議員①');act('議員・署名議員②',true);document.querySelector('.flow>button').click();const e=document.querySelector('.flow textarea');e.value=e.value.replace('次の会議','次回の会議');document.querySelector('.flow>button').click()}""")
     await p.wait_for_selector('.routebox',state='detached')
     await p.wait_for_selector('.final-review')
     await p.evaluate('launch()')
     await p.wait_for_selector('.flow')
     await p.evaluate("""()=>{for(let u of ['上司・係長','議員・署名議員②','議員・署名議員①','事務局担当者','上司・局長'])act(u);
     if(document.querySelector('.flow>label input')||!document.querySelector('.flow').textContent.includes('第2版'))throw Error('stage')
     act('事務局担当者')}""")
     await p.wait_for_selector('#hdi-demo-top-section h3 a')
     await p.locator('#hdi-demo-top-section h3 a').first.click()
     await p.wait_for_selector('text=/次回の会議で報告/',state='attached')
     assert not errors,errors
     print('PASS',c,flush=True)
    except Exception as e:
     failed.append(c)
     print('FAIL',c,p.url,str(e)[:480],errors[:2],(await p.locator('body').inner_text())[-280:],flush=True)
    finally:await p.close()
  await asyncio.gather(*(run(c) for c in (sys.argv[2:] or codes)))
  await b.close()
  if failed or not codes:raise SystemExit(1)
asyncio.run(main())
