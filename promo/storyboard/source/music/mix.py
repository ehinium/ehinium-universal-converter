# Film soundtrack: the track cut on its own bars (88 BPM), silence for the padlock click, soft ticks for clicks and typing.
import numpy as np,wave
sr=48000;BT=60/88;BAR=4*BT;OFF=.066;END=53.7
def rd(f):
    w=wave.open(f);assert w.getframerate()==sr;return np.frombuffer(w.readframes(-1),'<i2').reshape(-1,2)/32768
m=rd('track48.wav');out=np.zeros((int(END*sr),2));N=lambda t:int(round(t*sr))
def put(film,src,bars,fi=.004,fo=.012,pre=.012,post=0,gain=1):
    a=N(OFF+src*BAR-pre);n=N(bars*BAR+pre+post);s=m[a:a+n].copy();i,o=N(fi),N(fo);s[:i]*=np.linspace(0,1,i)[:,None];s[-o:]*=np.linspace(1,0,o)[:,None]
    if callable(gain): s*=gain(np.arange(len(s))/sr-pre)[:,None]
    p=N(film*BAR-pre);q=max(0,-p);out[p+q:p+len(s)]+=s[q:q+len(out)-p-q]
sm=lambda x:np.clip(x,0,1)**2*(3-2*np.clip(x,0,1))
put(0,0,14,fo=.05)                                   # beat until the lock
put(14,22,2,gain=lambda t:.9*sm((t-2*BT-.35)/2.2))   # quiet part swells after the click
put(16,38,3,fo=.6,post=1.4)                          # full return, natural ending on bar 19
rng=np.random.default_rng(3)
def tick(t,g,f=2300,d=.006):
    n=N(.05);x=np.arange(n)/sr;s=(rng.standard_normal(n)*np.exp(-x/(d*.4))*.5+np.sin(2*np.pi*f*x)*np.exp(-x/d))*g;s[:24]*=np.linspace(0,1,24);p=N(t);out[p:p+n]+=s[:,None]
b=lambda k:k*BAR
for t in [b(4)+2*BT,b(4)+2.28,b(5.5)+BT,b(5.5)+2.6*BT,b(5.5)+3.1*BT,b(5.5)+2.76,b(7)+3*BT+.03,b(8)+2*BT,b(8)+3.36,b(8)+4*BT]: tick(t,.16);tick(t+.055,.07,2900)
for t in [b(4)+x for x in(1.72,1.86,2.0)]+[b(5.5)+x for x in(2.3,2.42,2.54)]+[b(7)+.55+.13*i for i in range(6)]: tick(t,.08,1500+rng.random()*500,.004)
for i,t in enumerate([BT,1.5*BT,2*BT,2.5*BT]): tick(t,.22,900,.012)      # price hits
for i in range(5): tick(b(16)+BT+i*BT/4,.12,1700+120*i,.006)   # each price turns into dollars
l=rd('../fr/lock.wav');p=N(b(14)+2*BT-.12);out[p:p+len(l)]+=l*.95
pk=np.abs(out).max();out*=min(1,.92/pk)
w=wave.open('mix.wav','wb');w.setnchannels(2);w.setsampwidth(2);w.setframerate(sr);w.writeframes((np.clip(out,-1,1)*32767).astype('<i2').tobytes());w.close()
print('peak before',round(pk,2))
def db(a,c):s=out[N(a):N(c)];return round(20*np.log10(np.sqrt((s**2).mean())+1e-9),1)
for n,a,c in(('beat',5,10),('before click',b(14)+.1,b(14)+2*BT-.13),('click',b(14)+2*BT-.02,b(14)+2*BT+.05),('after click',b(14)+2*BT+.5,b(14)+2*BT+1.2),('swell',b(15.5),b(16)-.05),('return',b(16),b(17)),('tail',52,53),('last .1s',53.6,53.7)): print(n,db(a,c),'dB')
# joints: a click would show as a jump much larger than its surroundings
for t in(b(14),b(16)): j=np.abs(np.diff(out[N(t)-800:N(t)+800,0]));print('joint',round(t,2),'max step',round(j.max(),3),'typical max in beat',round(np.abs(np.diff(out[N(6):N(8),0])).max(),3))
