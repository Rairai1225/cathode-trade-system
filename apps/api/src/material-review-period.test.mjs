import test from "node:test";
import assert from "node:assert/strict";
import periodService from "./material-review-period.js";
import materialService from "./production-material-review-api.js";
import handoffs from "./factory-handoff-api.js";
const context = { productionDay: "2031-02-15" };
const source = { id: "r", periodEnd:"2031-01-31", closingKg: 0.11, element:"Co" };
const carry = { sources:[source] };
const body = { carryForwardReviewId:"r",startDate:"2031-02-01",endDate:"2031-02-28",values:{openingKg:.11} };

test("accepted carry refers to an adjacent frozen closing and exact quantity",() => {
  assert.equal(periodService.periodForReview(context,carry,body).carryFrom.id,"r");
  for(const change of [{startDate:"2031-02-02"},{endDate:"2031-02-30"},{endDate:"2031-02-05"},{values:{openingKg:0.12}},{carryForwardReviewId:"another"}]){
    assert.throws(()=>periodService.periodForReview(context,carry,{...body,...change}));
  }
  assert.throws(()=>periodService.periodForReview(context,{...carry,incoming:{reviewId:"other"}},body));
  assert.throws(()=>periodService.periodForReview(context,{...carry,outgoing:{}},{...body,status:"draft"},{snapshot:JSON.stringify({values:{closingKg:0.1}})}));
  assert.equal(periodService.periodForReview(context,{sources:[]},{values:{}}).period,null);
});
test("explicit element names and separate assays prevent cross-element interpretation",() => {
  const data = materialService.assaysFromReports([{inspectionStatus:"已完成",items:[
    {id:"co",itemName:"钴元素含量（原样基）",unit:"%",measuredValue:"17"},
    {id:"li",itemName:"锂元素含量（干基）",unit:"%",measuredValue:"8"},
    {id:"water",itemName:"游离水分",unit:"%",measuredValue:"2"},
    {id:"mixed",itemName:"钴元素与锂元素总含量（原样基）",unit:"%",measuredValue:"19"} ]}]);
  assert.deepEqual(data.map((a)=>[a.id,a.element,a.moisturePct]),[["co","Co",null],["li","Li",2]]);
  assert.throws(()=>materialService.buildReview({assays:data,issues:[]},{element:"Ni",assayId:"li",status:"draft"}));
  assert.throws(()=>materialService.buildReview({assays:data,issues:[]},{element:"X",status:"draft"}));
});
test("hand-off proof indexing requires exact lot and movement tokens and a positive mass",() => {
  assert.deepEqual(handoffs.proofTags("批号=L-1\n流水号=R-1\n数量kg=0.2"),{lotCode:"L-1",movementNo:"R-1",kg:0.2});
  for(const note of ["批号=L-1\n数量kg=1","批号=L-1\n批号=L-10\n流水号=R-1\n数量kg=2","批号=L-1\n流水号=R-1\n数量kg=0"]) assert.equal(handoffs.proofTags(note),null);
});
