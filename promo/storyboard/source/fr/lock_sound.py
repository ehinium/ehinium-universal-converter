# Lock click for shot 14, cut from a real padlock: "Padlock Closing" by Rudmer_Rotteveel, CC0,
# https://freesound.org/people/Rudmer_Rotteveel/sounds/536413/ (page preview MP3). Needs ffmpeg. Writes lock.wav and lock_shot.wav.
import numpy as np, wave, subprocess, os
sr=48000; D=3.84; HIT=1.44; here=os.path.dirname(os.path.abspath(__file__))
raw=subprocess.run(['ffmpeg','-v','error','-i',here+'/padlock-closing.mp3','-f','s16le','-ac','2','-ar',str(sr),'-'],capture_output=True,check=True).stdout
x=np.frombuffer(raw,'<i2').reshape(-1,2)/32768
def cut(a,b,fade):
    y=x[int(a*sr):int(b*sr)].copy(); n=int(.001*sr); m=int(fade*sr); y[:n]*=np.linspace(0,1,n)[:,None]; y[-m:]*=(np.linspace(1,0,m)**2)[:,None]; return y
def filt(y,lo,hi):
    f=np.fft.rfftfreq(len(y),1/sr)[:,None]; return np.fft.irfft(np.fft.rfft(y,axis=0)/np.sqrt((1+(lo/np.maximum(f,1))**4)*(1+(f/hi)**4)),len(y),axis=0)
def slow(y,k): # same recording played slower: gives the small lock some weight
    i=np.arange(int(len(y)*k))/k; return np.stack([np.interp(i,np.arange(len(y)),y[:,c]) for c in (0,1)],1)
def put(b,y,at,g):
    i=int(at*sr); n=min(len(y),len(b)-i); b[i:i+n]+=y[:n]*g
latch=filt(cut(.148,.200,.015),200,8500); snap=filt(cut(.742,.900,.07),60,10500)
lp=np.abs(latch).max(1).argmax()/sr; sp=np.abs(snap).max(1).argmax()/sr
def click(b,at):
    put(b,latch/np.abs(latch).max(),at-.058-lp,.42); put(b,snap/np.abs(snap).max(),at-sp,1.)
    d=filt(slow(snap,2.6),50,1500); put(b,d/np.abs(d).max(),at-sp*2.6,.5)
def room(b,g):
    n=int(.35*sr); r=np.random.default_rng(3); ir=filt(r.standard_normal((n,2))*np.exp(-np.arange(n)/sr/.055)[:,None],250,5000); ir[:int(.007*sr)]=0; ir[n//2:]*=np.linspace(1,0,n-n//2)[:,None]**2; ir[-n//8:]=0; ir/=np.sqrt((ir**2).sum(0)); L=len(b)+n
    return b+g*np.fft.irfft(np.fft.rfft(b,L,axis=0)*np.fft.rfft(ir,L,axis=0),L,axis=0)[:len(b)]
def save(p,b,peak=.84):
    b=np.tanh(b/np.abs(b).max()*1.6); b=b/np.abs(b).max()*peak
    with wave.open(p,'wb') as w: w.setnchannels(2);w.setsampwidth(2);w.setframerate(sr);w.writeframes((b*32767).astype('<i2').tobytes())
a=np.zeros((int(.7*sr),2)); click(a,.12); a=room(a,.16); a[-4800:]*=np.linspace(1,0,4800)[:,None]; save('lock.wav',a)
b=np.zeros((int(D*sr),2)); t=np.arange(len(b))/sr; put(b,latch/np.abs(latch).max(),.90,.13); click(b,HIT); b=room(b,.16)
e=np.clip((t-1.92)/.4,0,1)*np.clip((D-t)/.7,0,1)
for f,g in ((110,.07),(164.8,.042),(220,.035),(329.6,.02)):
    for c,d in ((0,-.25),(1,.25)): b[:,c]+=g*e*np.sin(2*np.pi*(f+d)*t)
save('lock_shot.wav',b)
assert abs(np.abs(b).max(1).argmax()/sr-HIT)<.004  # loudest moment is the snap, on the beat
