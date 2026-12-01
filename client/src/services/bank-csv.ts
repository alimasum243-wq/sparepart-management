export function parseBankCsv(text:string){
 const first=text.split(/\r?\n/)[0]||'',delimiter=(first.split(';').length>first.split(',').length)?';':',';
 const records:string[][]=[];let row:string[]=[],cell='',quoted=false;
 for(let i=0;i<text.length;i++){const c=text[i];if(c==='"'){if(quoted&&text[i+1]==='"'){cell+='"';i++;}else quoted=!quoted;}else if(c===delimiter&&!quoted){row.push(cell);cell='';}else if((c==='\n'||c==='\r')&&!quoted){if(c==='\r'&&text[i+1]==='\n')i++;row.push(cell);cell='';if(row.some(v=>v.trim()))records.push(row);row=[];}else cell+=c;}
 row.push(cell);if(row.some(v=>v.trim()))records.push(row);
 if(records.length<2)throw new Error('CSV harus memiliki header dan setidaknya satu baris transaksi.');
 const norm=(s:string)=>s.trim().toLowerCase().replace(/[ _-]+/g,'');
 const headers=records[0].map(norm);
 const find=(names:string[])=>headers.findIndex(h=>names.includes(h));
 const dateIdx=find(['tanggal','date','transactiondate','tanggaltransaksi']);
 const descIdx=find(['keterangan','description','deskripsi','transactiondescription','memo']);
 const refIdx=find(['referensi','reference','externalreference','ref','nomorreferensi']);
 const debitIdx=find(['debit','keluar','withdrawal']);
 const creditIdx=find(['credit','kredit','masuk','deposit']);
 const balanceIdx=find(['saldo','balance','runningbalance']);
 if(dateIdx<0||descIdx<0||debitIdx<0||creditIdx<0)throw new Error('Header CSV perlu: tanggal, keterangan, debit, kredit. Referensi dan saldo opsional.');
 const num=(v:string)=>{let s=v.trim().replace(/[Rp\s]/g,'').replace(/[()]/g,'');if(!s)return 0;if(s.includes(',')&&s.includes('.'))s=s.replace(/\./g,'').replace(',','.');else if(s.includes(','))s=s.replace(',','.');else if(/^\d{1,3}(\.\d{3})+$/.test(s))s=s.replace(/\./g,'');const n=Number(s);if(!Number.isFinite(n))throw new Error('Nominal CSV tidak terbaca: '+v);return n;};
 const date=(v:string)=>{const s=v.trim();if(/^\d{4}-\d{2}-\d{2}$/.test(s))return s;const m=s.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);if(m)return m[3]+'-'+m[2].padStart(2,'0')+'-'+m[1].padStart(2,'0');throw new Error('Tanggal CSV tidak terbaca: '+s);};
 return records.slice(1).map(r=>({transaction_date:date(r[dateIdx]||''),external_reference:refIdx<0?'':(r[refIdx]||'').trim(),description:(r[descIdx]||'').trim(),debit:num(r[debitIdx]||''),credit:num(r[creditIdx]||''),running_balance:balanceIdx<0||!(r[balanceIdx]||'').trim()?null:num(r[balanceIdx])}));
}
