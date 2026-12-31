// Free photo reader for Game Scores. Runs in your own Cloudflare account.
// The app sends one photo and the instructions. A free Cloudflare AI model lists the pieces. Nothing is stored here.
// The first model is cheap. The second one steps in if the first fails.
const MODELS=[
 ['@cf/google/gemma-4-26b-a4b-it',{chat_template_kwargs:{enable_thinking:false}}],
 ['@cf/qwen/qwen3.8-27b',{reasoning_effort:'low'}]
];
const hash=async t=>new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(t)));
const same=async(a,b)=>{const[x,y]=await Promise.all([hash(a),hash(b)]);let d=0;x.forEach((v,i)=>d|=v^y[i]);return!d};
// Find the JSON list in the model's answer.
export function list(text){const t=String(text??''),i=t.search(/\{\s*"(tokens|cards|unclear)"/);if(i<0)return null;
 try{const d=JSON.parse(t.slice(i,t.lastIndexOf('}')+1));return Array.isArray(d.tokens)||Array.isArray(d.cards)?d:null}catch{return null}}
// Cloudflare puts its own error number at the start of the message, such as "3036: ...".
const daily=e=>/\b(3036|4006)\b|daily free allocation/i.test(String(e?.message??e));
export default{async fetch(req,env){
 const head={'Access-Control-Allow-Origin':env.APP_ORIGIN,'Vary':'Origin','Cache-Control':'no-store'};
 const say=(status,body)=>Response.json(body,{status,headers:head});
 if(req.method==='OPTIONS')return new Response(null,{status:204,headers:{...head,'Access-Control-Allow-Methods':'POST','Access-Control-Allow-Headers':'authorization, content-type','Access-Control-Max-Age':'86400'}});
 if(req.method==='GET')return new Response(`Your photo reader is running. ${(env.PASSCODE||'').length<8?'It has no passcode yet, or one under 8 characters. Add PASSCODE as a secret in this Worker\'s settings.':'Copy the address of this page into Game Scores, Settings.'}`,{headers:{'Content-Type':'text/plain; charset=utf-8'}});
 if(req.method!=='POST')return say(405,{error:'bad_request'});
 const pass=(env.PASSCODE||'').trim();
 if(pass.length<8)return say(503,{error:'no_passcode'});
 if(!await same(req.headers.get('Authorization')||'','Bearer '+encodeURIComponent(pass)))return say(401,{error:'bad_passcode'});
 if(+req.headers.get('Content-Length')>4e6)return say(413,{error:'bad_request'});
 let d;try{d=await req.json()}catch{return say(400,{error:'bad_request'})}
 if(d?.check)return say(200,{ok:true});
 if(typeof d?.ask!=='string'||d.ask.length>6000||typeof d.photo!=='string'||d.photo.length>4e6||!/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(d.photo))return say(400,{error:'bad_request'});
 let unclear=false;
 for(const[model,extra]of MODELS){
  try{
   const r=await env.AI.run(model,{messages:[{role:'user',content:[{type:'text',text:d.ask},{type:'image_url',image_url:{url:d.photo}}]}],max_completion_tokens:4000,temperature:0,...extra});
   const found=list(r?.choices?.[0]?.message?.content??r?.response);
   if(found)return say(200,{list:found});
   unclear=true;console.log(model,'gave no list');
  }catch(e){console.log(model,String(e?.message??e));if(daily(e))return say(429,{error:'daily_limit'})}
 }
 return say(502,{error:unclear?'no_list':'busy'});
}};
