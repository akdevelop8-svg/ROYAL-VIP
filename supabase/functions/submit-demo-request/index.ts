import { createClient } from "npm:@supabase/supabase-js@2";
const corsHeaders={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization, apikey, x-client-info, content-type","Access-Control-Allow-Methods":"POST, OPTIONS","Content-Type":"application/json"};
const reply=(status:number,body:Record<string,unknown>)=>new Response(JSON.stringify(body),{status,headers:corsHeaders});
Deno.serve(async(request:Request)=>{
  if(request.method==="OPTIONS") return new Response("ok",{headers:corsHeaders});
  if(request.method!=="POST") return reply(405,{error:"Method not allowed."});
  const url=Deno.env.get("SUPABASE_URL"),anon=Deno.env.get("SUPABASE_ANON_KEY"),service=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY"),authorization=request.headers.get("Authorization");
  if(!url||!anon||!service) return reply(503,{error:"Demo request service is not configured."});
  if(!authorization?.startsWith("Bearer ")) return reply(401,{error:"Authentication required."});
  let body:{requestType?:string;amount?:number;referenceNote?:string};
  try{body=await request.json();}catch{return reply(400,{error:"Invalid request."});}
  const amount=Number(body.amount);
  if(!Number.isSafeInteger(amount)||amount<0) return reply(400,{error:"Enter a valid whole-number demo amount."});
  if(body.requestType!=="deposit"&&body.requestType!=="withdrawal") return reply(400,{error:"Unsupported demo request."});
  if(body.requestType==="deposit"&&amount<800) return reply(400,{error:"Minimum demo request is 800 credits."});
  if(body.requestType==="withdrawal"&&amount<140) return reply(400,{error:"Minimum demo request is 140 credits."});
  const userClient=createClient(url,anon,{auth:{persistSession:false,autoRefreshToken:false},global:{headers:{Authorization:authorization}}});
  const {data:userData,error:userError}=await userClient.auth.getUser();
  if(userError||!userData.user) return reply(401,{error:"Session is invalid or expired."});
  const server=createClient(url,service,{auth:{persistSession:false,autoRefreshToken:false}});
  const {data:verification,error:verificationError}=await server.from("profiles").select("phone_verified_at,account_status").eq("id",userData.user.id).maybeSingle();
  if(verificationError||!verification?.phone_verified_at||verification.account_status!=="active") return reply(403,{error:"Phone verification is pending or this account is restricted."});
  const {data,error}=await server.rpc("create_demo_request",{p_user_id:userData.user.id,p_request_type:body.requestType,p_demo_credit_amount:amount,p_reference_note:(body.referenceNote||"").slice(0,160)});
  if(error) return reply(400,{error:error.message.includes("pending")?"A request of this type is already pending.":error.message.includes("Insufficient")?"Insufficient demo credits.":"Unable to submit this demo request."});
  return reply(200,{demoOnly:true,request:Array.isArray(data)?data[0]:data});
});