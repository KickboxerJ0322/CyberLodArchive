import { config } from '../config/index.js';
import { LocalRepository } from '../repositories/localRepository.js';
import { loadSources } from '../services/sources.js';
import { runEnrichment } from '../services/riskEnrichment.js';
try{const result=await runEnrichment({repository:new LocalRepository(config.dataDir),sources:await loadSources()});console.log(JSON.stringify(result,null,2));if(result.errors.length)process.exitCode=1;}catch{console.error('リスク情報の更新に失敗しました。既存データは保持しています。');process.exitCode=1;}
