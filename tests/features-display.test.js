import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
import {statistics} from '../src/services/statistics.js';
import {graphData} from '../src/services/graph.js';
import {emptyState} from '../src/repositories/localRepository.js';
import cytoscape from 'cytoscape';
const code=(await readFile(new URL('../public/js/features.js',import.meta.url),'utf8')).replaceAll('export async function','async function');
const state={...emptyState(),articles:[{articleId:'a',sourceId:'test',articleUrl:'https://example.test/a',displayTitle:'架空の記事',generatedLabel:'記事',publishedAt:'2026-11-28',cveIds:['CVE-2026-12345'],articleType:'vulnerability'}],vulnerabilities:[{cveId:'CVE-2026-12345',cvss:8,cweIds:['CWE-79'],products:[],epss:{score:0.2,date:'2026-11-28'},kev:{listed:false},articleIds:['a']}],incidents:[]};
async function render(name,hash,fixtures){
 const nodes=new Map(),chartConfigs=[];
 const element=selector=>{if(selector.startsWith('#chart-')&&!element('#analytics-charts').innerHTML.includes(`id="${selector.slice(1)}"`))return null;if(!nodes.has(selector))nodes.set(selector,{innerHTML:'',textContent:'',addEventListener(){},elements:{namedItem(){return {value:''};}}});return nodes.get(selector);};
 const window={Chart:class{constructor(_canvas,config){chartConfigs.push(config);}destroy(){}},cytoscape:options=>{const {container,style,...rest}=options;return cytoscape({...rest,headless:true,styleEnabled:false,layout:{name:'grid'}});}};
 const ctx=vm.createContext({document:{querySelector:element,querySelectorAll(){return [];}},window,location:{hash},URL,URLSearchParams,FormData:class{*[Symbol.iterator](){}},fetch:async path=>{const key=path.split('?')[0];if(!Object.hasOwn(fixtures,key))throw new Error('Unexpected request '+key);return {ok:true,json:async()=>fixtures[key]};}});
 vm.runInContext(code+`\nglobalThis.ready=${name}();`,ctx);await ctx.ready;return {html:element('#view').innerHTML,nodes,chartConfigs};
}
test('CVE, INCIDENT and OPEN DATA screens render their real API payloads',async()=>{
 const cve=await render('renderCve','#cve',{'/api/cves':{items:state.vulnerabilities,total:1}});assert.match(cve.nodes.get('#risk-table').innerHTML,/20.00%/);assert.match(cve.html,/CVE・リスク情報/);
 const incident=await render('renderIncidents','#incident',{'/api/incidents':{items:[],total:0}});assert.match(incident.html,/セキュリティ事件/);
 const open=await render('renderOpenData','#open-data',{'/api/dataset':{articles:1,incidents:0,cves:1,cwes:1,relations:1,triples:30,version:'test',baseUrl:'https://cla.example'},'/api/sources':[],'/api/collection':{sources:[],logs:[],changes:[]}});assert.match(open.html,/dataset.ttl/);assert.match(open.html,/dataset.csv/);assert.match(open.html,/語彙/);
});
test('analytics configures charts from counts and graph payload runs in Cytoscape headless engine',async()=>{
 const analytics=await render('renderAnalytics','#analytics',{'/api/statistics':statistics(state,{days:'all'})});assert.ok(analytics.chartConfigs.length>=5);assert.equal(analytics.html.includes('未実装'),false);assert.ok(analytics.chartConfigs.every(c=>c.options.animation===false));
 const graph=await render('renderGraph','#graph',{'/api/graph':graphData(state,{limit:40})});assert.match(graph.nodes.get('#graph-count').textContent,/ノード/);assert.match(graph.html,/graph-canvas/);
});
