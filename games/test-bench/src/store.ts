import Database from 'better-sqlite3';
import { chmodSync,mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import type { BenchState } from './types';

export interface MatchRow { match_id:string;start_command_id:string;room_id:string;request_hash:string;state:string }
export interface ReceiptRow { request_hash:string;response:string }
const BUSY_TIMEOUT_MS=5000;
const startupWait=new Int32Array(new SharedArrayBuffer(4));
export class BenchStore {
  private readonly db:Database.Database;
  constructor(path:string){
    if(path!==':memory:')mkdirSync(dirname(path),{recursive:true,mode:0o700});
    // WAL recovery and snapshot transitions can return an extended BUSY code
    // without running SQLite's busy handler. Give the entire idempotent open,
    // WAL/schema setup and validation one budget, including constructor work.
    const deadline=performance.now()+BUSY_TIMEOUT_MS;
    for(;;){
      let db:Database.Database|undefined;
      try{
        db=new Database(path,{timeout:0});
        if(path!==':memory:')chmodSync(path,0o600);
        db.pragma('journal_mode = WAL');db.pragma('foreign_keys = ON');
        db.exec(`CREATE TABLE IF NOT EXISTS test_bench_schema(singleton INTEGER PRIMARY KEY CHECK(singleton=1), version INTEGER NOT NULL);
      INSERT OR IGNORE INTO test_bench_schema VALUES(1,1);
      CREATE TABLE IF NOT EXISTS test_bench_matches(match_id TEXT PRIMARY KEY,start_command_id TEXT NOT NULL UNIQUE,room_id TEXT NOT NULL UNIQUE,request_hash TEXT NOT NULL,state TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS test_bench_stops(start_id TEXT PRIMARY KEY);
      CREATE TABLE IF NOT EXISTS test_bench_receipts(match_id TEXT NOT NULL REFERENCES test_bench_matches(match_id),participant_id TEXT NOT NULL,action_id TEXT NOT NULL,request_hash TEXT NOT NULL,response TEXT NOT NULL,PRIMARY KEY(match_id,participant_id,action_id));`);
        const version=db.prepare('SELECT version FROM test_bench_schema WHERE singleton=1').get() as {version:number};
        if(version.version!==1)throw new Error('Unsupported Test Bench database schema');
        db.pragma(`busy_timeout = ${BUSY_TIMEOUT_MS}`);
        this.db=db;
        return;
      }catch(error){
        // A failed handle must release every read/write/recovery lock before
        // another owner can finish, or before this attempt waits and reopens.
        try{db?.close();}catch{/* Preserve the original startup failure. */}
        const code=(error as {code?:unknown}|null)?.code;
        const remaining=deadline-performance.now();
        if(typeof code!=='string'||!(code==='SQLITE_BUSY'||code.startsWith('SQLITE_BUSY_'))||remaining<=0)throw error;
        Atomics.wait(startupWait,0,0,Math.min(10,remaining));
      }
    }
  }
  stop(startId:string){
    this.db.prepare('INSERT OR IGNORE INTO test_bench_stops VALUES (?)').run(startId);
  }
  read(matchId:string):MatchRow|undefined{return this.db.prepare('SELECT * FROM test_bench_matches WHERE match_id=? AND start_command_id NOT IN (SELECT start_id FROM test_bench_stops)').get(matchId) as MatchRow|undefined;}
  byStartOrRoom(startId:string,roomId:string):MatchRow|undefined{return this.db.prepare('SELECT * FROM test_bench_matches WHERE start_command_id=? OR room_id=?').get(startId,roomId) as MatchRow|undefined;}
  all():MatchRow[]{return this.db.prepare('SELECT * FROM test_bench_matches WHERE start_command_id NOT IN (SELECT start_id FROM test_bench_stops)').all() as MatchRow[];}
  create(state:BenchState,startId:string,hash:string,roundKey = state.roomId):void {this.db.prepare('INSERT INTO test_bench_matches VALUES(?,?,?,?,?)').run(state.matchId,startId,roundKey,hash,JSON.stringify(state));}
  save(state:BenchState):void{this.db.prepare('UPDATE test_bench_matches SET state=? WHERE match_id=?').run(JSON.stringify(state),state.matchId);}
  receipt(matchId:string,participantId:string,actionId:string):ReceiptRow|undefined{return this.db.prepare('SELECT request_hash,response FROM test_bench_receipts WHERE match_id=? AND participant_id=? AND action_id=?').get(matchId,participantId,actionId) as ReceiptRow|undefined;}
  saveWithReceipt(state:BenchState,participantId:string,actionId:string,hash:string,response:unknown):void{this.db.transaction(()=>{this.save(state);this.db.prepare('INSERT INTO test_bench_receipts VALUES(?,?,?,?,?)').run(state.matchId,participantId,actionId,hash,JSON.stringify(response));}).immediate();}
  close():void{this.db.close();}
}
