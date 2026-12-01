"""Read only anonymous PCM as model input. Never echo hidden reasoning or execute model text."""
import argparse
import importlib
import json
import os
import time
from pathlib import Path

import numpy as np
import soundfile as sf
import torch
from huggingface_hub import snapshot_download

root=Path(os.environ['REVIEW_DIR'])
files=sorted((root/'clips').glob('clip-*.wav'))
assert len(files)==12
torch.set_num_threads(min(4, os.cpu_count() or 1))
question=('Listen to this short recording. Is there audible content? Describe what the most '
          'audible sounds are and their order. Are there contrasting sounds in the gaps? '
          'Be specific about timbre. State uncertainty. Give a one- or two-sentence answer.')
labels=['silence with no audible sound','someone playing separate notes on a piano keyboard',
        'a sustained melody played on a clarinet or woodwind instrument',
        'sustained bowed orchestral strings','a sustained wind melody punctuated by three separate piano key strokes',
        'sharp mechanical tapping or scraping with a brief impact','a sustained ambient tone with quiet background noise',
        'several instruments playing a melodic arrangement together','a person talking']

def clap():
    from scipy.signal import resample_poly
    from transformers import AutoProcessor, ClapModel
    revision='8fa0f1c6d0433df6e97c127f64b2a1d6c0dcda8a'
    # No custom code. Official public LAION checkpoint pinned by full revision.
    loc=snapshot_download('laion/clap-htsat-unfused',revision=revision,
        allow_patterns=['*.json','*.txt','*.safetensors','pytorch_model.bin'])
    proc=AutoProcessor.from_pretrained(loc,trust_remote_code=False,local_files_only=True)
    model=ClapModel.from_pretrained(loc,local_files_only=True).eval()
    def norm(v):
        return torch.nn.functional.normalize(v if isinstance(v,torch.Tensor) else v.pooler_output,dim=-1)
    with torch.inference_mode():
        text=norm(model.get_text_features(**proc(text=labels,padding=True,return_tensors='pt')))
        for file in files:
            wave,sr=sf.read(file,dtype='float32'); assert sr==16000
            inp=proc(audios=resample_poly(wave,3,1),sampling_rate=48000,return_tensors='pt')
            sim=(norm(model.get_audio_features(**inp))@text.T).flatten()
            order=sim.argsort(descending=True).tolist()
            top=[(labels[i],round(sim[i].item(),4)) for i in order[:3]]
            print('CLAP',file.name,json.dumps(top),flush=True)

def moss():
    import mlx.core as mx
    mx.set_default_device(mx.cpu)
    from moss_music_mlx.convert import load_pretrained
    from src.processing_moss_music import MossMusicProcessor
    generator=importlib.import_module('moss_music_mlx.generate')
    def decode(path,sample_rate):
        wave,sr=sf.read(path,dtype='float32'); assert sr==sample_rate and wave.ndim==1; return wave
    generator.load_audio=decode
    revision='b14123a419b6254b92d9e55b8a5b6f7285e05c70'
    loc=snapshot_download('mlx-community/MOSS-Music-8B-Thinking-4bit',revision=revision,
        allow_patterns=['*.safetensors','*.txt','*.json','*.jinja'])
    model=load_pretrained(loc)
    proc=MossMusicProcessor.from_pretrained(loc,trust_remote_code=False,local_files_only=True,enable_time_marker=True)
    print('MOSS loaded on',mx.default_device(),'with pinned weights and local processor',flush=True)
    for file in files:
        start=time.monotonic(); chunks=[]
        for s in generator.stream_generate(model,proc,question,audio_path=str(file),max_new_tokens=450):
            chunks.append(s)
        raw=''.join(chunks)
        # The Thinking variant emits a thinking section, sometimes without its opening tag.
        final=raw.rsplit('</think>',1)[1].strip() if '</think>' in raw else '[no delimited final response]'
        print('MOSS',file.name,json.dumps(final[:1000]),'seconds',round(time.monotonic()-start,1),flush=True)

if __name__=='__main__':
    parser=argparse.ArgumentParser(); parser.add_argument('backend',choices=['moss','clap'])
    args=parser.parse_args()
    (moss if args.backend=='moss' else clap)()
