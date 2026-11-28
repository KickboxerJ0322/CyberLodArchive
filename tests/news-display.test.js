import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';
const script = await readFile(new URL('../public/js/app.js',import.meta.url),'utf8');
async function renderNews(article) {
 const nodes = new Map();
 const element = selector => {
   if (!nodes.has(selector)) nodes.set(selector,{textContent:'',innerHTML:'',classList:{toggle(){}},addEventListener(){},querySelectorAll(){return [];},append(){},replaceChildren(){},content:{cloneNode(){return {};}}});
   return nodes.get(selector);
 };
 const responses = {
   '/api/status':{articles:1,vulnerabilities:0,relations:0,status:'complete'},
   '/api/sources':[{id:'test',name:'自作情報源',url:'https://example.test/',permissions:{titleDisplay:true}}],
   '/api/vulnerabilities':{items:[]}
 };
 const context = vm.createContext({document:{querySelector:element,querySelectorAll(){return [];},createElement(){return {};}},window:{addEventListener(){}},location:{hash:'#news'},URL,URLSearchParams,FormData:class{*[Symbol.iterator](){}},fetch:async path=>({ok:true,json:async()=>responses[path] || {items:[article],total:1,pageSize:30}})});
 vm.runInContext(script.replace(/^import .*;\r?\n/gm, '').replace('init().catch(showError);','globalThis.ready = init();'),context);
 await context.ready;
 return {list:element('#article-list').innerHTML,detail:element('#detail').innerHTML};
}
for (const field of ['title','displayTitle']) {
 test(`news list and detail render original headline from ${field} API contract`, async()=>{
   const rendered = await renderNews({[field]:'自作のニュース題名 <script>test</script>',generatedLabel:'セキュリティ情報／関連CVE 0件',articleId:'test1',sourceId:'test',articleUrl:'https://example.test/1',cveIds:[]});
   for(const html of [rendered.list,rendered.detail]){
     assert.match(html,/自作のニュース題名 &lt;script&gt;test&lt;\/script&gt;/);
     assert.equal(html.includes('セキュリティ情報／関連CVE 0件'),false);
     assert.equal(html.includes('<script>test</script>'),false);
   }
 });
}
