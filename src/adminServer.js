import express from 'express';
import helmet from 'helmet';
import {GoogleAuth} from 'google-auth-library';
import {createRepository} from './repositories/index.js';
import {loadSources} from './services/sources.js';
import {fileURLToPath,pathToFileURL} from 'node:url';
export function createAdminApp({repository=createRepository(),execute=async()=>{const project=process.env.GOOGLE_CLOUD_PROJECT;const region=process.env.CLOUD_REGION||'asia-northeast1';if(!project)throw new Error('Project required');const client=await new GoogleAuth({scopes:['https://www.googleapis.com/auth/cloud-platform']}).getClient();const {data}=await client.request({url:`https://run.googleapis.com/v2/projects/${project}/locations/${region}/jobs/cyberlodarchive-collector:run`,method:'POST',data:{}});return {operation:data.name};}}={}){
 const app=express();app.disable('x-powered-by');app.use(helmet());app.use(express.json({limit:'4kb'}));app.use((_req,res,next)=>{res.set('Cache-Control','no-store');next();});
 app.get(['/healthz','/health'],(_req,res)=>res.json({status:'ok'}));
 // Access authentication is enforced by Cloud Run IAM. Never deploy this service publicly.
 app.get('/',(_req,res)=>res.sendFile(fileURLToPath(new URL('../admin/index.html',import.meta.url))));
 app.get('/admin.css',(_req,res)=>res.sendFile(fileURLToPath(new URL('../admin/admin.css',import.meta.url))));
 app.get('/admin.js',(_req,res)=>res.sendFile(fileURLToPath(new URL('../admin/admin.js',import.meta.url))));
 app.get('/api/admin/status',async(_req,res)=>{const s=await repository.read();res.json({pipeline:s.pipeline||null,articles:s.articles.length,cves:s.vulnerabilities.length,logs:s.logs.slice(-10).reverse(),sources:(await loadSources()).map(x=>({id:x.id,name:x.name,enabled:x.enabled}))});});
 let lastRequest=0;
 app.post('/api/admin/collect',async(req,res)=>{if(req.get('X-CLA-Admin-Action')!=='collect'||!req.is('application/json'))return res.sendStatus(403);if(Date.now()-lastRequest<60000)return res.sendStatus(429);lastRequest=Date.now();try{res.status(202).json(await execute());}catch{lastRequest=0;res.status(502).json({error:'ジョブ開始に失敗しました。Cloud Runの権限とログを確認してください。'});}});
 app.use((_e,_req,res,_next)=>res.status(500).json({error:'管理情報を取得できませんでした。'}));return app;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)createAdminApp().listen(Number(process.env.PORT||8082),process.env.HOST||'127.0.0.1');
