import { createHmac } from 'node:crypto';
const origin='https://www.amovacinas.com.br';
const groups={central:['eusebio','fortaleza-meireles','fortaleza-iguatemi','salvador','nacional'],barra:['riodejaneirobarra']};
const deployment=/^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/;
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const refPattern=/^AMO-[0-9A-F]{16}$/;
const validText=(v,max)=>typeof v==='string' && v.length<=max && /^\p{L}[\p{L}\p{M} .’'\u002d]+$/u.test(v);
const clean=v=>typeof v==='string'?v.trim().replace(/\s+/g,' ').normalize('NFC'):'';
const safeLabel=v=>typeof v==='string' && /^[\p{L}\p{N}_][\p{L}\p{M}\p{N} _.,:/|()[\]{}-]{0,99}$/u.test(v) && !/\d{10,}/.test(v)?v:'';
const sign=(m,key)=>createHmac('sha256',key).update(m,'utf8').digest('hex');
async function body(req) {
  let b=req.body;
  if(b==null){const parts=[];let size=0;for await(const chunk of req){const p=Buffer.from(chunk);size+=p.length;if(size>4096)throw Error('body');parts.push(p);}b=Buffer.concat(parts);}
  if(Buffer.isBuffer(b))b=b.toString('utf8');
  if(typeof b!=='string')b=JSON.stringify(b);
  if(Buffer.byteLength(b)>4096)throw Error('body');
  return JSON.parse(b);
}
export function handler(group){
  return async function receive(req,res){
    const finish=(status,ref)=>{
      res.statusCode=status;
      res.setHeader('Cache-Control','no-store');
      res.setHeader('Content-Type','application/json; charset=utf-8');
      res.setHeader('X-Content-Type-Options','nosniff');
      res.end(JSON.stringify(status===200?{ok:true,ref}:{ok:false}));
    };
    if(req.method!=='POST')return finish(405);
    if(req.headers.origin!==origin)return finish(403);
    if(!/^application\/json(?:\s*;|$)/i.test(req.headers['content-type']||''))return finish(415);
    if(+req.headers['content-length']>4096)return finish(413);
    const prefix='AMO_'+group.toUpperCase();
    const url=process.env[prefix+'_SCRIPT_URL']||'',secret=process.env[prefix+'_TOKEN']||'';
    if(!deployment.test(url)||secret.length<32)return finish(503);
    let x;try{x=await body(req);}catch{return finish(400);}
    if(!x||!groups[group].includes(x.slug))return finish(422);
    let payload;
    if(x.action==='whatsapp_click'){
      if(!refPattern.test(x.ref))return finish(422);
      payload={action:'whatsapp_click',at:Date.now(),ref:x.ref,slug:x.slug};
    }else{
      if(x.action && x.action!=='save')return finish(422);
      const name=clean(x.name),city=x.slug==='nacional'?clean(x.city):'';
      if(x.policy!==true||x.site!==''||!uuid.test(x.id)||!validText(name,90)||
        typeof x.phone!=='string'||!/^[1-9]\d{9,10}$/.test(x.phone)||typeof x.measure!=='boolean'||(x.slug==='nacional'&&!validText(city,60)))return finish(422);
      const labels=['utm_source','utm_medium','utm_campaign','utm_content'].map(k=>x.measure?safeLabel(x.utm?.[k]):'');
      const ref='AMO-'+sign(JSON.stringify(['lead-v10',x.slug,x.id,name,x.phone,city]),secret).slice(0,16).toUpperCase();
      payload={action:'save',at:Date.now(),ref,slug:x.slug,name,phone:x.phone,city,measure:x.measure,labels};
    }
    const message=JSON.stringify(payload);
    try{
      const r=await fetch(url,{method:'POST',redirect:'follow',signal:AbortSignal.timeout(9000),headers:{'Content-Type':'application/json'},body:JSON.stringify({message,mac:sign(message,secret)})});
      const a=r.ok?await r.json():null;
      return a?.ok===true&&a.ref===payload.ref?finish(200,a.ref):finish(502);
    }catch{return finish(503);}
  };
}
