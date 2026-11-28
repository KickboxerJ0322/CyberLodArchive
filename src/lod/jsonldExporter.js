import {createHash} from 'node:crypto';
import {classificationDefinitions} from '../services/incidents.js';
export const digest=value=>createHash('sha256').update(value).digest('hex').slice(0,24);
export const context=base=>({cla:`${base}/vocab/`,schema:'https://schema.org/',prov:'http://www.w3.org/ns/prov#',dct:'http://purl.org/dc/terms/',rdf:'http://www.w3.org/1999/02/22-rdf-syntax-ns#',rdfs:'http://www.w3.org/2000/01/rdf-schema#',dcat:'http://www.w3.org/ns/dcat#',skos:'http://www.w3.org/2004/02/skos/core#',xsd:'http://www.w3.org/2001/XMLSchema#'});
export function relationRows(state,base) {
 const uri=(type,id)=>`${base}/id/${type}/${encodeURIComponent(id)}`;
 const rows=(state.relations||[]).map(r=>({id:r.relationId,subject:r.evidenceUrl,predicate:'https://schema.org/mentions',object:uri('cve',r.cveId),evidence:r.evidenceUrl,status:r.assertionStatus,method:r.extractionMethod}));
 const add=(subject,predicate,object,evidence,method)=>rows.push({id:digest(`${subject}|${predicate}|${object}|${evidence}`),subject,predicate,object,evidence,status:'reported',method});
 for(const v of state.vulnerabilities){
  const subject=uri('cve',v.cveId),evidence=`https://nvd.nist.gov/vuln/detail/${v.cveId}`;
  for(const id of v.cweIds||[])add(subject,`${base}/vocab/hasWeakness`,uri('cwe',id),evidence,'nvd-api');
  for(const cpe of v.products||[])add(subject,`${base}/vocab/affectsProduct`,uri('product',digest(cpe)),evidence,'nvd-api');
 }
 for(const i of state.incidents||[])for(const id of i.sourceArticleIds){const a=state.articles.find(a=>a.articleId===id);if(a)add(a.articleUrl,`${base}/vocab/reportsIncident`,uri('incident',i.incidentId),a.articleUrl,'source-incident-id');}
 return rows;
}
export function exportJsonLd(state,baseUrl) {
 const uri=(type,id)=>`${baseUrl}/id/${type}/${encodeURIComponent(id)}`;
 const relations=relationRows(state,baseUrl);
 const modified=[state.logs.at(-1)?.completedAt,state.riskStatus?.completedAt].filter(Boolean).sort().at(-1);
 const metadata={'@id':`${baseUrl}/dataset`,'@type':['dcat:Dataset','schema:Dataset'],'schema:name':'CyberLodArchive 関係性データセット','schema:creator':{'@id':'https://github.com/KickboxerJ0322/CyberLodArchive','schema:name':'CyberLodArchive'},'schema:version':state.logs.at(-1)?.executionId||'empty','dct:license':{'@id':'https://creativecommons.org/licenses/by/4.0/'},'dct:description':'独自生成の関係性のみCC BY 4.0。第三者の題名・本文・要約・事案分類は含まない。',...(modified?{'dct:modified':modified}:{}),'dcat:distribution':['jsonld','ttl','csv'].map(format=>({'@id':`${baseUrl}/lod/dataset.${format}`,'@type':'dcat:Distribution','dcat:downloadURL':{'@id':`${baseUrl}/lod/dataset.${format}`},'dcat:mediaType':format==='jsonld'?'application/ld+json':format==='ttl'?'text/turtle':'text/csv'}))};
 const nodes=[metadata,
  ...state.articles.flatMap(a=>[{'@id':uri('article',a.articleId),'@type':'cla:ArticleRecord','schema:name':a.generatedLabel,'cla:describesArticle':{'@id':a.articleUrl},'prov:wasDerivedFrom':{'@id':a.articleUrl},...(a.publishedAt?{'schema:datePublished':a.publishedAt}:{}),'cla:assertionStatus':a.assertionStatus},{'@id':a.articleUrl,'@type':'schema:NewsArticle','schema:mentions':a.cveIds.map(id=>({'@id':uri('cve',id)}))}]),
  ...state.vulnerabilities.map(v=>({'@id':uri('cve',v.cveId),'@type':'cla:Vulnerability','schema:identifier':v.cveId,'schema:subjectOf':{'@id':`https://nvd.nist.gov/vuln/detail/${v.cveId}`}})),
  ...[...new Set(state.vulnerabilities.flatMap(v=>v.cweIds||[]))].map(id=>({'@id':uri('cwe',id),'@type':'cla:Weakness','schema:identifier':id,'schema:subjectOf':{'@id':`https://cwe.mitre.org/data/definitions/${id.slice(4)}.html`}})),
  ...[...new Set(state.vulnerabilities.flatMap(v=>v.products||[]))].map(cpe=>({'@id':uri('product',digest(cpe)),'@type':'cla:Product','schema:identifier':cpe})),
  ...(state.incidents||[]).map(i=>({'@id':uri('incident',i.incidentId),'@type':'cla:SecurityIncident','schema:identifier':i.incidentId,'cla:assertionStatus':i.assertionStatus,'prov:wasDerivedFrom':i.evidenceUrls.map(url=>({'@id':url}))})),
  ...classificationDefinitions().map(c=>({'@id':uri('classification',c.id),'@type':'skos:Concept','skos:prefLabel':{'@value':c.label,'@language':'ja'},'skos:definition':{'@value':c.definition,'@language':'ja'},'skos:inScheme':{'@id':`${baseUrl}/vocab/scheme/${c.scheme}`}})),
  ...relations.map(r=>({'@id':uri('relation',r.id),'@type':'rdf:Statement','rdf:subject':{'@id':r.subject},'rdf:predicate':{'@id':r.predicate},'rdf:object':{'@id':r.object},'prov:wasDerivedFrom':{'@id':r.evidence},'cla:assertionStatus':r.status,'cla:extractionMethod':r.method})),
  ...relations.filter(r=>r.predicate!=='https://schema.org/mentions').map(r=>({'@id':r.subject,[r.predicate]:{'@id':r.object}}))
 ];
 return {'@context':context(baseUrl),'@graph':nodes};
}
