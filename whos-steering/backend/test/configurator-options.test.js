const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
function checkoutRoutes(){
  const routes={};const router={post:(path,handler)=>routes[path]=handler,get:()=>{}};
  const module={exports:{}};
  vm.runInNewContext(fs.readFileSync(require.resolve('../routes/checkout'),'utf8'),{module,exports:module.exports,process,console,require:name=>{
    if(name==='express')return {Router:()=>router};
    if(name==='../db/pool')return {connect:()=>{throw new Error('Unexpected database access');}};
    if(name==='../lib/security')return {safeHttpUrl:value=>value};
    if(name==='../lib/mmi-promos')return require('../lib/mmi-promos');
    if(name==='stripe')return ()=>({});
    throw new Error('Unexpected dependency '+name);
  }});return routes;
}
function response(){return {statusCode:200,status(code){this.statusCode=code;return this;},json(body){this.body=body;return this;}};}
test('expired Labor promotion is rejected, including mixed case and whitespace',()=>{
  const route=checkoutRoutes()['/validate-promo'];
  for(const code of ['LABOR',' labor ','LaBoR']){const res=response();route({body:{code}},res);assert.equal(res.body.valid,false);}
  const res=response();route({body:{code:'complaints'}},res);assert.equal(res.body.valid,true);assert.equal(res.body.percentOff,10);
});
test('retired badge and carbon-trim selections cannot enter a new order',async()=>{
  for(const config of [{brand:'AUDI',wheelStyleType:'B9',audiBadge:'R8'},{brand:'AUDI',isPreset:true,wheelStyleType:'R8',audiBadge:'R8'},{brand:'AUDI',innerTrimMatchCarbon:true}]){
    const res=response();await checkoutRoutes()['/create-intent']({body:{cartItems:[{config,quantity:1}],customer:{email:'test@example.com'}}},res);assert.equal(res.statusCode,400);assert.match(res.body.error,/lower badge|inner trim color/);
  }
});

test('retired Drift code is rejected regardless of case or surrounding spaces',()=>{
  const route=checkoutRoutes()['/validate-promo'];
  for(const code of ['Drift','DRIFT',' drift ']){
    const res=response();route({body:{code}},res);
    assert.equal(res.body.valid,false);assert.match(res.body.error,/not recognized/);
  }
});

test('checkout rejects retired Drift before opening a transaction or payment',async()=>{
 for(const promoCode of ['Drift','DRIFT',' drift ']){const res=response();await checkoutRoutes()['/create-intent']({body:{cartItems:[{config:{brand:'BMW'},quantity:1}],customer:{email:'test@example.com'},promoCode}},res);assert.equal(res.statusCode,400);assert.match(res.body.error,/Promo code is invalid/);}
});

test('checkout accepts all Audi Urus finishes and rejects Urus on other makes',()=>{
 const source=fs.readFileSync(require.resolve('../routes/checkout'),'utf8');
 const start=source.indexOf('function validateRequiredColors'),end=source.indexOf('// POST /api/checkout/validate-promo',start);
 const validate=vm.runInNewContext('const hasText=v=>typeof v===\'string\'&&v.trim();'+source.slice(start,end)+';validateRequiredColors');
 const base={brand:'AUDI',wheelStyleType:'B9',paddleShifters:'Urus Style',topBottomMat:'Smooth Leather',topBottomCol:'#111111',sideCol:'#111111',stitchColor:'#111111',plasticTrimCol:'#111111',innerTrimCol:'#111111',airbagCompat:false};
 for(const urusPaddleColor of ['Red','Blue','Yellow','Black','Silver','Green','Carbon Fiber','Red Carbon Fiber','Forged Carbon Fiber','Red Forged Carbon Fiber','Blue Forged Carbon Fiber'])assert.equal(validate({...base,urusPaddleColor}).length,0);
 assert.ok(validate({...base,urusPaddleColor:'Invalid'}).includes('Urus Style Color'));
 for(const brand of ['BMW','TOYOTA','PORSCHE','MERCEDES','DODGE_SRT'])assert.match(validate({...base,brand,urusPaddleColor:'Red'})[0],/Audi-only/);
});
