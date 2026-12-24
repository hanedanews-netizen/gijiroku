// One-command private discovery, original verification, rule proposal and isolated regression.
// No source or registry is uploaded; no active registry is overwritten.
import fs from 'node:fs';import path from 'node:path';import {spawnSync} from 'node:child_process';import {fileURLToPath} from 'node:url';
const [directory,...pdfs]=process.argv.slice(2);
if(!directory||!pdfs.length)throw Error('Usage: node tools/pagination-learn.mjs PRIVATE_NEW_RUN_DIR input1.pdf ...');
const root=path.resolve(directory);fs.mkdirSync(root,{recursive:false});
const tools=path.dirname(fileURLToPath(import.meta.url)),dist=path.dirname(tools);
function run(name,exe,args){const r=spawnSync(exe,args,{encoding:'utf8',windowsHide:true,shell:false,maxBuffer:20*1024*1024,timeout:600000});fs.writeFileSync(path.join(root,name+'.log'),(r.stdout||'')+(r.stderr||''));if(r.error||r.status!==0)throw Error(name+' failed; see its private log');console.log(name+' PASS');}
const raw=path.join(root,'corpus.json'),verified=path.join(root,'verified.json'),candidate=path.join(root,'registry-candidate.mjs');
run('scan',process.execPath,[path.join(tools,'pagination-scan.mjs'),raw,...pdfs.map(x=>path.resolve(x))]);
run('verify',process.env.PYTHON||(process.platform==='win32'?'python':'python3'),[path.join(tools,'pagination-verify-layout.py'),raw,verified]);
run('learn',process.execPath,[path.join(tools,'pagination-rule-learning.mjs'),verified,candidate]);
const stage=path.join(root,'stage');fs.mkdirSync(path.join(stage,'assets'),{recursive:true});fs.mkdirSync(path.join(stage,'tests'),{recursive:true});
for(const n of ['pagination-rule-engine.mjs','pdf-page-normalizer.mjs'])fs.copyFileSync(path.join(dist,'assets',n),path.join(stage,'assets',n));
fs.copyFileSync(candidate,path.join(stage,'assets','pagination-rule-registry.mjs'));
for(const n of ['page-normalizer.test.mjs','pagination-learning.test.mjs']){fs.copyFileSync(path.join(dist,'tests',n),path.join(stage,'tests',n));run(n,process.execPath,[path.join(stage,'tests',n)]);}
fs.writeFileSync(path.join(root,'status.json'),JSON.stringify({status:'candidate-validated-not-published',candidate:'stage/assets/pagination-rule-registry.mjs'}));
console.log('Candidate verified in isolation; active registry unchanged.');
