#!/usr/bin/env python3
"""生成 mock 抽帧条（纯绘制，非真实模型产物；图上标 MOCK）。
刻意让不同模型/不同状态看起来不同：布局变体、失败黑屏、静止帧、字幕裁切、审美崩。
"""
import json, os, hashlib
from PIL import Image, ImageDraw, ImageFont

CJK  = '/System/Library/Fonts/Hiragino Sans GB.ttc'
CJKB = '/System/Library/Fonts/STHeiti Medium.ttc'
MONO = '/System/Library/Fonts/Supplemental/Andale Mono.ttf'

def font(p, s, i=0):
    try: return ImageFont.truetype(p, s, index=i)
    except Exception: return ImageFont.truetype('/System/Library/Fonts/Supplemental/Arial.ttf', s)

def hx(h):
    h = h.lstrip('#'); return tuple(int(h[i:i+2], 16) for i in (0, 2, 4))
def mix(a, b, t): return tuple(int(a[i]*(1-t)+b[i]*t) for i in range(3))
def seed(s): return int(hashlib.sha256(s.encode()).hexdigest()[:8], 16)

def bg_frame(W, H, accent, ttop=(14,18,27)):
    im = Image.new('RGB', (W, H), (9,11,17)); d = ImageDraw.Draw(im)
    for y in range(H): d.line([(0,y),(W,y)], fill=mix(ttop, (9,11,17), y/H))
    for x in range(0, W, 40): d.line([(x,0),(x,H)], fill=(20,25,35))
    for y in range(0, H, 40): d.line([(0,y),(W,y)], fill=(20,25,35))
    d.rectangle([0,0,3,H], fill=accent)
    return im, d

VARIANTS = ['left', 'center', 'grid', 'watermark']

