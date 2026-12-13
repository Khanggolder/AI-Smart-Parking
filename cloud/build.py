"""Build a separate Vercel package from a clean checkout and an external RC2 release."""
from pathlib import Path
import hashlib, shutil
import argparse
SHA='488ed38efe016ad9a6aea42973909b77372f7331b13da7cb9d4d81c23608dada'
ENTRY="""import os
from pathlib import Path
base = Path(__file__).resolve().parent
os.environ.update(PARKING_STORAGE='supabase', AI_DEVICE='cpu', OMP_NUM_THREADS='1',
                  OPENBLAS_NUM_THREADS='1', MKL_NUM_THREADS='1', UPLOAD_MAX_MB='4',
                  AI_CHECKPOINT_PATH=str(base/'model/best.pt'),
                  AI_THRESHOLD_CONFIG=str(base/'model/threshold_candidate.json'))
for name in ('SUPABASE_URL','SUPABASE_SECRET_KEY','DATABASE_URL','JWT_SECRET_KEY','CORS_ORIGINS'):
    if not os.environ.get(name):
        raise RuntimeError('Missing environment setting: '+name)
if len(os.environ['JWT_SECRET_KEY'].encode()) < 32:
    raise RuntimeError('JWT_SECRET_KEY must contain at least 32 bytes')
from app.main import app
"""
ENGINE="""from functools import lru_cache
from threading import Lock

_single = Lock()

@lru_cache(maxsize=1)
def engine():
    from src.model_loader import ModelLoader, Settings
    from src.inference import InferenceEngine
    import cv2, torch
    torch.set_num_threads(1)
    cv2.setNumThreads(1)
    loader=ModelLoader(Settings.load())
    if loader.model_version!='mobilenetv3-small-w2-488ed38efe01' or abs(loader.threshold-0.90)>1e-7:
        raise RuntimeError('Unexpected rc2 model')
    return InferenceEngine(loader)

def classify(camera_id, payload, image):
    from src.preprocessing import InputError
    with _single:
        ai=engine()
        try:
            result=ai.infer(image, payload)
        except InputError as exc:
            raise AIJobError('AI_REJECTED_INPUT') from exc
        return dict(camera_id=camera_id, model_version=ai.loader.model_version,
                    threshold=ai.loader.threshold, predictions=result.predictions,
                    processing_time_ms=result.total_ms)

"""
CHECK="""import os, secrets, resource, time
os.environ.update(DATABASE_URL='postgresql://localhost:5432/unused',
    SUPABASE_URL='https://example.invalid',SUPABASE_SECRET_KEY='stub',
    CORS_ORIGINS='http://localhost:8081', JWT_SECRET_KEY=secrets.token_hex(32))
from index import app
from fastapi.testclient import TestClient
from app.services.ai_client import infer
from app.services.cloud_images import enabled
from PIL import Image,ImageDraw
import io
with TestClient(app) as client:
    assert client.get('/api/v1/health').json()['status']=='ok'
    assert client.post('/v1/infer').status_code==404
    assert enabled()
print('FASTAPI OK - local test, no network')
img=Image.new('RGB',(1280,720),'grey')
draw=ImageDraw.Draw(img)
spots=[]
for i in range(37):
    a,b=12+157*(i%8),10+140*(i//8)
    pts=[(a,b),(a+140,b),(a+132,b+120),(a+5,b+120)]
    draw.polygon(pts,fill=(i*6,110,130),outline='white')
    spots.append({'id':str(i+1),'polygon':[dict(x=x/1279,y=y/719) for x,y in pts]})
buf=io.BytesIO()
img.save(buf,'JPEG')
for j in range(2):
    t=time.perf_counter()
    result=infer('demo',spots,buf.getvalue(),'image/jpeg')
    assert len(result.predictions)==37 and result.threshold==0.9
    print('AI ADAPTER 37/37',result.model_version,round(time.perf_counter()-t,3),'s')
print('Process peak RSS MiB:',round(resource.getrusage(resource.RUSAGE_SELF).ru_maxrss/1024,1))
print('CLOUD PACKAGE LOCAL CHECK OK')
"""
REQ="""--extra-index-url https://download.pytorch.org/whl/cpu
torch==2.11.0+cpu
torchvision==0.26.0+cpu
numpy==2.4.6
opencv-python-headless==5.0.0.93
Pillow==13.0.0
PyYAML==6.0.3
fastapi==0.162.0
uvicorn==0.54.0
python-multipart==0.0.32
SQLAlchemy>=2.0,<3.0
psycopg[binary]>=3.2,<4
pydantic-settings>=2.4,<3
httpx>=0.27,<1
PyJWT>=2.9,<3
argon2-cffi>=23.1,<26
"""
DOCKER="""FROM python:3.12-slim
WORKDIR /srv/parking
COPY deploy/requirements.txt ./
RUN python -m pip install --no-cache-dir -r requirements.txt && python -m pip check
COPY deploy/ ./
COPY verify/smoke.py ./
CMD ["python","-B","-u","smoke.py"]
"""
def build(source,ai,rc,out):
    root=out/'deploy'
    out.mkdir(parents=True, exist_ok=True)
    if any(out.iterdir()): raise SystemExit('Output folder must be empty')
    def put(name,body):
        path=root/name
        path.parent.mkdir(parents=True,exist_ok=True)
        path.write_text(body,encoding='utf8')
    if hashlib.sha256((rc/'model/best.pt').read_bytes()).hexdigest()!=SHA:
        raise SystemExit('Wrong rc2 checksum')
    for f in source.rglob('*.py'):
        if f.is_symlink() or not all(t.isidentifier() for t in f.relative_to(source).with_suffix('').parts):
            continue
        put(Path('app')/f.relative_to(source),f.read_text(encoding='utf-8-sig'))
    for name in ('inference','model_loader','model_runtime','preprocessing','confidence_utils','w1_crop'):
        put('src/'+name+'.py',(ai/'src'/(name+'.py')).read_text())
    put('src/__init__.py','')
    put('configs/inference.yaml',(ai/'configs/inference.yaml').read_text())
    put('model/threshold_candidate.json',(rc/'threshold_candidate.json').read_text())
    shutil.copyfile(rc/'model/best.pt',root/'model/best.pt')
    put('index.py',ENTRY)
    put('requirements.txt',REQ)
    put('.python-version','3.12\n')
    (out/'.gitignore').write_text('*\n')
    put('.vercelignore','.env*\n__pycache__/\n*.pyc\n.venv/\n.git/\n')
    def edit(name,old,new):
        s=(root/name).read_text()
        if s.count(old)!=1: raise SystemExit('Incompatible source: '+name)
        put(name,s.replace(old,new))
    name='app/services/ai_client.py'
    s=(root/name).read_text()
    a=s.index('def create_http_client(')
    b=s.index('def infer(',a)
    c=s.index('    try:\n        with create_http_client',b)
    d=s.index('    except (ValueError, ValidationError)',c)
    put(name,'"""Embedded rc2 inference with strict output validation."""\n'+s[s.index('import json'):a]+ENGINE+s[b:c]+'    raw = classify(camera_id, payload, image)\n    try:\n        output = AIResponse.model_validate(raw)\n'+s[d:])
    name='app/api/snapshots.py'
    edit(name,'    db.refresh(item)\n    background_tasks.add_task(run_snapshot_job, snapshot_id)','    run_snapshot_job(snapshot_id)\n    db.refresh(item)')
    edit(name,'    background_tasks: BackgroundTasks,\n','')
    edit(name,'APIRouter, BackgroundTasks, Depends','APIRouter, Depends')
    edit('app/db/session.py','pool_pre_ping=True','pool_pre_ping=True, pool_size=1, max_overflow=1, connect_args={"prepare_threshold": None}')
    for f in root.rglob('*.py'):
        compile(f.read_text(),str(f),'exec')
    (out/'.dockerignore').write_text("**/.env*\n**/.vercel\n**/.git\n**/__pycache__\n")
    (out/'verify').mkdir()
    (out/'verify/smoke.py').write_text(CHECK)
    (out/'verify/Dockerfile').write_text(DOCKER)
    print('PACKAGE CREATED - no deployment, no .env copied')

if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("release", type=Path, help="Directory containing model/best.pt and threshold_candidate.json")
    args = parser.parse_args()
    repo = Path(__file__).resolve().parents[1]
    build(repo / "backend/app", repo / "ai-service", args.release.resolve(), repo / "cloud/out")
