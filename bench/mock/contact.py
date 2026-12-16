#!/usr/bin/env python3
"""为精选 run 生成 12 帧 contact sheet（每帧烧印时间码；异常帧红描边）。"""
import json, os, importlib.util
from PIL import Image, ImageDraw, ImageFont

spec = importlib.util.spec_from_file_location('strips', os.path.join(os.path.dirname(__file__), 'strips.py'))
S = importlib.util.module_from_spec(spec); spec.loader.exec_module(S)

runs = json.load(open('site/data/runs.json'))['runs']
pub = [r for r in runs if r['scenario']['id'] in ('A', 'H') and r['stack']['id'] == 'S1']
os.makedirs('site/assets/contact', exist_ok=True)
N, FW, FH, COLS = 12, 320, 180, 4
for r in pub:
    rows = (N + COLS - 1) // COLS
    sheet = Image.new('RGB', (FW * COLS, FH * rows), (9, 11, 17))
    m = r['metrics']
    for i in range(N):
        f = S.draw_strip_frame(r, i, N, FW, FH)
        # 异常帧红描边：失败/死帧全部；静止比例高 → 后半段；OCR 覆盖低 → 中段
        bad = False
        if not m['exec_ok'] or m['dead_frame_rate'] > 60:
            bad = True
        elif m['static_second_ratio'] > 0.30 and i >= 6:
            bad = True
        elif m['ocr_coverage'] < 0.93 and 3 <= i <= 5:
            bad = True
        if bad:
            d = ImageDraw.Draw(f)
            d.rectangle([0, 0, FW - 1, FH - 1], outline=(255, 90, 90), width=2)
            d.text((8, FH - 16), 'ANOMALY', font=ImageFont.truetype('/System/Library/Fonts/Supplemental/Andale Mono.ttf', 11), fill=(255, 120, 120))
        x, y = (i % COLS) * FW, (i // COLS) * FH
        sheet.paste(f, (x, y))
        # 帧下时间码
        d2 = ImageDraw.Draw(sheet)
        d2.text((x + 6, y + 3), f"{int(r['scenario']['duration'] * i / (N - 1)):02d}s", font=ImageFont.truetype('/System/Library/Fonts/Supplemental/Arial.ttf', 10), fill=(120, 134, 152))
    sheet.save(f'site/assets/contact/{r["run_id"]}.jpg', quality=74, optimize=True, progressive=True)
print(json.dumps({'ok': True, 'sheets': len(pub)}))
