"""teach.py <voice folder> : makes the free voice model learn one person's recordings. Prints "[train] step N" as it goes; the result lands in <voice folder>/학습."""
import json, os, random, runpy, shutil, sys, tempfile
from pathlib import Path
import numpy as np, soundfile as sf

HERE = Path(__file__).resolve().parent; V = Path(sys.argv[1]).resolve(); STEPS = int(os.environ.get('STEPS', 75)); random.seed(3)
W = Path(tempfile.mkdtemp(prefix='teach_', dir=HERE.parent / '임시')); info = json.loads((V / '정보.json').read_text('utf-8')); L = [(l['way'], l['text'], sf.read(V / l['audio'], dtype='float32')[0]) for l in info['lines']]; out = []


def add(items):
    y = [x for _, _, w in items for x in (w, np.zeros(int(random.uniform(.1, .4) * 48000), np.float32))][:-1]; y = np.concatenate(y); f = W / f'{len(out):03d}.wav'; sf.write(f, y, 48000)
    out.append(dict(audio=str(f), text=' '.join(t for _, t, _ in items), duration=len(y) / 48000))


for l in L: add([l])
for k in (2, 3, 4):  # neighbours said in the same tone, joined: longer, more natural stretches
    for s in range(len(L) - k + 1):
        if len({l[0] for l in L[s:s + k]}) == 1 and sum(len(l[2]) for l in L[s:s + k]) < 14 * 48000: add(L[s:s + k])
longs = [o for o in out if 3 < o['duration'] < 13] or out
for o in out:  # often with another clip of the same person as the example, the way it is used later
    if random.random() < .6: q = random.choice([x for x in longs if x is not o] or longs); o['ref_audio'], o['ref_duration'] = q['audio'], q['duration']
if not any('ref_audio' in o for o in out): out[0].update(ref_audio=out[-1]['audio'], ref_duration=out[-1]['duration'])
random.shuffle(out); out.sort(key=lambda o: 'ref_audio' not in o); (W / 'train.jsonl').write_text('\n'.join(json.dumps(o, ensure_ascii=False) for o in out), 'utf-8')
q = lambda p: json.dumps(str(p).replace('\\', '/'), ensure_ascii=False)
(W / 'set.yaml').write_text(f"""pretrained_path: {q(HERE.parent / '모델' / 'VoxCPM2')}
train_manifest: {q(W / 'train.jsonl')}
sample_rate: 16000
out_sample_rate: 48000
batch_size: 1
grad_accum_steps: 8
num_workers: 0
preprocessing_num_workers: 1
num_iters: {STEPS + 1}
log_interval: 1
valid_interval: 100000
save_interval: {STEPS}
learning_rate: 0.0001
weight_decay: 0.01
warmup_steps: 30
max_steps: 301
max_batch_tokens: 0
max_grad_norm: 1.0
save_path: {q(W / 'out')}
tensorboard: {q(W / 'out' / 'logs')}
lambdas: {{loss/diff: 1.0, loss/stop: 1.0}}
lora: {{enable_lm: true, enable_dit: true, enable_proj: false, r: 32, alpha: 32, dropout: 0.0}}
""", 'utf-8')
os.environ.update(TEACH='1', PYTORCH_CUDA_ALLOC_CONF='expandable_segments:True', HF_HUB_OFFLINE='1', HF_DATASETS_CACHE=str(W / 'cache')); print('pieces', len(out), flush=True)
sys.argv = ['train', '--config_path', str(W / 'set.yaml')]
try: runpy.run_path(str(HERE / 'scripts' / 'train_voxcpm_finetune.py'), run_name='__main__')
except SystemExit as e:
    if e.code: raise
got = W / 'out' / f'step_{STEPS:07d}'; (V / '학습').mkdir(exist_ok=True)
for n in ('lora_config.json', 'lora_weights.safetensors'): shutil.copy(got / n, V / '학습' / (n + '.new'))
for n in ('lora_config.json', 'lora_weights.safetensors'): os.replace(V / '학습' / (n + '.new'), V / '학습' / n)
shutil.rmtree(W, ignore_errors=True); print('[taught]', flush=True)
