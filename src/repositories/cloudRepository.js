import {indexExport} from './firestoreIndex.js';
import {Storage} from '@google-cloud/storage';
import {randomUUID} from 'node:crypto';
import {emptyState} from './localRepository.js';
// A single generation-guarded envelope fences every state write and lease renewal.
export class CloudRepository {
 constructor(bucket,{storage=new Storage(),clock=Date.now}={}){if(!bucket)throw new Error('ARCHIVE_BUCKET required');this.bucket=storage.bucket(bucket);this.clock=clock;this.directory=process.env.DATA_DIR||'/tmp/cla';this.token=null;}
 async envelope(){const file=this.bucket.file('state/archive.json');try{const [meta]=await file.getMetadata();const [bytes]=await this.bucket.file(file.name,{generation:meta.generation}).download();return {value:JSON.parse(bytes.toString()),generation:meta.generation};}catch(e){if(e.code===404){try{await file.getMetadata();}catch(missing){if(missing.code===404)return {value:{state:emptyState()},generation:0};throw missing;}return this.envelope();}throw e;}}
 async replace(value,generation){await this.bucket.file('state/archive.json').save(JSON.stringify(value),{resumable:false,contentType:'application/json',preconditionOpts:{ifGenerationMatch:generation}});}
 async update(change){for(let i=0;i<8;i++){const current=await this.envelope();const value=change(current.value);try{await this.replace(value,current.generation);return;}catch(e){if(e.code!==412)throw e;}}throw new Error('Concurrent state update');}
 async read(){return (await this.envelope()).value.state;}
 async write(state){await this.update(v=>{this.assertLease(v);return {...v,state};});}
 assertLease(v){if(!this.token||v.lease?.token!==this.token||v.lease.expiresAt<=this.clock())throw new Error('Collector lease lost');}
 async acquireLease(){const token=randomUUID();await this.update(v=>{if(v.lease?.expiresAt>this.clock())throw new Error('Collector already running');return {...v,lease:{token,expiresAt:this.clock()+120000}};});this.token=token;const timer=setInterval(()=>this.update(v=>{this.assertLease(v);return {...v,lease:{token,expiresAt:this.clock()+120000}};}).catch(()=>{this.token=null;clearInterval(timer);}),30000);timer.unref();return async()=>{clearInterval(timer);if(this.token===token)await this.update(v=>v.lease?.token===token?{...v,lease:null}:v);this.token=null;};}
 async publishExport(result){const manifestFile=this.bucket.file(`exports/${result.manifest.version}/manifest.json`);try{const [bytes]=await manifestFile.download();result.manifest=JSON.parse(bytes.toString());}catch(e){if(e.code!==404)throw e;}await indexExport(await this.read(),result.manifest,{assertLease:async()=>this.assertLease((await this.envelope()).value)});for(const [name,content] of Object.entries({...result.files,'manifest.json':JSON.stringify(result.manifest)})){this.assertLease((await this.envelope()).value);try{await this.bucket.file(`exports/${result.manifest.version}/${name}`).save(content,{resumable:false,contentType:'text/plain; charset=utf-8',preconditionOpts:{ifGenerationMatch:0}});}catch(e){if(e.code!==412)throw e;}}await this.update(v=>{this.assertLease(v);return {...v,exportManifest:result.manifest};});return result.manifest;}
 async lastExport(){return (await this.envelope()).value.exportManifest||null;}
}
