'use strict';
/**
 * Phase88 OFFLINE ONLY: execute unchanged GAS MATCH_SHEETS / matchRows_ /
 * matchHash_ / matchFindSession_ / matchLoad_ against fictional in-process
 * Spreadsheet and Utilities. This is NOT an Apps Script deployment, D1
 * migration or access to actual legacy data.
 */
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '../..');
const GAS = path.join(ROOT, 'gas-staging/コード.gs');
const PARTS = [
 ['var MATCH_SHEETS = {', 'function setupMatchSheetsForNewSystem'],
 ['function matchRows_(ss,name)', 'function matchRoster_'],
 ['function matchHash_(txt)', 'function matchFindSession_'],
 ['function matchFindSession_(ss,practiceId)', 'function matchLoad_(ss,practiceId)'],
 ['function matchLoad_(ss,practiceId)', 'function matchCommit_(ss,practiceId'],
];

function _sliceUnchanged(source, from, to) {
  const start = source.indexOf(from);
  if (start < 0 || source.indexOf(from, start+from.length) !== -1)
    throw Error('GAS_MATCH_SOURCE_NOT_UNIQUE:' + from);
  const end = source.indexOf(to, start + from.length);
  if (end < 0 || end <= start) throw Error('GAS_MATCH_NEXT_SOURCE_NOT_FOUND:' + to);
  return source.slice(start, end);
}

function compileActualGAS() {
  const source=fs.readFileSync(GAS, 'utf8');
  const extracts=PARTS.map(([from,to])=>_sliceUnchanged(source,from,to));
  // No mock of the actual business functions above. Only external GAS SDK,
  // simple shared guard, and sheet boundary are substituted by fake objects.
  const context=vm.createContext({
    Utilities:{
      DigestAlgorithm:{SHA_256:'SHA_256'},
      computeDigest(algorithm,text) {
        if (algorithm !== 'SHA_256' || typeof text !== 'string')
          throw Error('UNEXPECTED_GAS_DIGEST_ARGUMENT');
        return [...crypto.createHash('sha256').update(text,'utf8').digest()]
          .map(x=>x>127?x-256:x);  // Apps Script signed byte array
      },
    },
    str_(value) {return String(value===null||value===undefined?'':value).trim();},
    fail_(code,message) {
      // Never echo message contents from a hypothetical source snapshot.
      throw Object.assign(new Error(code),{code});
    },
  });
  vm.runInContext(extracts.join('\n'),context,{timeout:1000});
  for(const name of ['matchRows_','matchHash_','matchFindSession_','matchLoad_']){
    if (typeof context[name] !== 'function') throw Error('GAS_FUNCTION_NOT_EXTRACTED:'+name);
  }
  return Object.freeze({
    load(ss,pid) {
      if(typeof pid!=='string'||!pid.startsWith('SYN-')) throw Error('FICTIONAL_ONLY');
      return context.matchLoad_(ss,pid);
    },
    hash(text) {return context.matchHash_(text);},
    maxChunkChars:context.MATCH_CHUNK_CHARS,
    maxChunks:context.MATCH_MAX_CHUNKS,
    compiledActualFunctions:true,
    real_go:false,
  });
}

function fakeSpreadsheet(tables) {
  // Fabricates the original GAS Sheets 5/9 column layout; it does not fetch
  // any Google document, Drive file, network API or browser storage.
  for(const [name,rows] of Object.entries(tables)){
    if(!['試合セッション','試合版管理','試合操作履歴'].includes(name)||!Array.isArray(rows))
      throw Error('FICTIONAL_SHEET_ONLY');
  }
  return {
    getSheetByName(name) {
      const values=tables[name];
      if(!values) return null;
      return {
        getLastRow() {return 1+values.length;},
        getRange(firstRow,firstColumn,height,width) {
          if(firstRow!==2||firstColumn!==1||height!==values.length||width<1||width>9)
            throw Error('GAS_SHEET_RANGE_OUTSIDE_FICTIONAL_FIXTURE');
          return {getValues() {
            return values.map(row=>Array.from({length:width},(_,i)=>row[i]===undefined?'':row[i]));
          }};
        },
      };
    },
  };
}
module.exports = {compileActualGAS,fakeSpreadsheet};
