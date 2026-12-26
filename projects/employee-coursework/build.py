"""Validate the authored curriculum and generate portable reader editions."""
import sys, json
from pathlib import Path
from collections import Counter, defaultdict
from urllib.parse import urlsplit

ROOT=Path(__file__).resolve().parent
def check(d):
    groups=d['groups']
    fields={f['id']:g['id'] for g in groups for f in g['fields']}
    assert len(groups)==len(set(g['id'] for g in groups))==99
    assert len(fields)==len({f['name'] for g in groups for f in g['fields']})==297
    assert Counter(Counter(a['school'] for a in groups).values())=={9:11}
    assert Counter(Counter((a['school'],a['department']) for a in groups).values())=={3:33}
    for g in groups:
        assert len(g['books'])==len(set(g['books']))==2 and len(g['fields'])==3
        for k in ['course','repo','docs','related']:
            if k=='related' and k not in g: continue
            u=urlsplit(g[k]['url'])
            assert u.scheme=='https' and u.hostname and not u.username and g[k]['title']
            if k=='repo': assert u.hostname=='github.com' and len(u.path.strip('/').split('/'))>=2
        for f in g['fields']:
            assert len(f['topics'])==len(set(f['topics']))==3 and all(f['topics'])
            assert all(f[k] for k in ['name','role','tools','foundation','practice','research','sample','check'])
    assert len(d['studios'])==len(set(x['fieldId'] for x in d['studios']))==24
    for x in d['studios']:
        assert x['fieldId'] in fields and all(len(x[k])>=200 for k in ['concept','worked','lab','pitfall','defense'])
    assert len(d['routes'])==len(set((r['kind'],r['name']) for r in d['routes']))==313
    for r in d['routes']:
        assert fields[r['fieldId']]==r['groupId'] and r['reason'] and r['source']
        assert not r['source'].startswith('/') and '..' not in r['source']
    print('Validated 297 pathways, 313 routes and 24 studios.')
if __name__=='__main__':
    data=json.loads((ROOT/'catalog.json').read_text(encoding='utf-8'))
    check(data)
    if '--check' not in sys.argv:
        output=Path(sys.argv[1] if len(sys.argv)>1 else 'dist')
        output.mkdir(parents=True,exist_ok=True)
        shell=(ROOT/'index.html').read_text(encoding='utf-8')
        assert shell.count('/*CATALOG*/null')==1
        (output/'Employees-Zero-to-PhD.html').write_text(shell.replace('/*CATALOG*/null',json.dumps(data,ensure_ascii=True,separators=(',',':')).replace('<',r'\u003c')),encoding='utf-8')
        from handbook import render
        render(data,output/'Employees-Zero-to-PhD.pdf')
