import numpy as np, sys
from PIL import Image
raw=np.frombuffer(open('frame.bin','rb').read(),dtype=np.uint32)
W,H=1920,1080
y,x=np.mgrid[0:H,0:W].astype(np.int64)
b=lambda v,i:(v>>i)&1
def micro_display32(x,y):
    return b(x,0)|(b(x,1)<<1)|(b(y,0)<<2)|(b(x,2)<<3)|(b(y,1)<<4)|(b(y,2)<<5)
def micro_thin(x,y):
    return b(x,0)|(b(y,0)<<1)|(b(x,1)<<2)|(b(y,1)<<3)|(b(x,2)<<4)|(b(y,2)<<5)
def addr(nb,bh,bw,asp,micro,pitch=W):
    NP,NPB=8,3; NBB={2:1,4:2,8:3,16:4}[nb]
    eo=micro(x,y)*4; mtb=256
    mtp=8*bw*NP*asp; mth=8*bh*nb//asp
    mtbytes=mtb*(mtp//8)*(mth//8)//(NP*nb)
    mpr=pitch//mtp
    off=((y//mth)*mpr+(x//mtp))*mtbytes
    tri=(y//8)%bh; tci=((x//8)//NP)%bw
    tot=off+eo+(tri*bw+tci)*mtb
    tx=x//8; ty=y//8
    pipe=(b(tx,0)^b(ty,0)^b(tx,1))|((b(tx,1)^b(ty,1))<<1)|((b(tx,2)^b(ty,2))<<2)
    tx2=x//8//(bw*NP); ty2=y//8//bh
    if nb==16: bank=(b(tx2,0)^b(ty2,3))|((b(tx2,1)^b(ty2,2)^b(ty2,3))<<1)|((b(tx2,2)^b(ty2,1))<<2)|((b(tx2,3)^b(ty2,0))<<3)
    elif nb==8: bank=(b(tx2,0)^b(ty2,2))|((b(tx2,1)^b(ty2,1)^b(ty2,2))<<1)|((b(tx2,2)^b(ty2,0))<<2)
    else: bank=(b(tx2,0)^b(ty2,1))|((b(tx2,1)^b(ty2,0))<<1)
    return (tot&255)|(pipe<<8)|(bank<<(8+NPB))|((tot>>8)<<(8+NPB+NBB))
def save(a,name):
    a=a//4; ok=a<raw.size
    img=np.zeros((H,W),np.uint32); img[ok]=raw[a[ok]]
    rgb=np.stack([(img>>16)&255,(img>>8)&255,img&255],-1).astype(np.uint8)
    Image.fromarray(rgb).resize((640,360)).save(name)
    # smoothness score: lower = more coherent
    g=rgb.astype(np.int32); return np.abs(np.diff(g,axis=1)).mean()+np.abs(np.diff(g,axis=0)).mean()
res=[]
for micro,mn in ((micro_display32,'d'),(micro_thin,'t')):
  for nb in (8,16):
    for bh in (1,2,4):
      for bw in (1,2):
        for asp in (1,2,4):
          if 8*bh*nb//asp<8: continue
          n=f'dt_{mn}{nb}_{bh}{bw}{asp}.png'
          res.append((save(addr(nb,bh,bw,asp,micro),n),n))
res.sort(); print(res[:5])
