import { Router } from 'express';
import * as shared from '../sales-canvas/shared.js';
import type { AuthedRequest, Identity } from '../sales-canvas/shared.js';
import { authMiddleware, ownerMiddleware } from '../../middleware/auth.js';
import { pool } from '../../db.js';
import { randomBytes, timingSafeEqual } from 'node:crypto';
import type { RowDataPacket, ResultSetHeader } from 'mysql2';
const { authRate, rateLimit, rateKey, secret, AUTH_COOKIE, authCookieOptions, setAuthCookie, clearAuthCookie, hashPassword, verifyPassword, sign } = shared;
const router = Router();

router.post('/auth/owner-setup', async (req,res) => {
  if(process.env.OWNER_SETUP_ENABLED==='false') return res.status(403).json({ok:false,message:'Setup pemilik sudah dinonaktifkan.'});
  if(rateLimit('setup:'+rateKey(req),3,60*60*1000)) return res.status(429).json({ok:false,message:'Percobaan setup terlalu banyak. Coba lagi nanti.'});
  const {setup_key,username,email,phone,full_name,password} = req.body || {};
  const suppliedKey=Buffer.from(String(setup_key||'')),expectedKey=Buffer.from(process.env.OWNER_SETUP_KEY||'');
  if (!expectedKey.length || suppliedKey.length!==expectedKey.length || !timingSafeEqual(suppliedKey,expectedKey)) return res.status(403).json({ok:false,message:'Kunci setup tidak cocok.'});
  if (!/^[a-zA-Z0-9._-]{4,50}$/.test(username||'') || !String(full_name||'').trim() || String(full_name||'').length>150 || String(password||'').length < 10 || String(password||'').length>128 || String(email||'').length>190 || String(phone||'').length>50 || (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email)))) return res.status(400).json({ok:false,message:'Username, nama, email, nomor telepon, atau password tidak valid.'});
  const conn=await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [tenantRows]=await conn.execute<RowDataPacket[]>(`SELECT id FROM tenants WHERE id=1 AND status='ACTIVE' FOR UPDATE`);
    if(!tenantRows.length) throw new Error('Tenant utama belum tersedia atau tidak aktif. Periksa migration 030.');
    const [guard]=await conn.execute<RowDataPacket[]>(`SELECT id FROM owner_setup_guard WHERE id=1 FOR UPDATE`);
    if(!guard.length) throw new Error('Tabel pengaman setup pemilik belum siap. Jalankan migration 007.');
    const [existing] = await conn.execute<RowDataPacket[]>(`SELECT id FROM users WHERE tenant_id=1 AND password_hash IS NOT NULL LIMIT 1`);
    if (existing.length) { await conn.rollback(); return res.status(409).json({ok:false,message:'Akun login sudah pernah dibuat. Hubungi pemilik sistem.'}); }
    const [result] = await conn.execute<ResultSetHeader>(`INSERT INTO users (tenant_id,username,email,phone,full_name,role,password_hash,is_active) VALUES (1,?,?,?,?, 'OWNER', ?,1)`,[username,email?String(email).trim().toLowerCase():null,phone?String(phone).trim():null,String(full_name).trim(),hashPassword(password)]);
    await conn.execute(`INSERT INTO audit_logs (tenant_id,user_id,action,entity_type,entity_id,description) VALUES (1,?,'BOOTSTRAP','USER',?,?)`,[result.insertId,result.insertId,`Akun pemilik pertama dibuat melalui bootstrap: ${username}`]);
    await conn.commit();
    return res.status(201).json({ok:true,message:'Akun pemilik berhasil dibuat. Silakan login.',user_id:result.insertId});
  } catch (e) { await conn.rollback(); return res.status(500).json({ok:false,message:'Gagal membuat akun.'}); }
  finally { conn.release(); }
});

