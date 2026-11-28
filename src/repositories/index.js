import {config} from '../config/index.js';
import {LocalRepository} from './localRepository.js';
import {CloudRepository} from './cloudRepository.js';
export function createRepository(){return process.env.STORAGE_BACKEND==='gcs'?new CloudRepository(process.env.ARCHIVE_BUCKET):new LocalRepository(config.dataDir);}
