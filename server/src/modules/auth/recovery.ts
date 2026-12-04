import { Router } from 'express';
import { createHash, randomInt, timingSafeEqual } from 'node:crypto';
import type { RowDataPacket } from 'mysql2';
import { pool } from '../../db.js';
import { hashPassword, rateLimit, rateKey } from '../sales-canvas/shared.js';

const router=Router();
const emailPattern=/^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const usernamePattern=/^[a-zA-Z0-9._-]{4,50}$/;
const otpHash=(code:string)=>createHash('sha256').update(String(process.env.AUTH_TOKEN_SECRET||'')+':'+code).digest('hex');
const safeEqual=(a:string,b:string)=>{const x=Buffer.from(a,'hex'),y=Buffer.from(b,'hex');return x.length===y.length&&timingSafeEqual(x,y);};
const escapeHtml=(value:string)=>value.replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]||char));

async function sendEmail(to:string,subject:string,html:string):Promise<void>{
 const apiKey=String(process.env.AUTH_EMAIL_API_KEY||'').trim();
 const from=String(process.env.AUTH_EMAIL_FROM||'').trim();
 if(!apiKey||!from)throw new Error('Layanan email autentikasi belum dikonfigurasi.');
 const response=await fetch('https://api.resend.com/emails',{method:'POST',headers:{Authorization:'Bearer '+apiKey,'Content-Type':'application/json'},body:JSON.stringify({from,to,subject,html})});
 if(!response.ok)throw new Error('Pengiriman email gagal.');
}
const otpEmail=(code:string,heading:string)=>`<div style="font-family:Arial,sans-serif;max-width:520px;margin:auto;color:#172b4d"><h2>${heading}</h2><p>Kode OTP Anda:</p><div style="font-size:32px;letter-spacing:8px;font-weight:bold;padding:18px;background:#f4f6fa;text-align:center">${code}</div><p>Kode berlaku 10 menit. Jangan bagikan kode ini kepada siapa pun.</p><p>Jika Anda tidak meminta kode ini, abaikan email ini.</p></div>`;

router.post('/auth/request-access',async(req,res)=>{
 const key='access:'+rateKey(req);
 if(rateLimit(key,3,60*60*1000))return res.status(429).json({ok:false,message:'Terlalu banyak permintaan akses. Coba lagi nanti.'});
 const fullName=String(req.body?.full_name||'').trim();
 const username=String(req.body?.username||'').trim();
 const email=String(req.body?.email||'').trim().toLowerCase();
 const phone=String(req.body?.phone||'').trim();
 const note=String(req.body?.note||'').trim();
 const destination=String(process.env.AUTH_ACCESS_REQUEST_TO||'').trim();
 if(fullName.length<2||fullName.length>150||!usernamePattern.test(username)||!emailPattern.test(email)||email.length>190||phone.length>50||note.length>500||!destination||!emailPattern.test(destination))return res.status(400).json({ok:false,message:'Data pendaftaran tidak valid atau email admin belum dikonfigurasi.'});
 try{
  await sendEmail(destination,'Permintaan akses aplikasi Sparepart Management',`<div style="font-family:Arial,sans-serif"><h2>Permintaan akun baru</h2><p><b>Nama:</b> ${escapeHtml(fullName)}</p><p><b>Username yang diminta:</b> ${escapeHtml(username)}</p><p><b>Email:</b> ${escapeHtml(email)}</p><p><b>Telepon:</b> ${escapeHtml(phone||'—')}</p><p><b>Keperluan:</b> ${escapeHtml(note||'—')}</p><p>Akun belum dibuat. Verifikasi identitas dan buat akun melalui administrasi aplikasi.</p></div>`);
  return res.status(202).json({ok:true,message:'Permintaan akses terkirim. Pemilik aplikasi akan memverifikasi dan membuat akun Anda.'});
 }catch{return res.status(503).json({ok:false,message:'Permintaan akses belum dapat dikirim. Layanan email belum siap.'});}
});

router.post('/auth/forgot-password',async(req,res)=>{
 const key='forgot:'+rateKey(req);
 if(rateLimit(key,3,15*60*1000))return res.status(429).json({ok:false,message:'Terlalu banyak permintaan OTP. Coba lagi 15 menit.'});
 const email=String(req.body?.email||'').trim().toLowerCase();
 const tenantCode=String(req.body?.tenant_code||'').trim().toUpperCase();
 if(!emailPattern.test(email)||email.length>190||tenantCode.length>30)return res.status(400).json({ok:false,message:'Email atau kode usaha tidak valid.'});
 if(rateLimit('forgot-email:'+createHash('sha256').update(email).digest('hex'),3,15*60*1000))return res.status(429).json({ok:false,message:'Terlalu banyak permintaan OTP. Coba lagi 15 menit.'});
 try{
  // Search across all tenants. If an email is shared by multiple tenants, do not guess which account to reset.
  const [users]=await pool.execute<RowDataPacket[]>(`SELECT u.id,u.tenant_id,u.email FROM users u JOIN tenants t ON t.id=u.tenant_id AND t.status='ACTIVE' WHERE LOWER(u.email)=? AND (?='' OR t.tenant_code=?) AND u.is_active=1 AND u.password_hash IS NOT NULL AND (t.expires_at IS NULL OR t.expires_at>CURRENT_TIMESTAMP) LIMIT 2`,[email,tenantCode,tenantCode]);
  if(users.length===1){
   const userId=Number(users[0].id),tenantId=Number(users[0].tenant_id);
   if(rateLimit('forgot-user:'+userId,3,15*60*1000))return res.status(429).json({ok:false,message:'Terlalu banyak permintaan OTP untuk akun ini. Coba lagi 15 menit.'});
   await pool.execute(`UPDATE auth_password_reset_tokens SET consumed_at=CURRENT_TIMESTAMP WHERE user_id=? AND consumed_at IS NULL`,[userId]);
   const code=String(randomInt(0,1000000)).padStart(6,'0');
   await pool.execute(`INSERT INTO auth_password_reset_tokens (user_id,code_hash,expires_at) VALUES (?, ?, DATE_ADD(CURRENT_TIMESTAMP,INTERVAL 10 MINUTE))`,[userId,otpHash(code)]);
   try{await sendEmail(email,'OTP pemulihan password Sparepart Management',otpEmail(code,'Pemulihan password'));}
   catch{
    await pool.execute(`UPDATE auth_password_reset_tokens SET consumed_at=CURRENT_TIMESTAMP WHERE user_id=? AND code_hash=? AND consumed_at IS NULL`,[userId,otpHash(code)]);
    return res.status(503).json({ok:false,message:'Email OTP gagal dikirim. Periksa konfigurasi email server.'});
   }
  }
  return res.json({ok:true,message:'Jika email terdaftar pada tepat satu akun aktif, kode OTP akan dikirim ke email tersebut.'});
 }catch{return res.status(503).json({ok:false,message:'Layanan pemulihan password sedang bermasalah.'});}
});