def draw_strip_frame(run, i, n, W, H):
    sc = run['scenario']; m = run['metrics']; s = seed(run['run_id'])
    accent = hx(sc['accent']); variant = VARIANTS[s % 4]
    failed = not m['exec_ok']; dead = m['dead_frame_rate'] > 60
    static = m['static_second_ratio'] > 0.30
    p = 0.06 if static else i / (n - 1)
    im, d = bg_frame(W, H, accent, (14,18,27) if not failed else (8,9,12))

    if failed or dead:
        d.rectangle([0,0,W,H], fill=(6,7,10))
        d.line([(int(W*.2),int(H*.35)),(int(W*.8),int(H*.65))], fill=(120,40,40), width=3)
        d.line([(int(W*.8),int(H*.35)),(int(W*.2),int(H*.65))], fill=(120,40,40), width=3)
        d.text((int(W*.06), int(H*.82)), 'RENDER FAILED' if failed else 'BLACK FRAMES',
               font=font(MONO, int(H*.07)), fill=(200,90,90))
        d.text((int(W*.06), int(H*.12)), 'NO OUTPUT', font=font(MONO, int(H*.06)), fill=(120,100,100))
        d.text((int(W*.80), int(H*.12)), 'MOCK', font=font(MONO, int(H*.055)), fill=(70,80,95))
        return im

    title = sc['name']; task = run['task']
    bad_aes = m['aesthetic'] < 3.2
    bad_ocr = m['ocr_coverage'] < 0.93

    f_big = font(CJKB, int(H*.175)); f_sub = font(CJK, int(H*.072)); f_sm = font(CJK, int(H*.055))
    f_mono = font(MONO, int(H*.055)); f_num = font(MONO, int(H*.19))

    if variant == 'left':
        tx, ty = int(W*.08), int(H*.18 + (1-p)*5)
        d.text((tx, ty), title, font=f_big, fill=(238,243,250))
        if bad_aes: d.text((tx+int(W*.02), ty+int(H*.16)), title, font=f_big, fill=(70,78,92))  # 叠影=崩
        sub = task[:max(1,int(len(task)*(0.3+0.7*p)))]
        if bad_ocr: sub = sub[:max(1,len(sub)//3)]
        d.text((tx, int(H*.42)), sub, font=f_sub, fill=(150,166,186))
        for k in range(3):
            w = int(W*(0.16+0.5*min(1,p*1.35-k*.1)))
            if w<=0: continue
            y = int(H*.62+k*(H*.075))
            d.rectangle([tx, y, tx+w, y+4], fill=mix((30,38,52), accent, .55+.15*k))
        if bad_aes:  # 版面越界
            d.rectangle([W-int(W*.03), int(H*.2), W, int(H*.55)], fill=mix(accent,(20,20,25),.7))

    elif variant == 'center':
        tw = d.textlength(title, font=f_big); tx=(W-tw)//2
        ty = int(H*.24 + (1-p)*6)
        d.text((tx, ty), title, font=f_big, fill=(238,243,250))
        lw = int(W*(0.10+0.55*p))
        d.rectangle([(W-lw)//2, ty+int(H*.17), (W+lw)//2, ty+int(H*.17)+3], fill=accent)
        sub = task[:max(1,int(len(task)*(0.25+0.75*p)))]
        if bad_ocr: sub = sub[:max(1,len(sub)//2)]
        sw = d.textlength(sub, font=f_sub)
        d.text(((W-sw)//2, ty+int(H*.22)), sub, font=f_sub, fill=(150,166,186))
        num = f"{int(sc['duration']*p):02d}"
        d.text((int(W*.80), int(H*.30)), num, font=f_num, fill=mix(accent,(9,11,17),.35))

    elif variant == 'grid':
        d.text((int(W*.08), int(H*.14)), title, font=font(CJKB, int(H*.135)), fill=(238,243,250))
        sub = task[:max(1,int(len(task)*(0.4+0.6*p)))]
        if bad_ocr: sub = sub[:max(1,len(sub)//3)]
        d.text((int(W*.08), int(H*.33)), sub, font=f_sm, fill=(150,166,186))
        for gy in range(2):
            for gx in range(4):
                idx = gy*4+gx
                if idx > int(p*7.99)+1: continue
                x = int(W*.08 + gx*(W*.21)); y = int(H*.46 + gy*(H*.21))
                on = idx <= int(p*8)
                d.rectangle([x, y, x+int(W*.18), y+int(H*.17)],
                            fill=mix(accent if on else (24,30,42), (9,11,17), .25 if on else 0),
                            outline=(30,38,52))
        if bad_aes:
            d.rectangle([int(W*.55), int(H*.14), W, int(H*.40)], fill=mix((9,11,17), accent, .12))

    else:  # watermark
        if p > .18:
            wm = title[0]
            d.text((int(W*.42), int(H*-.06)), wm, font=font(CJKB, int(H*.72)), fill=mix(accent,(9,11,17),.78))
        d.text((int(W*.08), int(H*.62)), title, font=font(CJKB, int(H*.13)), fill=(238,243,250))
        sub = task[:max(1,int(len(task)*(0.2+0.8*p)))]
        if bad_ocr: sub = sub[:max(1,len(sub)//3)]
        d.text((int(W*.08), int(H*.77)), sub, font=f_sm, fill=(150,166,186))
        for k in range(3):
            w = int(W*(0.1+0.45*min(1,p*1.2-k*.12)))
            if w<=0: continue
            y = int(H*.86 + k*3)
            d.rectangle([int(W*.08), y, int(W*.08)+w, y+2], fill=mix((30,38,52), accent, .5*.5*k+.4))

    total = sc['duration']; tcur = total*p
    d.text((int(W*.08), int(H*.055)), f"REC {int(tcur)//60:02d}:{int(tcur)%60:02d} / {int(total)//60:02d}:{int(total)%60:02d}",
           font=f_mono, fill=(120,134,152))
    d.text((int(W*.86), int(H*.055)), 'MOCK', font=f_mono, fill=(90,100,116))
    # 帧内不烧模型名/栈名：页面自带标签，避免重复
    d.text((int(W*.86), int(H*.90)), f"{i+1}/{n}", font=f_mono, fill=(120,134,152))
    return im

def main():
    runs = json.load(open('site/data/runs.json'))['runs']
    os.makedirs('site/assets/strips', exist_ok=True)
    os.makedirs('site/assets/covers', exist_ok=True)
    os.makedirs('site/assets/stills', exist_ok=True)
    FW, FH, N = 288, 162, 5
    for r in runs:
        strip = Image.new('RGB', (FW*N, FH), (9,11,17))
        for i in range(N):
            strip.paste(draw_strip_frame(r, i, N, FW, FH), (i*FW, 0))
        strip.save(f'site/assets/strips/{r["run_id"]}.jpg', quality=74, optimize=True)
        # 单帧 16:9 海报（片卡/播放器封面用）：取 40% 进度的一帧
        draw_strip_frame(r, 2, 5, 960, 540).save(f'site/assets/stills/{r["run_id"]}.jpg', quality=82, optimize=True)

    def cover(sc):
        W, H = 960, 540; accent = hx(sc['accent'])
        im = Image.new('RGB', (W,H), (9,11,17)); d = ImageDraw.Draw(im)
        for y in range(H): d.line([(0,y),(W,y)], fill=mix((16,20,30),(9,11,17),y/H))
        for x in range(0,W,48): d.line([(x,0),(x,H)], fill=(19,24,34))
        d.rectangle([0,0,4,H], fill=accent); d.rectangle([0,0,W,3], fill=accent)
        d.text((int(W*.06),int(H*.09)), 'SCENARIO', font=font(MONO,int(H*.10)), fill=mix(accent,(9,11,17),.30))
        d.text((int(W*.06),int(H*.26)), sc['name'], font=font(CJKB,int(H*.155)), fill=(238,243,250))
        d.text((int(W*.06),int(H*.52)), sc['task'], font=font(CJK,int(H*.070)), fill=(150,166,186))
        d.text((int(W*.06),int(H*.66)), sc['grammar'], font=font(CJK,int(H*.056)), fill=(120,134,152))
        d.text((int(W*.06),int(H*.83)), f"{sc['duration']}s · {sc['aspect']}" + ("  ·  合规硬约束" if sc['regulated'] else ''),
               font=font(CJK,int(H*.058)), fill=mix(accent,(255,255,255),.5))
        d.text((int(W*.80),int(H*.10)), 'MOCK', font=font(MONO,int(H*.055)), fill=(90,100,116))
        im.save(f'site/assets/covers/{sc["id"]}.jpg', quality=84, optimize=True)

    for sc in json.load(open('bench/config/scenarios.json'))['scenarios']: cover(sc)
    print(json.dumps({'ok': True, 'strips': len(runs), 'stills': len(runs), 'covers': 12}))

if __name__ == '__main__':
    main()
