import {GoogleAuth} from 'google-auth-library';
import {createHash} from 'node:crypto';
import {publicState,loadSources} from '../services/sources.js';
function value(v){if(v===null)return {nullValue:null};if(typeof v==='boolean')return {booleanValue:v};if(typeof v==='number')return Number.isInteger(v)?{integerValue:String(v)}:{doubleValue:v};if(typeof v==='string')return {stringValue:v};if(Array.isArray(v))return {arrayValue:{values:v.filter(x=>x!==undefined).map(value)}};return {mapValue:{fields:fields(v)}};}
function fields(v){return Object.fromEntries(Object.entries(v).filter(([,x])=>x!==undefined).map(([k,x])=>[k,value(x)]));}
// Versioned indexes never let an expired collector overwrite a newer index.
export async function indexExport(state,manifest,{database=process.env.FIRESTORE_DATABASE,project=process.env.GOOGLE_CLOUD_PROJECT,request,assertLease=async()=>{}}={}){
 if(!database)return;if(!project)throw Error('GOOGLE_CLOUD_PROJECT required');
 const root=`projects/${project}/databases/${database}/documents/cla_exports/${manifest.version}`;
 const s=publicState(state,await loadSources());const groups={cla_articles:s.articles,cla_vulnerabilities:s.vulnerabilities,cla_relations:s.relations,cla_incidents:s.incidents,cla_collection_logs:s.logs.slice(-30)};
 const writes=[];for(const [collection,items] of Object.entries(groups))for(const item of items){const key={cla_articles:'articleId',cla_vulnerabilities:'cveId',cla_relations:'relationId',cla_incidents:'incidentId',cla_collection_logs:'executionId'}[collection];const id=item[key]||createHash('sha256').update(JSON.stringify(item)).digest('hex');writes.push({update:{name:`${root}/${collection}/${encodeURIComponent(id)}`,fields:fields(item)}});}
 writes.push({update:{name:root,fields:fields(manifest)}});
 const client=request?null:await new GoogleAuth({scopes:['https://www.googleapis.com/auth/datastore']}).getClient();
 for(let i=0;i<writes.length;i+=200){await assertLease();const args={url:`https://firestore.googleapis.com/v1/projects/${project}/databases/${database}/documents:commit`,method:'POST',data:{writes:writes.slice(i,i+200)}};if(request)await request(args);else await client.request(args);}
}
