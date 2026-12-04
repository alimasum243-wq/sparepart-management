import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import mysql, { type Pool, type RowDataPacket } from "mysql2/promise";

const dir=path.resolve(process.cwd(),"migrations");
const core=["tenants","tenant_settings","supplier_credit_notes","auth_password_reset_tokens"];
const required:Record<string,string[]>={tenants:["id","tenant_code","status","expires_at"],tenant_settings:["tenant_id"],supplier_credit_notes:["tenant_id","credit_code"],auth_password_reset_tokens:["id","user_id","code_hash","expires_at"]};
const qi=(v:string)=>"\`"+v+"\`";
export type IndexPair={table:string,column:string,oldIndex:string,newIndex:string};
export type IndexState={oldExists:boolean,newExists:boolean};
export function splitSqlStatements(sql:string):string[]{return sql.split(/\r?\n/).map(line=>line.replace(/(^|\s)--[^\n]*/g,"$1")).join("\n").split(";").map(s=>s.trim()).filter(Boolean);}
export function parseMigration033(sql:string):IndexPair[]{
 const drops=new Map<string,string>(),adds:IndexPair[]=[];
 for(const s of splitSqlStatements(sql)){
  const d=s.match(/ALTER\s+TABLE\s+\`?([a-zA-Z0-9_]+)\`?\s+DROP\s+INDEX\s+\`?([a-zA-Z0-9_]+)\`?/i);
  if(d)drops.set(d[1],d[2]);
  const a=s.match(/ALTER\s+TABLE\s+\`?([a-zA-Z0-9_]+)\`?\s+ADD\s+UNIQUE\s+INDEX\s+\`?([a-zA-Z0-9_]+)\`?\s*\(\s*\`?tenant_id\`?\s*,\s*\`?([a-zA-Z0-9_]+)\`?\s*\)/i);
  if(a)adds.push({table:a[1],newIndex:a[2],column:a[3],oldIndex:""});
 }
 for(const a of adds)a.oldIndex=drops.get(a.table)||"";
 if(adds.length!==27||adds.some(a=>!a.oldIndex))throw Error("Migration 033 harus berisi 27 pasangan indeks lama/baru tenant-composite.");
 return adds;
}
export function planIndexChange(s:IndexState,oldName:string,newName:string):string[]{
 if(s.newExists)return [];
 return s.oldExists?["DROP INDEX "+oldName,"ADD UNIQUE INDEX "+newName]:["ADD UNIQUE INDEX "+newName];
}
export function historicalPolicy(version:string,empty:boolean):"execute"|"baseline-verify"|"protected-skip"{
 const n=Number(version.slice(0,3));if(n===27&&!empty)return "protected-skip";if(n>=1&&n<=32)return empty?"execute":"baseline-verify";return "execute";
}
export function checksum(sql:string):string{return crypto.createHash("sha256").update(sql).digest("hex");}
function files():string[]{return fs.readdirSync(dir).filter(f=>/^\d{3}_.+\.sql$/.test(f)).sort((a,b)=>a.localeCompare(b));}
async function exists(pool:Pool,table:string):Promise<boolean>{const [r]=await pool.execute<RowDataPacket[]>("SELECT COUNT(*) n FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME=?",[table]);return Number(r[0]?.n||0)>0;}
async function column(pool:Pool,table:string,col:string):Promise<boolean>{const [r]=await pool.execute<RowDataPacket[]>("SELECT COUNT(*) n FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME=? AND COLUMN_NAME=?",[table,col]);return Number(r[0]?.n||0)>0;}
async function index(pool:Pool,table:string,name:string):Promise<boolean>{const [r]=await pool.execute<RowDataPacket[]>("SELECT COUNT(*) n FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME=? AND INDEX_NAME=?",[table,name]);return Number(r[0]?.n||0)>0;}
async function compositePk(pool:Pool):Promise<boolean>{const [r]=await pool.execute<RowDataPacket[]>("SELECT COLUMN_NAME FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='audit_rule_settings' AND INDEX_NAME='PRIMARY' ORDER BY SEQ_IN_INDEX");return r.length===2&&r[0].COLUMN_NAME==="tenant_id"&&r[1].COLUMN_NAME==="id";}
async function ledger(pool:Pool):Promise<void>{await pool.execute("CREATE TABLE IF NOT EXISTS schema_migrations (version VARCHAR(100) NOT NULL,checksum CHAR(64) NOT NULL,applied_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,applied_by VARCHAR(255) NOT NULL,notes VARCHAR(1000) NULL,PRIMARY KEY(version)) ENGINE=InnoDB");}
async function recorded(pool:Pool,v:string):Promise<boolean>{const [r]=await pool.execute<RowDataPacket[]>("SELECT version FROM schema_migrations WHERE version=?",[v]);return r.length>0;}
async function assertChecksum(pool:Pool,v:string,sql:string):Promise<void>{const [r]=await pool.execute<RowDataPacket[]>("SELECT checksum FROM schema_migrations WHERE version=?",[v]);if(r.length&&r[0].checksum!==checksum(sql))throw Error("Checksum migration "+v+" berbeda dari ledger; jangan jalankan ulang atau ubah file migration yang sudah tercatat.");}
async function mark(pool:Pool,v:string,hash:string,by:string,note:string):Promise<void>{await pool.execute("INSERT INTO schema_migrations(version,checksum,applied_at,applied_by,notes) VALUES(?,?,CURRENT_TIMESTAMP,?,?) ON DUPLICATE KEY UPDATE checksum=VALUES(checksum),notes=VALUES(notes)",[v,hash,by,note]);}
async function baseline(pool:Pool):Promise<void>{for(const t of core){if(!await exists(pool,t))throw Error("Database tidak kosong tetapi tabel baseline "+t+" hilang.");for(const c of required[t])if(!await column(pool,t,c))throw Error("Baseline verification gagal: "+t+"."+c+" tidak ditemukan.");}}
export const legacyCoreTables=["products","stock_locations","stock_movements","suppliers","supplier_payments"] as const;
export async function preflight033(pool:Pool,pairs:IndexPair[]):Promise<void>{
 const missing:string[]=[];
 for(const table of [...new Set(pairs.map(p=>p.table))]){if(!await exists(pool,table)){missing.push("table "+table);continue;}if(!await column(pool,table,"tenant_id"))missing.push("column "+table+".tenant_id");}
 if(missing.length)throw Error("033 schema preflight gagal; seluruh objek yang hilang:\\n- "+missing.join("\\n- "));
}
async function provisionLegacyCoreTables(pool:Pool,dry:boolean):Promise<void>{
 const sql=fs.readFileSync(path.join(dir,"000_legacy_core_tables.sql"),"utf8");
 for(const table of legacyCoreTables){if(await exists(pool,table)){console.log("legacy table",table,"already exists; unchanged.");continue;}if(dry){console.log("legacy table",table,"CREATE TABLE IF NOT EXISTS planned.");continue;}const statement=splitSqlStatements(sql).find(s=>s.startsWith("CREATE TABLE IF NOT EXISTS `"+table+"`"));if(!statement)throw Error("Legacy DDL missing for "+table);await pool.query(statement);if(!await exists(pool,table))throw Error("Legacy table creation verification failed: "+table);}
}
async function dupPreflight(pool:Pool,pairs:IndexPair[]):Promise<void>{
 for(const p of pairs){const q="SELECT tenant_id,"+qi(p.column)+" AS duplicate_value,COUNT(*) AS duplicate_count FROM "+qi(p.table)+" GROUP BY tenant_id,"+qi(p.column)+" HAVING COUNT(*)>1 LIMIT 1";const [r]=await pool.query<RowDataPacket[]>(q);if(r.length)throw Error("Duplikat 033 pada "+p.table+"."+p.column+" contoh tenant_id="+r[0].tenant_id+", value="+r[0].duplicate_value+", count="+r[0].duplicate_count);}
}
async function apply033(pool:Pool,sql:string,pairs:IndexPair[],dry:boolean,by:string):Promise<void>{
 await preflight033(pool,pairs);
 await dupPreflight(pool,pairs);const operations:Array<{table:string,sql:string}>=[];
 for(const p of pairs){const old=await index(pool,p.table,p.oldIndex),next=await index(pool,p.table,p.newIndex);for(const action of planIndexChange({oldExists:old,newExists:next},p.oldIndex,p.newIndex)){operations.push({table:p.table,sql:action.startsWith("DROP INDEX ")? "ALTER TABLE "+qi(p.table)+" DROP INDEX "+qi(p.oldIndex):"ALTER TABLE "+qi(p.table)+" ADD UNIQUE INDEX "+qi(p.newIndex)+" (tenant_id,"+qi(p.column)+")"});}}
 if(dry){console.log("033 preflight PASS; operations planned:",operations.length);return;}
 for(const op of operations)await pool.query(op.sql);
 for(const p of pairs)if(!await index(pool,p.table,p.newIndex))throw Error("Index 033 tidak terverifikasi: "+p.newIndex);
 await mark(pool,"033",checksum(sql),by,"all 27 tenant-composite indexes verified");
}
async function apply034(pool:Pool,sql:string,dry:boolean,by:string):Promise<void>{
 const mainExists=await exists(pool,"audit_rule_settings"),legacyExists=await exists(pool,"audit_rule_settings_legacy_034"),v2Exists=await exists(pool,"audit_rule_settings_v2");
 if(!mainExists&&legacyExists&&v2Exists){
  if(dry){console.log("034 preflight PASS; interrupted atomic rename can be resumed.");return;}
  await pool.query("RENAME TABLE audit_rule_settings_v2 TO audit_rule_settings");
  await pool.query("DROP TABLE audit_rule_settings_legacy_034");
  if(!await compositePk(pool))throw Error("034 resume verification failed.");
  await mark(pool,"034",checksum(sql),by,"resumed atomic table swap");
  return;
 }
 if(!mainExists)throw Error("audit_rule_settings missing; migration state requires manual inspection.");
 const hasTenant=await column(pool,"audit_rule_settings","tenant_id"),pk=await compositePk(pool);
 if(hasTenant&&pk){
  if(!dry){if(legacyExists)await pool.query("DROP TABLE audit_rule_settings_legacy_034");await mark(pool,"034",checksum(sql),by,"tenant composite PK already verified");}
  console.log("034 idempotent skip; compatible schema.");return;
 }
 if(legacyExists)throw Error("audit_rule_settings_legacy_034 exists while source table remains; manual inspection required.");
 if(dry){console.log("034 preflight PASS; safe table swap planned.");return;}
 if(v2Exists)await pool.query("DROP TABLE audit_rule_settings_v2");
 for(const statement of splitSqlStatements(sql)){const adapted=!hasTenant?statement.replace("COALESCE(tenant_id, 1)","1"):statement;await pool.query(adapted);}
 if(!await column(pool,"audit_rule_settings","tenant_id")||!await compositePk(pool))throw Error("034 post-swap verification failed.");
 await mark(pool,"034",checksum(sql),by,"swapped to tenant composite PK");
}
async function regular(pool:Pool,v:string,sql:string,dry:boolean,by:string):Promise<void>{if(dry){console.log(v,"statements planned:",splitSqlStatements(sql).length);return;}for(const s of splitSqlStatements(sql))await pool.query(s);await mark(pool,v,checksum(sql),by,"applied");}
export async function verifyOAuthIdentities(pool:Pool):Promise<void>{
 const tableExists=await exists(pool,"user_oauth_identities");
 if(!tableExists)throw Error("035 verification failed: user_oauth_identities table is missing.");
 for(const col of ["id","tenant_id","user_id","provider","provider_user_id","email","created_at"]){
  if(!await column(pool,"user_oauth_identities",col))throw Error("035 verification failed: user_oauth_identities."+col+" is missing.");
 }
 if(!await index(pool,"user_oauth_identities","uq_user_oauth_provider_identity"))throw Error("035 verification failed: provider identity unique index is missing.");
 if(!await index(pool,"user_oauth_identities","idx_user_oauth_tenant_user"))throw Error("035 verification failed: tenant/user index is missing.");
}
export async function verifyOAuthIdentities(pool:Pool):Promise<void>{
 const tableExists=await exists(pool,"user_oauth_identities");
 if(!tableExists)throw Error("035 verification failed: user_oauth_identities table is missing.");
 for(const col of ["id","tenant_id","user_id","provider","provider_user_id","email","created_at"]){
  if(!await column(pool,"user_oauth_identities",col))throw Error("035 verification failed: user_oauth_identities."+col+" is missing.");
 }
 if(!await index(pool,"user_oauth_identities","uq_user_oauth_provider_identity"))throw Error("035 verification failed: provider identity unique index is missing.");
 if(!await index(pool,"user_oauth_identities","idx_user_oauth_tenant_user"))throw Error("035 verification failed: tenant/user index is missing.");
}
export async function runMigrationPlan(pool:Pool,list:string[],dry:boolean,by="github-actions"):Promise<void>{
 if(!dry)await ledger(pool);const hasLedger=await exists(pool,"schema_migrations");const presence:Record<string,boolean>={};for(const t of core)presence[t]=await exists(pool,t);
 const empty=Object.values(presence).every(x=>!x)&&!await exists(pool,"users")&&!await exists(pool,"products");
 const hist=list.filter(f=>Number(f.slice(0,3))>=1&&Number(f.slice(0,3))<=32);
 if(!empty)await baseline(pool);
 for(const f of hist){const v=f.replace(/\.sql$/,""),sql=fs.readFileSync(path.join(dir,f),"utf8"),policy=historicalPolicy(f,empty);
  if(policy==="protected-skip"){if(!dry&&!await recorded(pool,v))await mark(pool,v,checksum(sql),by,"027 protected; baseline-verified, never executed");console.log(v,"protected against rerun.");continue;}
  if(policy==="baseline-verify"){if(!dry&&hasLedger&&!await recorded(pool,v))await mark(pool,v,checksum(sql),by,"baseline-verified; historical SQL not executed");console.log(v,"baseline-verified.");continue;}
  if(hasLedger&&await recorded(pool,v)){await assertChecksum(pool,v,sql);console.log(v,"already recorded; skip.");continue;}await regular(pool,v,sql,dry,by);
 }
 const f33=list.find(f=>f.startsWith("033_"));if(f33){await provisionLegacyCoreTables(pool,dry);const sql=fs.readFileSync(path.join(dir,f33),"utf8");if(hasLedger&&await recorded(pool,"033"))await assertChecksum(pool,"033",sql);await apply033(pool,sql,parseMigration033(sql),dry,by);}
 for(const f of list.filter(f=>Number(f.slice(0,3))>=34)){const v=f.slice(0,3),sql=fs.readFileSync(path.join(dir,f),"utf8");if(hasLedger&&await recorded(pool,v)){if(v==="034"){await assertChecksum(pool,v,sql);await apply034(pool,sql,dry,by);continue;}await assertChecksum(pool,v,sql);if(v==="035"&&!dry)await verifyOAuthIdentities(pool);console.log(v,"recorded; skip.");continue;}if(v==="034")await apply034(pool,sql,dry,by);else{await regular(pool,v,sql,dry,by);if(v==="035"&&!dry)await verifyOAuthIdentities(pool);}}
}
async function main():Promise<void>{
 const dry=process.argv.includes("--dry-run"),apply=process.argv.includes("--apply");if(dry===apply)throw Error("Pass exactly one: --dry-run OR --apply.");
 for(const k of ["DB_HOST","DB_USER","DB_PASSWORD","DB_NAME"])if(!process.env[k])throw Error("Missing required environment variable "+k);
 const ssl=process.env.DB_SSL==="true"?{minVersion:"TLSv1.2" as const,servername:process.env.DB_HOST,rejectUnauthorized:true,...(process.env.DB_SSL_CA?{ca:process.env.DB_SSL_CA.replace(/\\n/g,"\n")}: {})}:undefined;
 if(!ssl)throw Error("DB_SSL=true required for TiDB TLS.");
 const pool=mysql.createPool({host:process.env.DB_HOST,port:Number(process.env.DB_PORT||4000),user:process.env.DB_USER,password:process.env.DB_PASSWORD,database:process.env.DB_NAME,ssl,connectTimeout:10000,waitForConnections:true,connectionLimit:2});
 try{const list=files();console.log("mode",dry?"dry-run":"apply","migrations discovered",list.length);await runMigrationPlan(pool,list,dry,process.env.GITHUB_ACTOR||"github-actions");}finally{await pool.end();}
}
if(process.argv[1]?.replace(/\\/g,"/").endsWith("/migrate-tidb.ts"))main().catch(e=>{console.error(e instanceof Error?e.message:String(e));process.exitCode=1;});
