1. `cd shop; EXT=<unpacked release> node run.cjs en1` (then `en2`, `en3`, `fa`, `seq`) captures the real extension into `shop/cap/`.
2. `cd fr; SCALE=3 node film.cjs clip 0 53.7 4` renders the frames (about 13 min, needs 6 GB of GPU memory); `node film.cjs still 2.5` checks one moment.
3. `music/mix.py` cuts the track (download it from the Pixabay page linked in index.html, save as track.mp3, convert to track48.wav at 48 kHz) and writes mix.wav.
4. ffmpeg: scale the frames to 3840x2160 with lanczos, input matrix bt601 full range, output bt709 limited; sound at -5 dB.
