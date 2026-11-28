import {mkdir,writeFile,rename,readFile} from 'node:fs/promises';
import path from 'node:path';
import {createHash,randomUUID} from 'node:crypto';
import {publicState} from '../services/sources.js';
import {exportJsonLd,relationRows} from './jsonldExporter.js';
import {toTurtle,toCsv,toQuads,equivalent} from './formats.js';
export async function createExport(state,sources,base){
 const filtered=publicState(state,sources,{lod:true});const doc=exportJsonLd(filtered,base);const json=JSON.stringify(doc,null,2),turtle=await toTurtle(doc);if(!await equivalent(doc,turtle))throw new Error('RDF graph mismatch');
 const version=createHash('sha256').update(JSON.stringify([doc,sources.map(s=>({id:s.id,enabled:s.enabled,permissions:s.permissions}))])).digest('hex').slice(0,24);
 const rows=relationRows(filtered,base);const manifest={version,generatedAt:new Date().toISOString(),modifiedAt:doc['@graph'][0]['dct:modified']||null,articleCount:filtered.articles.length,cveCount:filtered.vulnerabilities.length,incidentCount:filtered.incidents.length,relationCount:rows.length,tripleCount:(await toQuads(doc)).length,license:'CC BY 4.0 (CLA original relationships only)',formats:['jsonld','ttl','csv']};
 return {manifest,files:{'dataset.jsonld':json,'dataset.ttl':turtle,'dataset.csv':toCsv(rows),'metadata.jsonld':JSON.stringify({'@context':doc['@context'],...doc['@graph'][0]},null,2)}};
}
export async function saveExport(repository,sources,base){
 const state=await repository.read();const result=await createExport(state,sources,base);if(repository.publishExport)return repository.publishExport(result);const root=path.join(repository.directory,'exports');const folder=path.join(root,result.manifest.version);
 let existing=null;
 try{existing=JSON.parse(await readFile(path.join(folder,'manifest.json'),'utf8'));}catch(e){if(e.code!=='ENOENT')throw e;}
 if(existing?.version===result.manifest.version) result.manifest=existing;
 else {
  await mkdir(folder,{recursive:true});
  for(const [name,content] of Object.entries(result.files))await writeFile(path.join(folder,name),content,'utf8');
  await writeFile(path.join(folder,'manifest.json'),JSON.stringify(result.manifest,null,2),'utf8');
 }
 const tmp=path.join(root,`latest-${randomUUID()}.tmp`);await writeFile(tmp,JSON.stringify(result.manifest,null,2),'utf8');await rename(tmp,path.join(root,'latest.json'));return result.manifest;
}
export async function lastExport(repository){if(repository.lastExport)return repository.lastExport();try{return JSON.parse(await readFile(path.join(repository.directory,'exports','latest.json'),'utf8'));}catch(e){if(e.code==='ENOENT')return null;throw e;}}
