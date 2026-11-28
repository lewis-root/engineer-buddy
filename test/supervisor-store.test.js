import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { execFileSync } from 'node:child_process';
import { openSupervisorStore } from '../src/agent/supervisor-store.js';
function repo() { const root = fs.mkdtempSync(path.join(os.tmpdir(), 'buddy-state-')); const git = (...args) => execFileSync('git', args, { cwd: root, stdio: 'ignore' }); git('init','-q'); git('config','user.name','Test'); git('config','user.email','test@example.com'); fs.writeFileSync(path.join(root, '.gitignore'), '.buddy/\n'); fs.writeFileSync(path.join(root, 'a.txt'), 'before'); git('add','.'); git('commit','-qm','init'); return root; }
const ticket = () => [{id:'1',title:'Work',acceptance:'Done',depends_on:[],status:'working',attempts:1}];

test('checkpoint is atomic, locked and resumes only matching workspace and task', () => {
 const root=repo(); const options={task:'do work', verifyCmd:'npm test'}; let s=openSupervisorStore(root, options); s.save(ticket());
 assert.throws(()=>openSupervisorStore(root, options), /locked/); s.close();
 s=openSupervisorStore(root, {...options,resume:true}); assert.equal(s.saved.tickets[0].status,'pending'); s.close();
 assert.throws(()=>openSupervisorStore(root,{task:'other',verifyCmd:'npm test',resume:true}), /does not match/);
 fs.writeFileSync(path.join(root,'a.txt'),'changed after checkpoint');
 assert.throws(()=>openSupervisorStore(root,{...options,resume:true}), /differs/);
});

test('state refuses overwrite and checkpoints updated work fingerprint', () => {
 const root=repo(), opts={task:'x',verifyCmd:'test'}; const s=openSupervisorStore(root,opts);
 fs.writeFileSync(path.join(root,'a.txt'),'agent change'); s.save(ticket()); s.close();
 assert.throws(()=>openSupervisorStore(root,opts), /already exists/);
 const resumed=openSupervisorStore(root,{...opts,resume:true}); assert.equal(resumed.saved.tickets[0].attempts,1); resumed.close();
});

test('checkpoint rejects malformed persisted tickets and profile changes', () => {
 const root=repo(), opts={task:'x',verifyCmd:'test',profile:'worker-a'}; let s=openSupervisorStore(root,opts); s.save(ticket()); s.close();
 assert.throws(()=>openSupervisorStore(root,{...opts,profile:'worker-b',resume:true}),/does not match/);
 const file=path.join(root,'.buddy','supervisor-run.json'); const obj=JSON.parse(fs.readFileSync(file)); obj.tickets[0].depends_on=['missing']; fs.writeFileSync(file,JSON.stringify(obj));
 assert.throws(()=>openSupervisorStore(root,{...opts,resume:true}),/does not match/);
});

test('supervisor persists a blocked ticket and resumes it without replanning', async () => {
 const { supervise } = await import('../src/agent/supervisor.js');
 const root=repo(), opts={task:'x',verifyCmd:'test'}; let s=openSupervisorStore(root,opts);
 const plan=async()=>[{id:'1',title:'Implement',acceptance:'done',depends_on:[],status:'pending',attempts:0}];
 const first=await supervise({task:'x',plan,work:async()=>({ok:false,reason:'stopped'}),verify:async()=>({ok:true}),evidence:async()=>({}),review:async()=>({decision:'approve',reason:'ok'}),onState:t=>s.save(t)});
 assert.equal(first.complete,false); s.close(); s=openSupervisorStore(root,{...opts,resume:true});
 let planned=false;
 const second=await supervise({task:'x',initialTickets:s.saved.tickets,plan:async()=>{planned=true;return [];},work:async()=>({ok:true}),verify:async()=>({ok:true}),evidence:async()=>({}),review:async()=>({decision:'approve',reason:'ok'}),onState:t=>s.save(t)});
 assert.equal(second.complete,true); assert.equal(second.tickets[0].attempts,2); assert.equal(planned,false); s.close();
});
