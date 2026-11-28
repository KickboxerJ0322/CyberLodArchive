import {config} from '../config/index.js';
import {LocalRepository} from '../repositories/localRepository.js';
import {loadSources} from '../services/sources.js';
import {runCollection} from '../services/collection.js';
import {runEnrichment} from '../services/riskEnrichment.js';
import {saveExport} from '../lod/snapshots.js';
import {acquireLock} from './jobLock.js';
const repository=new LocalRepository(config.dataDir);let release;
async function status(value,extra={}){const state=await repository.read();state.pipeline={...state.pipeline,...extra,status:value,updatedAt:new Date().toISOString()};await repository.write(state);}
try{
 release=await acquireLock(repository.directory);const sources=await loadSources();await status('collecting',{startedAt:new Date().toISOString()});
 const collected=await runCollection({repository,sources,apiKey:config.nvdApiKey,maxNvdRequests:config.nvdMaxRequests,lockAcquired:true});console.log(JSON.stringify({stage:'collection',...collected},null,2));
 await status('enriching');const risks=await runEnrichment({repository,sources,lockAcquired:true});console.log(JSON.stringify({stage:'risk',...risks},null,2));
 await status('exporting');const exported=await saveExport(repository,sources,config.baseUrl);console.log(JSON.stringify({stage:'export',...exported},null,2));
 await status(collected.errorCount||risks.errors.length?'partial':'complete',{exportVersion:exported.version});if(collected.errorCount||risks.errors.length)process.exitCode=1;
}catch{if(release)await status('failed').catch(()=>{});console.error('収集パイプラインが完了しませんでした。収集履歴・ロック・ネットワークを確認してください。');process.exitCode=1;}finally{if(release)await release();}