router.post('/auth/reset-password',async(req,res)=>{
 const email=String(req.body?.email||'').trim().toLowerCase();
 const tenantCode=String(req.body?.tenant_code||'').trim().toUpperCase();
 const code=String(req.body?.otp||'').trim();
 const password=String(req.body?.password||'');
 if(!emailPattern.test(email)||email.length>190||tenantCode.length>30||!/^[0-9]{6}$/.test(code)||password.length<10||password.length>128)return res.status(400).json({ok:false,message:'Email, OTP, atau password tidak valid. Password harus 10–128 karakter.'});
 const key='reset:'+rateKey(req);
 if(rateLimit(key,5,15*60*1000))return res.status(429).json({ok:false,message:'Terlalu banyak percobaan OTP dari sumber ini. Coba lagi 15 menit.'});
 const conn=await pool.getConnection();
 try{
  await conn.beginTransaction();
  const [users]=await conn.execute<RowDataPacket[]>(`SELECT u.id,u.tenant_id FROM users u JOIN tenants t ON t.id=u.tenant_id AND t.status='ACTIVE' WHERE LOWER(u.email)=? AND (?='' OR t.tenant_code=?) AND u.is_active=1 AND u.password_hash IS NOT NULL AND (t.expires_at IS NULL OR t.expires_at>CURRENT_TIMESTAMP) LIMIT 2 FOR UPDATE`,[email,tenantCode,tenantCode]);
  if(users.length!==1){await conn.rollback();return res.status(400).json({ok:false,message:'OTP tidak valid, akun ambigu, atau kedaluwarsa.'});}
  const userId=Number(users[0].id),tenantId=Number(users[0].tenant_id);
  const [tokens]=await conn.execute<RowDataPacket[]>(`SELECT id,code_hash,attempts,locked_at FROM auth_password_reset_tokens WHERE user_id=? AND consumed_at IS NULL AND expires_at>CURRENT_TIMESTAMP ORDER BY id DESC LIMIT 1 FOR UPDATE`,[userId]);
  if(!tokens.length||tokens[0].locked_at||Number(tokens[0].attempts)>=5){
   await conn.rollback();return res.status(400).json({ok:false,message:'OTP tidak valid, terkunci, atau kedaluwarsa.'});
  }
  const token=tokens[0];
  if(!safeEqual(String(token.code_hash),otpHash(code))){
   const nextAttempts=Number(token.attempts)+1;
   await conn.execute(`UPDATE auth_password_reset_tokens SET attempts=?,locked_at=IF(? >= 5,CURRENT_TIMESTAMP,locked_at),consumed_at=IF(? >= 5,CURRENT_TIMESTAMP,consumed_at) WHERE id=? AND user_id=?`,[nextAttempts,nextAttempts,nextAttempts,Number(token.id),userId]);
   await conn.commit();
   return res.status(400).json({ok:false,message:'OTP tidak valid, terkunci, atau kedaluwarsa.'});
  }
  await conn.execute(`UPDATE users SET password_hash=? WHERE id=? AND tenant_id=?`,[hashPassword(password),userId,tenantId]);
  await conn.execute(`UPDATE auth_sessions SET revoked_at=CURRENT_TIMESTAMP WHERE user_id=? AND tenant_id=? AND revoked_at IS NULL`,[userId,tenantId]);
  await conn.execute(`UPDATE auth_password_reset_tokens SET consumed_at=CURRENT_TIMESTAMP WHERE user_id=? AND consumed_at IS NULL`,[userId]);
  await conn.execute(`INSERT INTO audit_logs (tenant_id,user_id,action,entity_type,entity_id,description) VALUES (?,?,'PASSWORD_RESET','USER',?,'Password direset melalui verifikasi OTP email')`,[tenantId,userId,userId]);
  await conn.commit();
  return res.json({ok:true,message:'Password berhasil diubah. Silakan login dengan password baru.'});
 }catch{await conn.rollback();return res.status(503).json({ok:false,message:'Password gagal diperbarui karena layanan database bermasalah.'});}
 finally{conn.release();}
});

export default router;
