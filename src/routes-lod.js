import {exportJsonLd,relationRows,context} from './lod/jsonldExporter.js';
import {toTurtle,toCsv,toQuads} from './lod/formats.js';
import {vocabulary} from './lod/vocabulary.js';
import {publicState} from './services/sources.js';
const escape=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function html(title,doc){return `<!doctype html><html lang="ja"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${escape(title)} | CLA</title><link rel="stylesheet" href="/css/style.css"><main><section class="panel"><h1>${escape(title)}</h1><p><a href="/#open-data">OPEN DATA</a> / <a href="/lod/dataset.jsonld">JSON-LD</a> / <a href="/lod/dataset.ttl">Turtle</a> / <a href="/vocab/">語彙</a></p><pre class="long-text">${escape(JSON.stringify(doc,null,2))}</pre></section></main></html>`;}
async function representation(req,res,doc,title){res.set('Vary','Accept');const accept=req.get('accept')||'';if(accept.includes('text/turtle'))return res.type('text/turtle').send(await toTurtle(doc));if(accept.includes('text/html'))return res.type('html').send(html(title,doc));return res.type('application/ld+json').send(JSON.stringify(doc,null,2));}
export function registerLodRoutes(app,{repository,sourcesLoader,baseUrl}){
 async function state(){return publicState(await repository.read(),await sourcesLoader(),{lod:true});}
 app.get(['/api/export/jsonld','/lod/dataset.jsonld'],async(_req,res)=>res.type('application/ld+json').send(JSON.stringify(exportJsonLd(await state(),baseUrl),null,2)));
 app.get('/lod/dataset.ttl',async(_req,res)=>res.type('text/turtle').send(await toTurtle(exportJsonLd(await state(),baseUrl))));
 app.get('/lod/dataset.csv',async(_req,res)=>res.type('text/csv; charset=utf-8').send(toCsv(relationRows(await state(),baseUrl))));
 app.get('/lod/metadata.jsonld',async(_req,res)=>{const doc=exportJsonLd(await state(),baseUrl);res.type('application/ld+json').send(JSON.stringify({'@context':doc['@context'],...doc['@graph'][0]},null,2));});
 app.get('/api/dataset',async(_req,res)=>{const s=await state();const doc=exportJsonLd(s,baseUrl);res.json({articles:s.articles.length,incidents:s.incidents.length,cves:s.vulnerabilities.length,cwes:new Set(s.vulnerabilities.flatMap(v=>v.cweIds||[])).size,relations:relationRows(s,baseUrl).length,triples:(await toQuads(doc)).length,version:doc['@graph'][0]['schema:version'],updatedAt:doc['@graph'][0]['dct:modified']||null,baseUrl,license:'CC BY 4.0 — 独自の関係性のみ',formats:['JSON-LD','Turtle','CSV']});});
 app.get('/dataset',async(req,res)=>{const doc=exportJsonLd(await state(),baseUrl);await representation(req,res,{'@context':doc['@context'],...doc['@graph'][0]},'データセット');});
 app.get(['/vocab/','/vocab/:term'],async(req,res)=>{const doc=vocabulary(baseUrl,req.params.term);if(!doc['@graph'].length)return res.status(404).json({error:'Unknown vocabulary term'});await representation(req,res,doc,req.params.term||'CLA語彙定義');});
 app.get('/vocab/scheme/:id',async(req,res)=>{if(!['incident','cause','impact','industry'].includes(req.params.id))return res.status(404).end();await representation(req,res,{'@context':context(baseUrl),'@id':`${baseUrl}/vocab/scheme/${req.params.id}`,'@type':'skos:ConceptScheme','skos:prefLabel':req.params.id},'分類体系');});
 app.get(['/id/:type/:id','/resource/:type/:id'],async(req,res)=>{
  const doc=exportJsonLd(await state(),baseUrl);const uri=`${baseUrl}/id/${req.params.type}/${encodeURIComponent(req.params.id)}`;const found=doc['@graph'].some(n=>n['@id']===uri);if(!found)return res.status(404).json({error:'Resource not found'});
  const references=value=>value&&typeof value==='object'&&(value['@id']===uri||Object.values(value).some(v=>Array.isArray(v)?v.some(references):references(v)));
  const graph=doc['@graph'].filter(n=>n['@id']===uri||Object.entries(n).some(([k,v])=>k!=='@id'&&references(v)));
  await representation(req,res,{'@context':doc['@context'],'@graph':graph},req.params.id);
 });
 app.get('/lod/cve/:id',async(req,res)=>{
  const s=await state();if(!s.vulnerabilities.some(v=>v.cveId===req.params.id))return res.status(404).json({error:'CVE not found'});
  const subset={...s,articles:s.articles.filter(a=>a.cveIds.includes(req.params.id)),vulnerabilities:s.vulnerabilities.filter(v=>v.cveId===req.params.id),relations:s.relations.filter(r=>r.cveId===req.params.id),incidents:s.incidents.filter(i=>i.cveIds.includes(req.params.id))};await representation(req,res,exportJsonLd(subset,baseUrl),req.params.id);
 });
}
