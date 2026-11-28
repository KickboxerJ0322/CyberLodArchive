import { createHash } from 'node:crypto';
export const incidentLabels={unauthorized_access:'不正アクセス',ransomware:'ランサムウェア',malware:'マルウェア感染',defacement:'情報改ざん',misconfiguration:'設定ミス',form_misconfiguration:'フォーム公開設定ミス',ddos:'DDoS攻撃',other:'その他',unknown:'不明'};
export const causeLabels={vulnerability:'ソフトウェアの脆弱性',stolen_credentials:'認証情報の不正利用',misconfiguration:'設定ミス',phishing:'フィッシング',unknown:'不明'};
export const impactLabels={name:'氏名',address:'住所',phone:'電話番号',email:'メールアドレス',birthdate:'生年月日',card_number:'カード番号',card_security_code:'カード認証コード',card_expiry:'カード有効期限',password:'認証情報',my_number:'マイナンバー',health_medical:'医療情報',bank_account:'口座情報',other:'その他',unknown:'不明'};
const causeMap={web_app_vulnerability:'vulnerability',vulnerability:'vulnerability',stolen_credentials:'stolen_credentials',credential_stuffing:'stolen_credentials',misconfiguration:'misconfiguration',phishing:'phishing'};
export function deriveIncidents(articles) {
  const groups=new Map();
  for(const article of articles){
    const f=article.incidentFacts;if(!f?.sourceIncidentId)continue;
    const key=`${article.sourceId}:${f.sourceIncidentId}`;
    let incident=groups.get(key);
    if(!incident){
      const causes=[...new Set((f.entryVectors||[]).map(v=>causeMap[v]).filter(Boolean))];
      incident={incidentId:createHash('sha256').update(key).digest('hex').slice(0,24),sourceId:article.sourceId,sourceIncidentId:f.sourceIncidentId,organizationName:f.organization||null,industryId:'unknown',occurredAt:f.dates?.occurred||null,discoveredAt:f.dates?.discovered||null,disclosedAt:f.dates?.first_published||null,updatedAt:f.dates?.last_published||article.updatedAt,incidentTypes:(f.types||[]).length?f.types:['unknown'],causes:causes.length?causes:['unknown'],causeDisclosureStatus:causes.length?'reported':'unknown',supplierRelated:(f.entryVectors||[]).includes('supplier'),entryVectors:f.entryVectors||[],impactTypes:(f.leakedData||[]).length?f.leakedData:['unknown'],affectedCount:{max:f.records?.max??null,confirmed:f.records?.confirmed??null,unit:'records'},investigationStatus:f.status||'unknown',announcements:f.announcements??null,remediationTypes:[],assertionStatus:'reported',extractionMethod:'source-json-mapping',sourceArticleIds:[],cveIds:[],evidenceUrls:[],attribution:article.attribution,licenseUrl:article.sourceLicenseUrl};
      groups.set(key,incident);
    }
    incident.sourceArticleIds.push(article.articleId);incident.cveIds=[...new Set([...incident.cveIds,...article.cveIds])];incident.evidenceUrls=[...new Set([...incident.evidenceUrls,article.articleUrl])];
  }
  return [...groups.values()];
}
export function classificationDefinitions() {
  return [...Object.entries(incidentLabels).map(([id,label])=>({id:`incident-${id}`,scheme:'incident',label,definition:`事件の種別：${label}`})),...Object.entries(causeLabels).map(([id,label])=>({id:`cause-${id}`,scheme:'cause',label,definition:`根拠情報で報道・公表された原因分類：${label}`})),...Object.entries(impactLabels).map(([id,label])=>({id:`impact-${id}`,scheme:'impact',label,definition:`漏えい等の対象として報道・公表された情報分類：${label}`})),{id:'industry-unknown',scheme:'industry',label:'業種不明',definition:'情報源から業種が確認できていない状態'}];
}
