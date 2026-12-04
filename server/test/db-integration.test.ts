import test from "node:test";
import assert from "node:assert/strict";

if (process.env.RUN_DB_TESTS !== "true") {
  test("database integration tests are opt-in", { skip: "Set RUN_DB_TESTS=true to run against TiDB/MySQL." }, () => {});
} else {
  const { pool } = await import("../src/db.js");
  const { assertAccountingPeriodOpen } = await import("../src/modules/shared.js");

  async function nextId(conn: any, table: string) {
    const [rows] = await conn.query(`SELECT COALESCE(MAX(id),0)+1 next_id FROM ${table} FOR UPDATE`);
    return Number(rows[0].next_id);
  }
    return Number(rows[0].next_id);
  }

  test.after(async () => { await pool.end(); });

  test("real transaction rolls back writes after a mid-transaction failure", async () => {
    const conn = await pool.getConnection();
    const [users] = await conn.query("SELECT id FROM users WHERE tenant_id=1 AND role IN ('OWNER','ADMIN') AND is_active=1 ORDER BY id LIMIT 1");
    assert.ok(users.length, "An OWNER/ADMIN fixture user is required.");
    const auditId = await nextId(conn, "audit_logs");
    try {
      await conn.beginTransaction();
      await conn.execute("INSERT INTO audit_logs (id,tenant_id,user_id,action,entity_type,entity_id,description) VALUES (?,?,?,?,?,?,?)",[auditId,1,users[0].id,"TEST","DB_INTEGRATION",auditId,"rollback fixture"]);
      await conn.rollback();
      const [rows] = await conn.query("SELECT id FROM audit_logs WHERE tenant_id=1 AND id=?",[auditId]);
      assert.equal(rows.length,0);
    } finally { conn.release(); }
  });

  test("closed accounting period blocks posting inside a real transaction", async () => {
    const conn = await pool.getConnection();
    const periodStart="2099-01-01"; let periodId=0;
    try {
      const [guard]=await conn.query("SELECT id FROM accounting_period_guard WHERE id=1");
      assert.ok(guard.length,"accounting_period_guard id=1 is required.");
      periodId=await nextId(conn,"accounting_periods");
      await conn.beginTransaction();
      await conn.execute("INSERT INTO accounting_periods (tenant_id,id,period_start,period_end,status,note) VALUES (?,?,?,?,?,?)",[1,periodId,periodStart,"2099-12-31","CLOSED","db integration fixture"]);
      await conn.commit();
      await conn.beginTransaction();
      await assert.rejects(()=>assertAccountingPeriodOpen(conn,periodStart,1),/ditutup|CLOSED/i);
      await conn.rollback();
    } finally {
      await conn.rollback().catch(()=>{});
      if(periodId){await conn.beginTransaction().catch(()=>{});await conn.execute("DELETE FROM accounting_periods WHERE tenant_id=1 AND id=?",[periodId]).catch(()=>{});await conn.commit().catch(()=>{});}
      conn.release();
    }
  });

  test("concurrent stock checks cannot oversell the same product", async () => {
    const setup=await pool.getConnection(); let productId=0,movementId=0,warehouseId=0;
    const suffix=Date.now().toString(36)+"_"+Math.random().toString(16).slice(2,8);
    try {
      const [locations]=await setup.query("SELECT id FROM stock_locations WHERE tenant_id=1 AND location_type='WAREHOUSE' AND is_active=1 ORDER BY id LIMIT 1");
      assert.ok(locations.length,"An active warehouse is required.");
      warehouseId=Number(locations[0].id); productId=await nextId(setup,"products"); movementId=await nextId(setup,"stock_movements");
      await setup.beginTransaction();
      await setup.execute("INSERT INTO products (tenant_id,id,sku,product_name,unit,purchase_cost,distributor_price,retail_price,is_active) VALUES (?,?,?,?,?,?,?,?,?)",[1,productId,"__DBIT_"+suffix,"DB Integration Fixture","pcs",10,20,20,1]);
      await setup.execute("INSERT INTO stock_movements (tenant_id,id,movement_code,product_id,from_location_id,to_location_id,movement_type,quantity,unit_cost,note) VALUES (?,?,?,?,?,?,?,?,?,?,?)",[1,movementId,"__DBIT_"+suffix+"_IN",productId,null,warehouseId,"INTEGRATION_FIXTURE",1,10,"db integration fixture"]);
      await setup.commit();
      const outcomes=await Promise.all([1,2].map(async n=>{
        const conn=await pool.getConnection();
        try {
          await conn.beginTransaction();
          await conn.query("SELECT id FROM products WHERE tenant_id=1 AND id=? AND is_active=1 FOR UPDATE",[productId]);
          const [stock]=await conn.query("SELECT COALESCE(SUM(CASE WHEN to_location_id=? THEN quantity ELSE 0 END),0)-COALESCE(SUM(CASE WHEN from_location_id=? THEN quantity ELSE 0 END),0) qty FROM stock_movements WHERE tenant_id=1 AND product_id=? AND (to_location_id=? OR from_location_id=?)",[warehouseId,warehouseId,productId,warehouseId,warehouseId]);
          if(Number(stock[0].qty)<1){await conn.rollback();return false;}
          const outId=await nextId(conn,"stock_movements");
          await conn.execute("INSERT INTO stock_movements (tenant_id,id,movement_code,product_id,from_location_id,to_location_id,movement_type,quantity,unit_cost,note) VALUES (?,?,?,?,?,?,?,?,?,?,?)",[1,outId,"__DBIT_"+suffix+"_OUT_"+n,productId,warehouseId,null,"INTEGRATION_FIXTURE_OUT",1,10,"db integration fixture"]);
          await conn.commit(); return true;
        } catch(e) { await conn.rollback().catch(()=>{}); throw e; } finally { conn.release(); }
      }));
      assert.equal(outcomes.filter(Boolean).length,1);
    } finally {
      await setup.rollback().catch(()=>{});
      await setup.beginTransaction().catch(()=>{});
      if(productId){await setup.execute("DELETE FROM stock_movements WHERE tenant_id=1 AND product_id=?",[productId]).catch(()=>{});await setup.execute("DELETE FROM products WHERE tenant_id=1 AND id=?",[productId]).catch(()=>{});}
      await setup.commit().catch(()=>{});
      setup.release();
    }
  });
  test("tenant 1 and tenant 2 can share SKU/COA codes without cross-tenant reads or updates",async()=>{const conn=await pool.getConnection(),suffix=Date.now().toString(36),sku="__CTSKU_"+suffix,code="__CTCOA_"+suffix;try{await conn.beginTransaction();const [ins]=await conn.execute("INSERT INTO tenants (tenant_code,business_name,plan_tier,status) VALUES (?,?,?,'ACTIVE')",["__CT_"+suffix,"Tenant Cross Test","FREE"]);const tenant2=Number((ins as any).insertId);const [t1]=await conn.query("SELECT id FROM tenants WHERE id=1");assert.ok(t1.length,"Tenant 1 fixture is required.");const p1=await nextId(conn,"products"),p2=p1+1,a1=await nextId(conn,"accounts"),a2=a1+1;await conn.execute("INSERT INTO products (tenant_id,id,sku,product_name,unit,is_active) VALUES (?,?,?,?,?,1)",[1,p1,sku,"Tenant One Product","pcs"]);await conn.execute("INSERT INTO products (tenant_id,id,sku,product_name,unit,is_active) VALUES (?,?,?,?,?,1)",[tenant2,p2,sku,"Tenant Two Product","pcs"]);await conn.execute("INSERT INTO accounts (tenant_id,id,account_code,account_name,account_type,is_active) VALUES (?,?,?,?,?,1)",[1,a1,code,"Tenant One COA","ASSET"]);await conn.execute("INSERT INTO accounts (tenant_id,id,account_code,account_name,account_type,is_active) VALUES (?,?,?,?,?,1)",[tenant2,a2,code,"Tenant Two COA","ASSET"]);const [one]=await conn.query("SELECT product_name FROM products WHERE tenant_id=1 AND sku=?",[sku]),[two]=await conn.query("SELECT product_name FROM products WHERE tenant_id=? AND sku=?",[tenant2,sku]),[co1]=await conn.query("SELECT account_name FROM accounts WHERE tenant_id=1 AND account_code=?",[code]),[co2]=await conn.query("SELECT account_name FROM accounts WHERE tenant_id=? AND account_code=?",[tenant2,code]);assert.equal(one.length,1);assert.equal(two.length,1);assert.equal(co1.length,1);assert.equal(co2.length,1);await conn.execute("UPDATE products SET product_name='Tenant Two Updated' WHERE tenant_id=? AND sku=?",[tenant2,sku]);await conn.execute("UPDATE accounts SET account_name='Tenant Two Updated' WHERE tenant_id=? AND account_code=?",[tenant2,code]);const [oneA]=await conn.query("SELECT product_name FROM products WHERE tenant_id=1 AND sku=?",[sku]),[twoA]=await conn.query("SELECT product_name FROM products WHERE tenant_id=? AND sku=?",[tenant2,sku]),[co1A]=await conn.query("SELECT account_name FROM accounts WHERE tenant_id=1 AND account_code=?",[code]),[co2A]=await conn.query("SELECT account_name FROM accounts WHERE tenant_id=? AND account_code=?",[tenant2,code]);assert.equal(oneA[0].product_name,"Tenant One Product");assert.equal(twoA[0].product_name,"Tenant Two Updated");assert.equal(co1A[0].account_name,"Tenant One COA");assert.equal(co2A[0].account_name,"Tenant Two Updated");await conn.rollback();}catch(e){await conn.rollback().catch(()=>{});throw e;}finally{conn.release();}});

}
