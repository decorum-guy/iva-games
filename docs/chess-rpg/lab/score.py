"""Render the gate cue with Python's standard library. Original, mono 32 kHz PCM."""
from array import array
from math import exp, pi, sin
from pathlib import Path
import sys
import wave

rate = 32000
mix = array('f', [0]) * (rate * 8)
def add(when, seconds, voice):
    start = round(when * rate)
    for index in range(round(seconds * rate)):
        mix[start + index] += voice(index / rate)

def bell(at, pitch, strength):
    def ring(t):
        env = min(1, t / .009)
        return env * strength * sum(amp * exp(-t * decay) * sin(2*pi*pitch*partial*t)
                                    for partial, amp, decay in [(1,.55,2.6),(1.014,.18,3.1),(2.71,.18,5.1),(4.08,.09,9.5)])
    add(at, 1.8, ring)

def pipe(at, length, pitch, strength):
    def breath(t):
        env = min(1, t/.19) * min(1, (length-t)/.3)
        phase = 2*pi*pitch*t + .09*sin(2*pi*4.7*t)
        return strength * env * (.83*sin(phase)+.12*sin(2*phase)+.05*sin(3*phase))
    add(at,length,breath)

bell(.15,392,.32)
bell(.58,392,.16)
for note in [(1.7,1.05,196,.14),(2.92,.67,220,.13),(3.65,1.09,174.61,.14),(5.02,1.65,146.83,.13)]:
    pipe(*note)
bell(6.05,392,.21)
pcm = array('h', (round(x*32767) for x in mix))
if sys.byteorder != 'little':
    pcm.byteswap()
with wave.open(str(Path(__file__).parent/'assets/gate.wav'),'wb') as dst:
    dst.setparams((1,2,rate,0,'NONE','not compressed'))
    dst.writeframes(pcm.tobytes())
