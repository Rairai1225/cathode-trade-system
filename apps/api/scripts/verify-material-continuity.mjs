// Run after migrate + seed. All editor requests target a private temporary database copy.
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { once } from "node:events";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PrismaClient } from "@prisma/client";
import database from "../src/db.js";
import { verifyIssueOrigin } from "./verify-issue-origin.mjs";

const scratch = await mkdtemp(join(tmpdir(), "material-continuity-"));
const original = database.prisma;
const isolatedPath = join(scratch, "review.db");
const isolated = new PrismaClient({ datasourceUrl: "file:" + isolatedPath });
let server;
try {
  await original.$executeRawUnsafe("VACUUM INTO ?", isolatedPath);
  database.prisma = isolated;
  process.env.PORTFOLIO_EDITOR_PASSWORD = randomBytes(24).toString("hex");
  const { default: module } = await import("../src/server.js");
  server = module.createPortfolioServer();
  server.listen(0, "127.0.0.1");
  await once(server,"listening");
  const base = `http://127.0.0.1:${server.address().port}/api/v1`;
  async function request(method,path,token,body) {
    const result = await fetch(base+path,{method,headers:{"Content-Type":"application/json",...(token ? {Authorization:"Bearer "+token}: {})},
      ...(body ? {body:JSON.stringify(body)} : {})});
    const reply = await result.json();
    return { status:result.status, data:reply.data, error:reply.error };
  }
  async function login(email,password) {
    const reply = await request("POST","/auth/login",null,{email,password});
    assert.equal(reply.status,200); return reply.data.token;
  }
  const viewer = await login("viewer@example.test","portfolio-demo");
  const editor = await login("editor@example.test",process.env.PORTFOLIO_EDITOR_PASSWORD);
  const get = async (path) => {
    const reply = await request("GET",path,viewer);
    assert.equal(reply.status,200,JSON.stringify(reply.error)); return reply.data;
  };
  await verifyIssueOrigin(isolated, get);
  const rows = await isolated.productionRecord.findMany({where:{productionNo:{startsWith:"DEMO-PROD-"}}});
  const find = (suffix) => rows.find((row) => row.productionNo === "DEMO-PROD-" + suffix);
  const route = (r,kind) => "/p1/production-records/" + r.id + "/" + kind;
  async function reviewed(suffix,element) {
    const path=route(find(suffix),"material-reviews");
    return { path, result:await get(path+"?element="+element) };
  }
  const b1 = await reviewed("CO-01","Co"), b2=await reviewed("CO-02","Co"), li=await reviewed("LI-01","Li");
  const first=b1.result.items[0], second=b2.result.items[0], lithium=li.result.items[0];
  assert.equal(first.snapshot.source.elementKg,3.57); assert.equal(first.snapshot.values.closingKg,.11);
  assert.equal(second.snapshot.source.elementKg,2.96); assert.equal(second.snapshot.carryFrom.id,first.id);
  assert.equal(second.snapshot.values.openingKg,.11); assert.equal(second.snapshot.pendingKg,.03);
  assert.equal(lithium.snapshot.source.elementKg,.98); assert.equal(lithium.snapshot.source.moisturePct,2);
  assert.equal(lithium.snapshot.source.nickelKg,undefined);
  assert.equal((await get(li.path+"?element=Ni")).items.length,0);
  function revision(item,sourceVersion) {
    const s=item.snapshot;
    return {element:s.element,status:"reviewed",expectedRevision:item.revision,sourceVersion,
      startDate:s.period.startDate,endDate:s.period.endDate,carryForwardReviewId:s.carryFrom?.id,values:{...s.values},
      scopeConfirmed:true,assayId:s.source.assayId,evidence:Object.fromEntries(Object.entries(s.evidence).map(([k,v])=>[k,v?.id])),
      note:"Isolated reconciliation test"};
  }
  const wrongOpen=revision(second,b2.result.sourceVersion); wrongOpen.values.openingKg=.12;
  assert.equal((await request("POST",b2.path,editor,wrongOpen)).status,400);
  const changeSource=revision(first,b1.result.sourceVersion);changeSource.values.closingKg=.1;
  assert.equal((await request("POST",b1.path,editor,changeSource)).status,409);
  // A second receiving batch sharing B2's accounting boundary cannot consume B1 again.
  const originalB2=find("CO-02");
  const secondTarget=await isolated.productionRecord.create({data:{productionNo:"TRACE-TEST-SECOND",manualId:originalB2.manualId,
    routeTemplateId:originalB2.routeTemplateId,consumptionId:originalB2.consumptionId,productionDate:originalB2.productionDate,
    productionStage:originalB2.productionStage,status:"已确认",processConfirmStatus:"已确认",customsConfirmStatus:"已确认"}});
  const otherPath=route(secondTarget,"material-reviews");
  const other=await get(otherPath+"?element=Co");
  assert.ok(!other.options.carrySources.some((row)=>row.id===first.id));
  const attempted={...wrongOpen,expectedRevision:0,sourceVersion:other.sourceVersion};
  assert.equal((await request("POST",otherPath,editor,attempted)).status,409);
  const handoff=route(find("01"),"factory-handoffs");
  const ledger=await get(handoff), seed=ledger.items.find((item)=>item.snapshot.lotCode==="DEMO-RETURN-LOT-A");
  assert.equal(seed.quantityKg,36);
  const lotB=ledger.options.lots.find((lot)=>lot.lotCode==="DEMO-RETURN-LOT-B");
  const proof=ledger.options.evidence.find((item)=>item.lotId===lotB.id);
  assert.equal(proof.remainingKg,24);
  const post={returnItemId:proof.returnItemId,inputItemId:proof.inputItemId,lotId:lotB.id,evidenceId:proof.id,quantityKg:24,
    scopeConfirmed:true,note:"Independent fixture handoff verification",sourceVersion:ledger.sourceVersion};
  const movements=await isolated.inventoryMovement.count();
  assert.equal((await request("POST",handoff,viewer,post)).status,403);
  assert.equal((await request("POST",handoff,editor,{...post,evidenceId:"unknown"})).status,400);
  assert.equal((await request("POST",handoff,editor,{...post,quantityKg:25})).status,409);
  const partial=await request("POST",handoff,editor,{...post,quantityKg:10,targetTotalKg:10});
  assert.equal(partial.status,200,JSON.stringify(partial.error));
  const halfway=await get(handoff);
  const pending=halfway.options.evidence.find((item)=>item.id===proof.id);
  assert.equal(pending.allocatedKg,10); assert.equal(pending.remainingKg,14);
  assert.equal((await request("POST",handoff,editor,{...post,quantityKg:10,targetTotalKg:10,sourceVersion:halfway.sourceVersion})).status,409);
  const remainder={...post,quantityKg:14,targetTotalKg:24,sourceVersion:halfway.sourceVersion};
  const competing=await Promise.all([request("POST",handoff,editor,remainder),request("POST",handoff,editor,remainder)]);
  assert.deepEqual(competing.map((r)=>r.status).sort(),[200,409]);
  const after=await get(handoff);
  assert.equal(after.items.reduce((n,row)=>n+row.quantityKg,0),60);
  const complemented=after.items.find((row)=>row.snapshot.lotCode===lotB.lotCode);
  assert.deepEqual(complemented.snapshot.events.map((event)=>event.quantityKg),[10,14]);
  assert.equal(after.options.inputs[0].remainingKg,0); assert.equal(after.options.returns[0].remainingKg,0);
  assert.equal(await isolated.inventoryMovement.count(),movements);
  assert.equal((await request("POST",handoff,editor,{...post,sourceVersion:after.sourceVersion})).status,409);
  console.log("Verified a documented import-to-issue lot and its failure paths, three elements, frozen carry, rejected duplicate opening, signed two-factory handoff, quantity limits, racing edits and unchanged inventory.");
} finally {
  if(server?.listening) await new Promise((done)=>server.close(done));
  database.prisma=original;
  await Promise.all([original.$disconnect(),isolated.$disconnect()]);
  await rm(scratch,{recursive:true,force:true});
}
