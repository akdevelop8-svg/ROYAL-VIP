import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, x-client-info, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json",
};

function reply(status: number, body: Record<string, unknown>) {
  return new Response(JSON.stringify(body), { status, headers: corsHeaders });
}

Deno.serve(async (request: Request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (request.method !== "POST") return reply(405, { error: "Method not allowed." });

  const url = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !anonKey || !serviceKey) {
    return reply(503, { error: "Authentication service is not configured." });
  }

  let body: { username?: string; password?: string };
  try {
    body = await request.json();
  } catch {
    return reply(400, { error: "Invalid request." });
  }

  const username = (body.username || "").normalize("NFKC").trim().replace(/\s+/g, " ").toLowerCase();
  if (
    username.length < 3 ||
    username.length > 40 ||
    !/^[\p{L}\p{N}][\p{L}\p{N} ._-]*$/u.test(username) ||
    !body.password
  ) {
    return reply(400, { error: "Enter a valid username and password." });
  }

  const admin = createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: profile, error: profileError } = await admin
    .from("profiles")
    .select("id,display_name,username,invitation_code,referred_by_code,account_status,created_at")
    .eq("username", username)
    .maybeSingle();

  if (profileError || !profile) return reply(401, { error: "Invalid username or password." });
  if (profile.account_status !== "active") {
    return reply(403, { error: "This account is restricted." });
  }

  const { data: authRecord, error: authRecordError } = await admin.auth.admin.getUserById(profile.id);
  const authUser = authRecord?.user;
  if (
    authRecordError ||
    !authUser?.email ||
    !authUser.email.endsWith("@accounts.royal.invalid") ||
    !authUser.email_confirmed_at
  ) {
    return reply(401, { error: "Invalid username or password." });
  }

  const auth = createClient(url, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data, error } = await auth.auth.signInWithPassword({
    email: authUser.email,
    password: body.password,
  });

  if (error || !data.session || !data.user) {
    return reply(401, { error: "Invalid username or password." });
  }

  const { data: role, error: roleError } = await admin
    .from("user_roles")
    .select("role")
    .eq("user_id", profile.id)
    .maybeSingle();

  if (roleError || !role) {
    await auth.auth.signOut();
    return reply(500, { error: "Account permissions could not be loaded." });
  }

  return reply(200, {
    session: data.session,
    user: {
      id: profile.id,
      displayName: profile.display_name,
      username: profile.username,
      invitationCode: profile.invitation_code,
      referredByCode: profile.referred_by_code,
      accountStatus: profile.account_status,
      createdAt: profile.created_at,
      role: role.role === "admin" ? "admin" : "customer",
    },
  });
});
