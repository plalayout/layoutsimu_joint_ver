#!/usr/bin/env python3
"""履歴用: ToyTrainシミュレータ v50.23 単一HTMLをモジュール分割した旧ツール。

2026-12-17のモジュール分割時に使ったもので、現行コードの生成には使わない。
実行すると BASE（~/workspace/plarail-sim）側のファイルを原本から上書きするため、
履歴確認以外では実行しないこと。現行単一HTMLの生成は
tools/build-single-html.py を使う。
"""
import os

BASE = os.path.expanduser('~/workspace/plarail-sim')
SRC = os.path.join(BASE, 'original-index.html')

with open(SRC, 'rb') as f:
    data = f.read()
lines = data.splitlines(keepends=True)
assert len(lines) == 9196, len(lines)
# 前提チェック
assert b'<style>' in lines[6]          # 7行目
assert b'</style>' in lines[636]       # 637行目
assert lines[1002].strip() == b'<script>'   # 1003行目
assert lines[9192].strip() == b'</script>'  # 9193行目

def sl(a, b):
    """1-indexed inclusive の行範囲を bytes で返す"""
    return b''.join(lines[a - 1:b])

# JS分割定義: (出力パス, 開始行, 終了行)  ※原本の行番号、読み込み順
JS_FILES = [
    ('core/constants.js',      1004, 1113),
    ('core/geometry-utils.js', 1114, 1393),
    ('core/rail-base.js',      1394, 1719),
    ('rails/simple.js',        1720, 2291),
    ('rails/points.js',        2292, 4014),
    ('rails/double.js',        4015, 4481),
    ('rails/special.js',       4482, 4857),
    ('editor/render.js',       4858, 5407),
    ('geometry/connection.js', 5408, 6167),
    ('editor/input.js',        6168, 7007),
    ('editor/palette.js',      7008, 7512),
    ('io/layout-io.js',        7513, 7823),
    ('ui/counter.js',          7824, 8020),
    ('io/shortcut.js',         8021, 8860),
    ('ui/chrome.js',           8861, 9192),
]
# 網羅性チェック: 1004-9192 を隙間なく覆う
pos = 1004
for _, a, b in JS_FILES:
    assert a == pos, (a, pos)
    pos = b + 1
assert pos == 9193, pos

CRLF = b'\r\n'
for path, a, b in JS_FILES:
    full = os.path.join(BASE, path)
    os.makedirs(os.path.dirname(full), exist_ok=True)
    with open(full, 'wb') as f:
        f.write(sl(a, b))
    print(f'{path}: lines {a}-{b} ({b - a + 1} lines)')

# styles.css: <style> の中身 (8-636行)
with open(os.path.join(BASE, 'styles.css'), 'wb') as f:
    f.write(sl(8, 636))
print('styles.css: lines 8-636 (629 lines)')

# 新 index.html: 骨格 + link + scriptタグ（元の順序）
head = sl(1, 6)                                   # doctype〜title
link = b'    <link rel="stylesheet" href="styles.css">' + CRLF
body = sl(638, 1002)                              # </head>〜body末尾
scripts = b''.join(
    f'    <script src="{path}"></script>'.encode() + CRLF
    for path, _, _ in JS_FILES
)
tail = sl(9194, 9196)                             # </body>〜</html>
with open(os.path.join(BASE, 'index.html'), 'wb') as f:
    f.write(head + link + body + scripts + tail)
print('index.html: skeleton written')

# dist 単一HTML: CSS/JSをインライン化（原本とバイト一致するはず）
os.makedirs(os.path.join(BASE, 'dist'), exist_ok=True)
single = (
    head
    + sl(7, 7)          # <style>
    + sl(8, 636)        # CSS
    + sl(637, 637)      # </style>
    + body
    + sl(1003, 1003)    # <script>
    + b''.join(sl(a, b) for _, a, b in JS_FILES)
    + sl(9193, 9193)    # </script>
    + tail
)
with open(os.path.join(BASE, 'dist', 'plarail-sim-single.html'), 'wb') as f:
    f.write(single)
print('dist/plarail-sim-single.html: written')
print('single == original:', single == data)
