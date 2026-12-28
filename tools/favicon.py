"""Apply the site's icons to generated pages, including nested meeting pages."""
from pathlib import Path
import subprocess

ROOT = Path(__file__).resolve().parents[1]
ICONS = ('favicon.ico', 'favicon.svg', 'apple-touch-icon.png')

def with_icons(path, content):
    prefix = '../' * (len(path.relative_to(ROOT).parts) - 1)
    tags = (f'<link rel="icon" href="{prefix}favicon.ico" sizes="16x16 32x32 48x48 64x64">'
            f'<link rel="icon" href="{prefix}favicon.svg" type="image/svg+xml" sizes="any">'
            f'<link rel="apple-touch-icon" href="{prefix}apple-touch-icon.png" sizes="180x180">')
    if tags in content:
        return content
    marker = '<meta charset="utf-8">'
    if marker not in content or 'rel="icon"' in content:
        raise ValueError(f'Check icon declarations in {path}')
    return content.replace(marker, marker + tags, 1)

if __name__ == '__main__':
    files = subprocess.check_output(['git','ls-files','-z','*.html'],cwd=ROOT).decode().strip('\0').split('\0')
    for name in files:
        path = ROOT / name
        source = path.read_bytes().decode()
        updated = with_icons(path, source)
        if updated != source:
            path.write_bytes(updated.encode())
    print(len(files), 'pages')
