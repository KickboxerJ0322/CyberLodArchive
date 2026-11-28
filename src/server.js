import { statistics } from './services/statistics.js';
import { graphData } from './services/graph.js';
import express from 'express';
import helmet from 'helmet';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { readFileSync } from 'node:fs';
import { config } from './config/index.js';
import {createRepository} from './repositories/index.js';
import { loadSources, publicState } from './services/sources.js';
import { registerLodRoutes } from './routes-lod.js';
import {nextCollectionAt as nextScheduledAt} from './services/schedule.js';
export function createApp({ repository = createRepository(), sourcesLoader = loadSources, baseUrl = config.baseUrl } = {}) {
  const app = express();
  app.disable('x-powered-by'); app.use(helmet());
  // CodeAudit public proof only: not a credential, ticket, or general file endpoint.
  app.get('/.well-known/codeaudit-verification.txt', (_req, res) => {
    res.set('Cache-Control', 'no-store');
    if (Date.now() >= Date.parse('2026-11-29T23:00:00Z')) return res.status(404).end();
    let proof;
    try { proof = readFileSync(new URL('../config/codeaudit-verification.txt', import.meta.url), 'utf8'); }
    catch { return res.status(404).end(); }
    if (!/^codeaudit-verification=[0-9a-f]{64}\r?\n?$/.test(proof)) return res.status(404).end();
    return res.type('text/plain').send(proof);
  });
  app.get('/vendor/cytoscape.min.js',(_req,res)=>res.sendFile(fileURLToPath(new URL('../node_modules/cytoscape/dist/cytoscape.min.js',import.meta.url))));
  app.get('/vendor/chart.umd.js',(_req,res)=>res.sendFile(fileURLToPath(new URL('../node_modules/chart.js/dist/chart.umd.js',import.meta.url))));
  app.use('/assets', express.static(fileURLToPath(new URL('../public/assets', import.meta.url))));
  app.use(express.static(fileURLToPath(new URL('../public', import.meta.url))));
  app.use(['/api', '/lod', '/id', '/resource', '/vocab', '/dataset'], (_req, res, next) => { res.set('Access-Control-Allow-Origin', '*'); res.set('Cache-Control', 'no-store'); next(); });
  const requests = new Map();
  app.use(['/api','/lod','/id','/resource','/vocab'],(req,res,next)=>{
    const now=Date.now(),key=req.ip||'local';let entry=requests.get(key);
    if(!entry||entry.until<=now){entry={until:now+60000,count:0};requests.set(key,entry);}
    if(requests.size>10000)for(const [ip,v] of requests)if(v.until<=now)requests.delete(ip);
    if(++entry.count>120)return res.set('Retry-After',String(Math.ceil((entry.until-now)/1000))).status(429).json({error:'Too many requests'});next();
  });
  app.get(['/healthz','/health'], (_req, res) => res.json({ status: 'ok' }));
  async function data() { return publicState(await repository.read(), await sourcesLoader()); }
  app.get('/api/status', async (_req, res) => {
    const state = await data(); const last = state.logs.at(-1);
    res.set('Cache-Control', 'no-store').json({ phase: process.env.STORAGE_BACKEND==='gcs'?6:1, storage: process.env.STORAGE_BACKEND||'local', scheduleEnabled: process.env.SCHEDULE_ENABLED==='true', nextScheduledAt: nextScheduledAt(), lastUpdatedAt: state.logs.filter(l=>l.completedAt&&['complete','partial'].includes(l.status)).at(-1)?.completedAt || null, status: state.pipeline?.status || last?.status || 'not-collected', articles: state.articles.length, vulnerabilities: state.vulnerabilities.length, relations: state.relations.length, incidents: state.incidents.length, aiEnabled: false, riskStatus: state.riskStatus || null, sourceResults: last?.sourceResults || [], pendingCves: state.vulnerabilities.filter(v => v.status === 'lookup-pending').length });
  });
  app.get('/api/incidents', async (req,res) => {
    const state=await data();const q=String(req.query.q||'').toLowerCase();
    let items=state.incidents.filter(i=>!q||String(i.organizationName||'').toLowerCase().includes(q)||i.incidentId.includes(q));
    if(req.query.type)items=items.filter(i=>i.incidentTypes.includes(req.query.type));
    if(req.query.cause)items=items.filter(i=>i.causes.includes(req.query.cause));
    if(req.query.status)items=items.filter(i=>i.investigationStatus===req.query.status);
    items.sort((a,b)=>(b.disclosedAt||'').localeCompare(a.disclosedAt||''));
    const page=Math.max(1,parseInt(req.query.page,10)||1);res.json({items:items.slice((page-1)*30,page*30),total:items.length,page,pageSize:30});
  });
  app.get('/api/statistics',async(req,res)=>{const from=String(req.query.from||''),to=String(req.query.to||'');if((from&&!/^\d{4}-\d{2}-\d{2}$/.test(from))||(to&&!/^\d{4}-\d{2}-\d{2}$/.test(to))||(from&&to&&from>to))return res.status(400).json({error:'集計期間を確認してください'});return res.json(statistics(await data(),{days:req.query.days,from,to}));});
  app.get('/api/graph',async(req,res)=>res.json(graphData(await data(),{root:String(req.query.root||'').slice(0,200),limit:req.query.limit,depth:req.query.depth})));
  app.get('/api/collection', async (_req,res) => {
    const raw=await repository.read();const sources=await sourcesLoader();
    res.json({scheduleEnabled:process.env.SCHEDULE_ENABLED==='true',nextScheduledAt:nextScheduledAt(),logs:raw.logs.slice(-10).reverse(),sources:sources.filter(s=>s.enabled).map(s=>({id:s.id,name:s.name,...raw.feedCache[s.id]})),changes:(raw.changes||[]).filter(c=>sources.some(s=>s.enabled&&s.id===c.sourceId)).slice(-100).reverse(),riskStatus:raw.riskStatus||null});
  });
  app.get('/api/sources', async (_req, res) => res.json(await sourcesLoader()));
  app.get(['/api/articles', '/api/news'], async (req, res) => {
    const state = await data();
    const query = String(req.query.q || '').slice(0, 200).toLowerCase();
    let items = state.articles.filter(a => !query || `${a.generatedLabel} ${a.displayTitle || ''} ${a.cveIds.join(' ')} ${a.sourceId}`.toLowerCase().includes(query));
    if (req.query.source) items = items.filter(a => a.sourceId === req.query.source);
    if (req.query.type) items = items.filter(a => a.articleType === req.query.type);
    if (req.query.cve === 'yes') items = items.filter(a => a.cveIds.length);
    if (req.query.cve === 'unknown') items = items.filter(a => !a.cveIds.length);
    if (req.query.days && [7, 30, 90].includes(Number(req.query.days))) items = items.filter(a => a.publishedAt && Date.parse(a.publishedAt) >= Date.now() - Number(req.query.days) * 86400000);
    items.sort((a, b) => (b.publishedAt || '').localeCompare(a.publishedAt || ''));
    const total = items.length; const page = Math.max(1, Math.min(100000, parseInt(req.query.page, 10) || 1));
    res.json({ items: items.slice((page - 1) * 30, page * 30), total, page, pageSize: 30 });
  });
  app.get(['/api/vulnerabilities', '/api/cves'], async (req, res) => {
    const state = await data(); const q = String(req.query.q || '').slice(0, 200).toLowerCase();
    let items = state.vulnerabilities.filter(v => !q || `${v.cveId} ${v.cweIds?.join(' ')} ${v.products?.join(' ')}`.toLowerCase().includes(q));
    if(req.query.kev === 'yes') items = items.filter(v => v.kev?.listed);
    if(req.query.minCvss) items = items.filter(v => v.cvss != null && v.cvss >= Number(req.query.minCvss));
    if(req.query.minEpss) items = items.filter(v => v.epss?.score >= Number(req.query.minEpss));
    res.json({ items: items.slice(0,300).map(v => ({...v, weaknesses:(state.weaknesses || []).filter(w => v.cweIds?.includes(w.cweId)), riskHistory:(state.riskHistory || []).filter(h => h.cveId === v.cveId), articleIds:state.articles.filter(a => a.cveIds.includes(v.cveId)).map(a => a.articleId)})), total:items.length });
  });
  registerLodRoutes(app, {repository,sourcesLoader,baseUrl});
  // 公開サーバーに書き込み・管理・収集起動APIを設けない。
  app.use('/api', (_req, res) => res.status(404).json({ error: 'Not found' }));
  app.use((error, _req, res, _next) => { res.status(500).json({ error: 'データを読み込めませんでした。ローカル保存ファイルを確認してください。' }); });
  return app;
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  createApp().listen(config.port, config.host, () => console.log(`CyberLodArchive: http://${config.host}:${config.port}`));
}
