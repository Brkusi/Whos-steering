const test=require('node:test'),assert=require('node:assert/strict');
test('mixed checkout charges regular custom wheel, stock wheel and airbag prices',async()=>{
 const fs=require('node:fs'),vm=require('node:vm');const routes={},charged=[],stored=[];
 const client={query:async(sql,args)=>{if(sql.includes('wheel_configurations'))stored.push(args);return {rows:sql.includes('RETURNING id')?[{id:'test-id'}]:[]};},release(){}};
 const pool={connect:async()=>client,query:async()=>({rows:[]})},module={exports:{}};
 vm.runInNewContext(fs.readFileSync(require.resolve('../routes/checkout'),'utf8'),{module,exports:module.exports,process,console,require:name=>{
 if(name==='express')return {Router:()=>({post:(p,...h)=>routes[p]=h.at(-1),get(){}})};
 if(name==='../db/pool')return pool;
 if(name==='../lib/security')return {};
 if(name==='../lib/mmi-promos')return require('../lib/mmi-promos');
 if(name==='../lib/preset-pricing')return require('../lib/preset-pricing');
 if(name==='../lib/infiniti-airbag')return require('../lib/infiniti-airbag');
 if(name==='stripe')return ()=>({paymentIntents:{create:async args=>{charged.push(args);return {id:'test-intent',client_secret:'test'};}}});
 throw Error(name);
 }});
 const custom={brand:'BMW',airbagCompat:false,heated:false,laneAssist:false};
 const stock={brand:'BMW',isPreset:true,presetId:'bmw-ready-classic-carbon',readyToShip:false};
 const airbag={productType:'airbag-cover',airbagProductId:'infiniti-g37',brand:'INFINITI',vehicleModel:'G37',vehicleYear:'',airbagMat:'Alcantara',infinitiLogoFinish:'Regular Color',airbagCol:'#111111',airbagStitchColor:'#ffffff',infinitiLogoCol:'#111111'};
 const req={headers:{},body:{cartItems:[custom,stock,airbag].map(config=>({config,price:.01,quantity:1,name:'Test'})),customer:{email:'test@example.com'}}};
 const res={code:200,status(n){this.code=n;return this;},json(v){this.body=v;return this;}};
 await routes['/create-intent'](req,res);assert.equal(res.code,200);assert.equal(res.body.subtotal,'1109.97');assert.equal(charged[0].amount,110997);
 assert.deepEqual(stored.map(args=>args.at(-2)),['549.99','399.99','159.99']);
});
