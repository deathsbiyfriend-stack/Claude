"""Turns the forum's own web fonts into outlines, so that a comic cover can bend its title and be printed on the server.

    npm install && python3 scripts/make-letters.py

Needs fonttools, brotli and uharfbuzz. It writes public/art/letters, which lib/comics/letters.ts reads.
"""
import json, re, io
from pathlib import Path
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer
from fontTools.pens.recordingPen import DecomposingRecordingPen
from fontTools.pens.boundsPen import BoundsPen
import uharfbuzz as hb
R=str(Path(__file__).resolve().parent.parent)+'/'
F=R+'node_modules/@fontsource/%s/files/%s-latin-%d-normal.woff2'
A=R+'node_modules/@fontsource-variable/archivo/files/archivo-latin-standard-normal.woff2'
FONTS={
 'comic':(F%('bangers','bangers',400),None), 'headline':(A,{'wght':900,'wdth':78}), 'titan':(F%('cinzel','cinzel',900),None),
 'brush':(F%('permanent-marker','permanent-marker',400),None), 'future':(F%('orbitron','orbitron',900),None), 'gothic':(F%('pirata-one','pirata-one',400),None),
 'script':(F%('dancing-script','dancing-script',700),None), 'blocky':(F%('black-ops-one','black-ops-one',400),None),
 'print':(A,{'wght':750,'wdth':84}), 'caption':(F%('comic-neue','comic-neue',700),None),
}
CHARS=[chr(c) for c in range(33,127)]+[chr(c) for c in range(0xC0,0x180) if c not in (0xD7,0xF7)]+list("¡¿£¥€¢§©®™°·•–—‘’“”…№†")
for key,(path,axes) in FONTS.items():
    f=TTFont(path); f.flavor=None
    if axes:
        have={a.axisTag for a in f['fvar'].axes}
        f=instancer.instantiateVariableFont(f,{k:v for k,v in axes.items() if k in have} | {t:None for t in have if t not in axes})
    k=1000/f['head'].unitsPerEm; cmap=f.getBestCmap(); gs=f.getGlyphSet()
    n=lambda v:str(int(round(v*k)))
    glyphs={}
    for ch in CHARS:
        g=cmap.get(ord(ch))
        if not g: continue
        pen=DecomposingRecordingPen(gs); gs[g].draw(pen); out=[]
        for op,a in pen.value:
            if op=='moveTo': out.append('M'+' '.join(n(v) for p in a for v in p))
            elif op=='lineTo': out.append('L'+' '.join(n(v) for p in a for v in p))
            elif op=='curveTo':
                assert len(a)==3; out.append('C'+' '.join(n(v) for p in a for v in p))
            elif op=='qCurveTo':
                pts=list(a)
                if pts[-1] is None: # closed curve without an on-curve point
                    pts=pts[:-1]; s=((pts[-1][0]+pts[0][0])/2,(pts[-1][1]+pts[0][1])/2); out.append('M'+n(s[0])+' '+n(s[1])); pts.append(s)
                off,on=pts[:-1],pts[-1]
                for i,c in enumerate(off):
                    e=on if i==len(off)-1 else ((c[0]+off[i+1][0])/2,(c[1]+off[i+1][1])/2)
                    out.append('Q'+' '.join(n(v) for v in (*c,*e)))
            elif op in('closePath','endPath'): out.append('Z')
        if key in ('brush','script','caption','comic'):
            slim=[]; at=None; least={'brush':16}.get(key,7)
            for i,seg in enumerate(out):
                nums=[int(v) for v in re.findall(r'-?\d+',seg)]
                if seg[0] in 'LQC' and at and abs(nums[-2]-at[0])+abs(nums[-1]-at[1])<least and i+1<len(out) and out[i+1][0]!='Z': continue
                if nums: at=nums[-2:]
                slim.append(seg)
            out=slim
        d=re.sub(r' -','-',''.join(out))
        glyphs[ch]=[int(round(gs[g].width*k)),d]
    b=BoundsPen(gs); gs[cmap[ord('H')]].draw(b); cap=int(round(b.bounds[3]*k))
    # Pairs that sit closer together, measured by shaping them.
    buf=io.BytesIO(); f.save(buf); face=hb.Face(buf.getvalue()); font=hb.Font(face)
    def width(t,kern):
        x=hb.Buffer(); x.add_str(t); x.guess_segment_properties(); hb.shape(font,x,{'kern':kern,'liga':False,'calt':False,'clig':False,'dlig':False}); return sum(p.x_advance for p in x.glyph_positions)
    L='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz'
    kern={}
    for a in L:
        for c in L:
            if a.islower() and c.isupper(): continue
            d=round((width(a+c,True)-width(a+c,False))*k)
            if abs(d)>=22: kern[a+c]=d
    data={'space':int(round(gs[cmap[32]].width*k)),'cap':cap,'kern':kern,'glyphs':glyphs}
    s=json.dumps(data,ensure_ascii=False,separators=(',',':'))
    open(R+'public/art/letters/%s.json'%key,'w').write(s+'\n'); print(key,len(s)//1024,'KB',len(glyphs),'glyphs',len(kern),'pairs','cap',cap)
