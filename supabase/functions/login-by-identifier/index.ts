import { createClient } from "npm:@supabase/supabase-js@2";
const corsHeaders={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization, apikey, x-client-info, content-type","Access-Control-Allow-Methods":"POST, OPTIONS","Content-Type":"application/json"};
const reply=(status:number,body:Record<string,unknown>)=>new Response(JSON.stringify(body),{status,headers:corsHeaders});
Deno.serve(async(request:Request)=>{
  if(request.method==="OPTIONS") return new Response("ok",{headers:corsHeaders});
  if(request.method!=="POST") return reply(405,{error:"Method not allowed."});
  const url=Deno.env.get("SUPABASE_URL"),anon=Deno.env.get("SUPABASE_ANON_KEY"),service=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if(!url||!anon||!service) return reply(503,{error:"Authentication service is not configured."});
  let body:{identifier?:string;password?:string};
  try{body=await request.json();}catch{return reply(400,{error:"Invalid request."});}
  const identifier=(body.identifier||"").trim();
  if(!identifier||!body.password) return reply(400,{error:"Enter your phone number or admin username and password."});
  const admin=createClient(url,service,{auth:{persistSession:false,autoRefreshToken:false}});
  let phone:string;
  if(/^[+\d()\s-]+$/.test(identifier)){
    const digits=identifier.replace(/\D/g,"");
    if(digits.length<9||digits.length>13) return reply(400,{error:"Enter a valid phone number."});
    phone=identifier.startsWith("+")?"+"+digits:digits.startsWith("251")?"+"+digits:"+251"+digits.replace(/^0/,"");
  }else{
    const {data:profile,error}=await admin.from("profiles").select("id,phone_e164,account_status").ilike("username",identifier).maybeSingle();
    if(error||!profile?.phone_e164) return reply(401,{error:"Invalid credentials."});
    const {data:role}=await admin.from("user_roles").select("role").eq("user_id",profile.id).maybeSingle();
    if(role?.role!=="admin") return reply(401,{error:"Invalid credentials."});
    if(profile.account_status==="restricted") return reply(403,{error:"This demo account is restricted."});
    phone=profile.phone_e164;
  }
  const auth=createClient(url,anon,{auth:{persistSession:false,autoRefreshToken:false}});
  const {data,error}=await auth.auth.signInWithPassword({phone,password:body.password});
  if(error||!data.session||!data.user) return reply(401,{error:"Invalid phone number or password."});
  const {data:profile,error:profileError}=await admin.from("profiles").select("id,display_name,phone_e164,username,invitation_code,referred_by_code,account_status,created_at").eq("id",data.user.id).single();
  if(profileError||!profile) return reply(500,{error:"Account profile is not available."});
  if(profile.account_status==="restricted"){await auth.auth.signOut();return reply(403,{error:"This demo account is restricted."});}
  const {data:role}=await admin.from("user_roles").select("role").eq("user_id",data.user.id).maybeSingle();
  return reply(200,{session:data.session,user:{id:profile.id,displayName:profile.display_name,phone:profile.phone_e164,username:profile.username,invitationCode:profile.invitation_code,referredByCode:profile.referred_by_code,accountStatus:profile.account_status,createdAt:profile.created_at,role:role?.role==="admin"?"admin":"customer"}});
});