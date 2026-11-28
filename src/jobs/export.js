import {config} from '../config/index.js';
import {LocalRepository} from '../repositories/localRepository.js';
import {loadSources} from '../services/sources.js';
import {saveExport} from '../lod/snapshots.js';
import {acquireLock} from './jobLock.js';
const repository=new LocalRepository(config.dataDir);let release;
try{release=await acquireLock(repository.directory);console.log(JSON.stringify(await saveExport(repository,await loadSources(),config.baseUrl),null,2));}catch{console.error('出力の生成・検証に失敗しました。最新公開マニフェストは変更していません。');process.exitCode=1;}finally{if(release)await release();}
