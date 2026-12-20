import { createClient } from "npm:@supabase/supabase-js@2";
const corsHeaders={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization, apikey, x-client-info, content-type","Access-Control-Allow-Methods":"POST, OPTIONS","Content-Type":"application/json"};
const reply=(status:number,body:Record<string,unknown>)=>new Response(JSON.stringify(body),{status,headers:corsHeaders});
Deno.serve(async(request:Request)=>{
  if(request.method==="OPTIONS") return new Response("ok",{headers:corsHeaders});
  if(request.method!=="POST") return reply(405,{error:"Method not allowed."});
  const url=Deno.env.get("SUPABASE_URL"),anon=Deno.env.get("SUPABASE_ANON_KEY"),service=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY"),authorization=request.headers.get("Authorization");
  if(!url||!anon||!service) return reply(503,{error:"Demo claim service is not configured."});
  if(!authorization?.startsWith("Bearer ")) return reply(401,{error:"Authentication required."});
  let body:{claimType?:string;purchaseId?:string;idempotencyKey?:string};
  try{body=await request.json();}catch{return reply(400,{error:"Invalid request."});}
  const userClient=createClient(url,anon,{auth:{persistSession:false,autoRefreshToken:false},global:{headers:{Authorization:authorization}}});
  const {data:userData,error:userError}=await userClient.auth.getUser();
  if(userError||!userData.user) return reply(401,{error:"Session is invalid or expired."});
  const server=createClient(url,service,{auth:{persistSession:false,autoRefreshToken:false}});
  const {data:verification,error:verificationError}=await server.from("profiles").select("phone_verified_at,account_status").eq("id",userData.user.id).maybeSingle();
  if(verificationError||!verification?.phone_verified_at||verification.account_status!=="active") return reply(403,{error:"Phone verification is pending or this account is restricted."});
  const key=body.idempotencyKey||crypto.randomUUID();
  let rpc:string,args:Record<string,unknown>;
  if(body.claimType==="vip_daily"&&body.purchaseId){rpc="claim_demo_vip_daily";args={p_user_id:userData.user.id,p_purchase_id:body.purchaseId,p_idempotency_key:key};}
  else if(body.claimType==="welfare_5d"||body.claimType==="welfare_7d"){rpc="claim_demo_welfare";args={p_user_id:userData.user.id,p_rule_code:body.claimType,p_idempotency_key:key};}
  else return reply(400,{error:"Unsupported demo claim."});
  const {data,error}=await server.rpc(rpc,args);
  if(error) return reply(400,{error:error.message.includes("not yet eligible")?"This welfare check-in is not yet eligible.":error.message.includes("already claimed")?"This check-in was already claimed.":error.message.includes("once every")?"This VIP claim is not ready yet.":error.message.includes("expired")?"This demo VIP plan has expired.":"Unable to complete the demo claim."});
  return reply(200,{demoOnly:true,notice:"DEMO ONLY: no cash value or withdrawal is available.",claim:Array.isArray(data)?data[0]:data});
});