router.post('/auth/login', async (req,res) => {
  const loginKey='login:'+rateKey(req);
  if(rateLimit(loginKey,8,15*60*1000)) return res.status(429).json({ok:false,message:'Terlalu banyak percobaan login. Tunggu 15 menit sebelum mencoba kembali.'});
  const identifier = String(req.body?.identifier ?? req.body?.username ?? '').trim();
  const password = String(req.body?.password ?? '');
  const tenantCode = String(req.body?.tenant_code ?? '').trim().toUpperCase();
  if (tenantCode.length > 30 || (tenantCode && !/^[A-Z0-9-]+$/.test(tenantCode))) return res.status(400).json({ok:false,message:'Kode usaha/tenant tidak valid.'});
  if (!identifier || !password || identifier.length>190 || password.length>128) return res.status(400).json({ok:false,message:'Identitas login atau password tidak valid.'});
  try {
    const normalizedEmail = identifier.toLowerCase();
    const [rows] = await pool.execute<RowDataPacket[]>(`SELECT u.id,u.tenant_id,u.username,u.full_name,u.role,u.distributor_id,u.password_hash,u.is_active,t.tenant_code,t.business_name
      FROM users u JOIN tenants t ON t.id=u.tenant_id AND t.status='ACTIVE'
      WHERE (u.username=? OR LOWER(u.email)=? OR u.phone=?) AND (?='' OR t.tenant_code=?) AND (t.expires_at IS NULL OR t.expires_at>CURRENT_TIMESTAMP)
      LIMIT 2`,[identifier,normalizedEmail,identifier,tenantCode,tenantCode]);
    const user = rows.length===1 ? rows[0] : null;
    if (!user || !user.is_active || !user.password_hash || !verifyPassword(password,String(user.password_hash))) return res.status(401).json({ok:false,ambiguous:rows.length>1,message:rows.length>1?'Identitas ini digunakan di lebih dari satu usaha. Masukkan Kode Usaha/Tenant untuk melanjutkan.':'Identitas atau password salah.'});
    if (!secret) return res.status(503).json({ok:false,message:'Server belum mengatur AUTH_TOKEN_SECRET.'});
    const identity:Identity = {id:Number(user.id),tenantId:Number(user.tenant_id),username:String(user.username),role:String(user.role),distributorId:user.distributor_id==null?null:Number(user.distributor_id),tenantCode:String(user.tenant_code),businessName:String(user.business_name)};
    const sessionId=randomBytes(16).toString('hex');
    const sessionConn=await pool.getConnection();
    try{await sessionConn.beginTransaction();await sessionConn.execute(`INSERT INTO auth_sessions (session_id,user_id,tenant_id,expires_at) VALUES (?,?,?,DATE_ADD(CURRENT_TIMESTAMP,INTERVAL 12 HOUR))`,[sessionId,identity.id,identity.tenantId]);await sessionConn.execute(`INSERT INTO audit_logs (tenant_id,user_id,action,entity_type,entity_id,description) VALUES (?,?, 'LOGIN','USER',?,?)`,[identity.tenantId,identity.id,identity.id,`Login berhasil: ${identity.username}`]);await sessionConn.commit();}catch(e){await sessionConn.rollback();throw e;}finally{sessionConn.release();}
    const token = sign(identity,sessionId); setAuthCookie(res, token); authRate.delete(loginKey);
    return res.json({ok:true,user:{id:identity.id,username:identity.username,full_name:user.full_name,role:identity.role,distributor_id:identity.distributorId,tenantCode:identity.tenantCode,businessName:identity.businessName}});
  } catch (e) { return res.status(500).json({ok:false,message:'Login gagal.'}); }
});
router.post('/auth/logout',authMiddleware,async(req:AuthedRequest,res)=>{ const conn=await pool.getConnection();try{await conn.beginTransaction();if(req.sessionId)await conn.execute(`UPDATE auth_sessions SET revoked_at=CURRENT_TIMESTAMP WHERE session_id=? AND tenant_id=? AND revoked_at IS NULL`,[req.sessionId,req.identity!.tenantId]);await conn.execute(`INSERT INTO audit_logs (tenant_id,user_id,action,entity_type,entity_id,description) VALUES (?,?, 'LOGOUT','USER',?,?)`,[req.identity!.tenantId,req.identity!.id,req.identity!.id,`Logout: ${req.identity!.username}`]);await conn.commit();}catch{await conn.rollback();clearAuthCookie(res);return res.status(503).json({ok:false,message:'Cookie sesi dihapus, tetapi pencabutan sesi database gagal. Token yang sudah disalin tetap perlu dianggap aktif.'});}finally{conn.release();}clearAuthCookie(res); return res.json({ok:true,message:'Sesi diakhiri.'}); });
router.get('/auth/me',authMiddleware,(req:AuthedRequest,res)=>res.json({ok:true,user:req.identity}));

// Owner creates distributor master, dedicated stock location and its login account.


export default router;
