#!/usr/bin/env python3
"""port-labels.py <v8>/src: the functions of Maglev that use a plain label or deferred code where the port makes structured WebAssembly. Such a function gives up its whole compilation ("poisoned"), in silence in a release build.
Those named in KNOWN run only with debug checks on, or never in structured code; any other is a fault, and the exit code is 1."""
KNOWN = {'JumpToDeferredIf', 'LoadThinStringValue', 'AssertElidedWriteBarrier', 'CheckAndEmitDeferredIndirectPointerWriteBarrier', 'StoreFixedArrayElementWithWriteBarrier', 'AttemptOnStackReplacement', 'Prologue', 'MaybeEmitDeoptBuiltinsCall'}
import re, sys, os
found = 0
N=sys.argv[1]
def pre(s):
    out=[];st=[]
    for l in s.split('\n'):
        m=re.match(r'\s*#\s*(if|ifdef|ifndef|elif|else|endif)\b(.*)',l)
        if m:
            k,c=m.group(1),m.group(2)
            def ev(k,c):
                c=c.split('//')[0]
                if k=='ifdef': return {'DEBUG':False,'V8_TARGET_ARCH_WASM':True,'V8_ENABLE_WEBASSEMBLY':True,'V8_ENABLE_MAGLEV':True}.get(c.strip())
                if k=='ifndef':
                    v=ev('ifdef',c); return None if v is None else not v
                e=re.sub(r'defined\s*\(\s*(\w+)\s*\)',r'\1',c)
                e=re.sub(r'defined\s+(\w+)',r'\1',e)
                names=set(re.findall(r'[A-Za-z_]\w*',e))
                val={}
                for n in names:
                    if n=='V8_TARGET_ARCH_WASM' : val[n]=1
                    elif n.startswith('V8_TARGET_ARCH_') or n in('DEBUG','V8_JITLESS','V8_COMPRESS_POINTERS','V8_ENABLE_SANDBOX'): val[n]=0
                    elif n in('V8_ENABLE_WEBASSEMBLY',): val[n]=1
                    else: return None
                e=re.sub(r'!(?!=)',' not ',e.replace('&&',' and ').replace('||',' or ').replace('\\',' '))
                try: return bool(eval(e,{},val))
                except Exception: return None
            if k in('if','ifdef','ifndef'): v=ev(k,c); st.append([v, v])
            elif k=='elif':
                v=ev('if',c); taken=st[-1][1]; st[-1][0]=False if taken else v; st[-1][1]=taken or v
            elif k=='else': st[-1][0]= (not st[-1][1]) if st[-1][1] is not None else None
            else: st.pop()
            out.append(''); continue
        out.append('' if any(x[0] is False for x in st) else l)
    s='\n'.join(out); return re.sub(r'//[^\n]*','',s)
def funcs(s):
    for m in re.finditer(r'^(?=\S)(?!namespace|#|\})[^;{}]*?\{\n.*?^\}',s,flags=re.M|re.S):
        t=m.group(0); n=re.search(r'([\w:~<>]+)\s*\(',t)
        yield (n.group(1) if n else t[:40]),t
bad=re.compile(r'\b(MakeDeferredCode|JumpToDeferredIf|bind)\s*\(|\bZoneLabelRef\s+\w+\s*\(\s*(?:masm|this)\s*\)|\bLabel\s+\w+')
for f in ['maglev/maglev-ir.cc','maglev/maglev-assembler.cc','maglev/maglev-assembler-inl.h','maglev/wasm/maglev-ir-wasm.cc','maglev/wasm/maglev-assembler-wasm.cc','maglev/wasm/maglev-assembler-wasm-inl.h']:
    s=pre(open(os.path.join(N,f)).read())
    for n,b in funcs(s):
        if 'SetValueLocation' in n: continue
        hits=sorted(set(re.sub(r'\s+',' ',x.group(0)) for x in bad.finditer(b)))
        if not hits: continue
        struct='structured_maglev_active' in b; bi=len(re.findall(r'BeginStructured\w*Label',b)); 
        labels=len(re.findall(r'\bLabel\s+(\w+(?:\s*,\s*\w+)*)\s*;',b))
        if not struct and any(('Deferred' in h or 'bind' in h) for h in hits) or (not struct and bi==0):
            if n.split('::')[-1] not in KNOWN: print(f, n, hits); found = 1
sys.exit(found)
