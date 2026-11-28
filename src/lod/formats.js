import jsonld from 'jsonld';
import {Parser,Writer} from 'n3';
export async function toQuads(doc){return new Parser({format:'N-Quads'}).parse(await jsonld.toRDF(doc,{format:'application/n-quads'}));}
function write(quads,format){return new Promise((resolve,reject)=>{const writer=new Writer({format});writer.addQuads(quads);writer.end((e,text)=>e?reject(e):resolve(text));});}
export async function toTurtle(doc){return write(await toQuads(doc),'Turtle');}
export function toCsv(rows){const cols=['subject','predicate','object','evidence','status','method'];const cell=v=>'"'+String(v??'').replaceAll('"','""')+'"';return [cols.join(','),...rows.map(row=>cols.map(c=>cell(row[c])).join(','))].join('\r\n')+'\r\n';}
export async function equivalent(doc,turtle){const nq=await write(new Parser({format:'Turtle'}).parse(turtle),'N-Quads');const converted=await jsonld.fromRDF(nq,{format:'application/n-quads'});return (await jsonld.canonize(doc))===(await jsonld.canonize(converted));}
