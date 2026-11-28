import { mkdir, open, readFile, unlink } from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
function alive(pid) { try { process.kill(pid,0);return true; }catch(e){return e.code!=='ESRCH';} }
export async function acquireLock(directory) {
  if(typeof directory==='object'){if(directory.acquireLease)return directory.acquireLease();directory=directory.directory;}
  await mkdir(directory,{recursive:true});const file=path.join(directory,'collector.lock');const recovery=path.join(directory,'collector.recovery');
  let handle;
  try {handle=await open(file,'wx');}catch(error){
    if(error.code!=='EEXIST')throw error;
    let guard;
    try {
      guard=await open(recovery,'wx');
      const prior=JSON.parse(await readFile(file,'utf8'));
      if(!Number.isInteger(prior.pid)||alive(prior.pid))throw new Error('busy');
      await unlink(file);handle=await open(file,'wx');
    }catch {throw new Error('収集処理が実行中、またはロックを安全に復旧できません。');}
    finally {if(guard){await guard.close();await unlink(recovery).catch(()=>{});}}
  }
  const token=randomUUID();await handle.writeFile(JSON.stringify({pid:process.pid,token,startedAt:new Date().toISOString()}));await handle.sync();
  return async()=>{await handle.close();const current=JSON.parse(await readFile(file,'utf8'));if(current.token===token)await unlink(file);};
}
