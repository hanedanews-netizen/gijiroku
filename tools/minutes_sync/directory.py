"""Keep the public directory linked to the current, available source."""
import re
from html import escape

def refresh(html, rows, code='13204'):
    pattern = rf'<article data-listed="{code}"[^>]*>.*?</article>'
    def update(match):
        item = match[0]
        dates = sorted(m['date'] for m in rows)
        span = f'{dates[0]}～{dates[-1]}（{len(rows):,}件）'
        item, n = re.subn(r'\d{4}-\d\d-\d\d～\d{4}-\d\d-\d\d（[0-9,]+件）',span,item)
        if n!=1:
            raise ValueError('掲載期間の書式を確認してください')
        drafts = [m for m in rows if '速報版' in m['title']]
        sample = next((m for m in drafts if not m.get('sourceMissing')),None)
        note = '、'.join(sorted({m['type'] for m in rows if m['type']!='目次'}))
        if drafts:
            note += f'。うち速報版{len(drafts):,}件'
        start = item.index(span)+len(span)
        item = item[:start]+'<small>'+escape(note)+'</small>'+item[item.index('</div>',start):]
        source = 'https://www.gikai.city.mitaka.tokyo.jp/reference/prompt.html'
        url = sample['url'] if sample else source
        label = sample['date']+' '+sample['title'] if sample else '速報版の掲載ページ'
        link = f'<a data-format="PDF" class="pr-file" href="{escape(url)}" target="_blank" rel="noopener noreferrer">PDF {escape(label)}</a>'
        item, n = re.subn(r'<a data-format="PDF" class="pr-file" [^>]*>.*?</a>',lambda _:link,item)
        if n!=1:
            raise ValueError('速報版の資料リンクを確認してください')
        reference = f' <a href="{source}" target="_blank" rel="noopener noreferrer">掲載元</a>'
        item = item.replace(reference,'')
        return item.replace(link,link+reference) if sample else item
    html, n = re.subn(pattern,update,html,flags=re.S)
    if n!=1:
        raise ValueError('議会の重複または欠落')
    return html
