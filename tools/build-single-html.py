#!/usr/bin/env python3
"""現行コードから単一HTML版 dist/toytrain-sim-single.html を生成する。

index.html の styles.css 参照と classic script 参照を、読み込み順のまま
インライン化する。コード内容は変更しない。
"""
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
INDEX = ROOT / 'index.html'
OUTPUT = ROOT / 'dist' / 'toytrain-sim-single.html'
CRLF = b'\r\n'


def with_trailing_crlf(data):
    return data if data.endswith(CRLF) else data + CRLF


def main():
    html = INDEX.read_bytes()

    css = (ROOT / 'styles.css').read_bytes()
    if b'</style' in css.lower():
        raise ValueError('styles.css に </style> が含まれるためインライン化できない')
    link_pattern = re.compile(
        rb'[ \t]*<link rel="stylesheet" href="styles\.css">[ \t]*\r\n'
    )
    html, count = link_pattern.subn(
        lambda _m: b'    <style>' + CRLF + with_trailing_crlf(css) +
                   b'    </style>' + CRLF,
        html,
        count=1,
    )
    if count != 1:
        raise ValueError('index.html の styles.css 参照が見つからない')

    script_pattern = re.compile(
        rb'[ \t]*<script src="([^"]+)"></script>[ \t]*\r\n'
    )
    scripts = []

    def inline_script(match):
        rel_path = match.group(1).decode('utf-8')
        data = (ROOT / rel_path).read_bytes()
        if b'</script' in data.lower():
            raise ValueError(
                f'{rel_path} に </script> が含まれるためインライン化できない'
            )
        scripts.append(rel_path)
        return (b'    <script>' + CRLF + with_trailing_crlf(data) +
                b'    </script>' + CRLF)

    html, count = script_pattern.subn(inline_script, html)
    if count == 0:
        raise ValueError('index.html の script 参照が見つからない')

    OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    OUTPUT.write_bytes(html)
    print(f'{OUTPUT.relative_to(ROOT)}: written '
          f'({len(html)} bytes, {len(scripts)} scripts inlined)')


if __name__ == '__main__':
    main()
