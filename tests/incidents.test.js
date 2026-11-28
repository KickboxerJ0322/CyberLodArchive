import {test} from 'node:test';
import assert from 'node:assert/strict';
import {deriveIncidents} from '../src/services/incidents.js';
const article=(id,extra={})=>({articleId:id,sourceId:'securico',articleUrl:'https://example.test/'+id,cveIds:[],incidentFacts:{sourceIncidentId:'same-incident',organization:'架空組織',types:['ransomware'],entryVectors:['supplier'],leakedData:[],records:{max:10,confirmed:0},dates:{first_published:'2026-11'},status:'investigating',...extra}});
test('incident IDs group follow-up articles without inventing causes or equating supplier to direct cause',()=>{
 const items=deriveIncidents([article('one'),article('two')]);assert.equal(items.length,1);assert.equal(items[0].sourceArticleIds.length,2);assert.deepEqual(items[0].causes,['unknown']);assert.equal(items[0].supplierRelated,true);assert.equal(items[0].industryId,'unknown');assert.equal(items[0].affectedCount.confirmed,0);assert.equal(items[0].affectedCount.unit,'records');assert.equal(items[0].disclosedAt,'2026-11');assert.equal(items[0].causeDisclosureStatus,'unknown');assert.deepEqual(items[0].remediationTypes,[]);
});
test('source-stated entry vector is reported, never confirmed or automatically tied to CVE exploitation',()=>{
 const a=article('one',{entryVectors:['phishing','misconfiguration']});a.cveIds=['CVE-2026-12345'];const i=deriveIncidents([a])[0];assert.deepEqual(i.causes,['phishing','misconfiguration']);assert.equal(i.assertionStatus,'reported');assert.equal(i.exploitedVulnerability,undefined);assert.deepEqual(i.cveIds,['CVE-2026-12345']);
});
