# finds single-frame jumps: a frame step far larger than the steps around it
import subprocess,numpy as np,sys
p=subprocess.run(['ffmpeg','-v','error','-lowres','3','-framerate','60','-start_number',sys.argv[1],'-i','film4k/%05d.jpg','-vf','scale=160:90:flags=area','-f','rawvideo','-pix_fmt','gray','-'],capture_output=True).stdout
x=np.frombuffer(p,np.uint8).reshape(-1,90,160).astype(float);D=np.abs(np.diff(x,axis=0)).reshape(-1,9,10,16,10).mean((2,4)).reshape(-1,144);d=D.mean(1);print(len(x),'frames')
for i in range(4,len(D)-4):
    near=np.maximum(np.median(D[i-4:i],0),np.median(D[i+1:i+5],0));q=(D[i]>9)&(D[i]>5*near+4)
    if q.sum()>=2: n=i+1+int(sys.argv[1]);print(f'frame {n} t={n/60:.2f} blocks {q.sum()} max {D[i][q].max():.0f}')
print('longest still run',max((len(r) for r in ''.join('s' if v<.002 else '.' for v in d).split('.')),default=0))
