import test from "node:test";import assert from "node:assert/strict";import {tenantProvisionSchema,requiredCoaSeed} from "../src/modules/system/tenants.js";const input={tenantCode:"TENANT-002",businessName:"Bengkel Baru",planTier:"FREE",ownerUsername:"owner2",ownerFullName:"Pemilik Baru",ownerPassword:"secure-password-123"};test("onboarding validates fields and contains required COA",()=>{tenantProvisionSchema.parse(input);for(const code of ["1100","1110","1210","3900","4200"])assert.ok(requiredCoaSeed.some(row=>row[0]===code));});test("rejects weak password, unsafe tenant code and malformed email",()=>{assert.equal(tenantProvisionSchema.safeParse({...input,ownerPassword:"short"}).success,false);assert.equal(tenantProvisionSchema.safeParse({...input,tenantCode:"bad;SQL"}).success,false);assert.equal(tenantProvisionSchema.safeParse({...input,ownerEmail:"invalid"}).success,false);});
test("tenant provisioning can omit username and password so the backend generates both",()=>{
 const generated = {...input} as Record<string, unknown>;
 delete generated.ownerUsername;
 delete generated.ownerPassword;
 assert.equal(tenantProvisionSchema.safeParse(generated).success,true);
});
