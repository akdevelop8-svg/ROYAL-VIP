import { createClient } from "npm:@supabase/supabase-js@2";
const corsHeaders={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization, apikey, x-client-info, content-type","Access-Control-Allow-Methods":"POST, OPTIONS","Content-Type":"application/json"};
const reply=(status:number,body:Record<string,unknown>)=>new Response(JSON.stringify(body),{status,headers:corsHeaders});
Deno.serve(async(request:Request)=>{
  if(request.method==="OPTIONS") return new Response("ok",{headers:corsHeaders});
  if(request.method!=="POST") return reply(405,{error:"Method not allowed."});
  const url=Deno.env.get("SUPABASE_URL"),anon=Deno.env.get("SUPABASE_ANON_KEY"),service=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY"),authorization=request.headers.get("Authorization");
  if(!url||!anon||!service) return reply(503,{error:"Admin review service is not configured."});
  if(!authorization?.startsWith("Bearer ")) return reply(401,{error:"Authentication required."});
  let body:{requestId?:string;decision?:string;reason?:string};
  try{body=await request.json();}catch{return reply(400,{error:"Invalid request."});}
  if(!body.requestId||!["approved","rejected"].includes(body.decision||"")) return reply(400,{error:"Invalid review decision."});
  const userClient=createClient(url,anon,{auth:{persistSession:false,autoRefreshToken:false},global:{headers:{Authorization:authorization}}});
  const {data:userData,error:userError}=await userClient.auth.getUser();
  if(userError||!userData.user) return reply(401,{error:"Session is invalid or expired."});
  const server=createClient(url,service,{auth:{persistSession:false,autoRefreshToken:false}});
  const {data:verification,error:verificationError}=await server.from("profiles").select("phone_verified_at,account_status").eq("id",userData.user.id).maybeSingle();
  if(verificationError||!verification?.phone_verified_at||verification.account_status!=="active") return reply(403,{error:"Administrator phone verification is required."});
  const {data,error}=await server.rpc("review_demo_request",{p_actor_user_id:userData.user.id,p_request_id:body.requestId,p_decision:body.decision,p_reason:(body.reason||"").slice(0,500)});
  if(error) return reply(error.message.includes("Administrator")?403:400,{error:error.message.includes("Administrator")?"Administrator authorization required.":error.message.includes("already been reviewed")?"This request has already been reviewed.":"Unable to review this demo request."});
  return reply(200,{demoOnly:true,request:Array.isArray(data)?data[0]:data});
});