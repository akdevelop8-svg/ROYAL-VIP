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

function normalizeEthiopianPhone(raw: string): string | null {
  const digits = raw.replace(/\D/g, "");
  if (/^[79]\d{8}$/.test(digits)) return "+251" + digits;
  if (/^0[79]\d{8}$/.test(digits)) return "+251" + digits.slice(1);
  if (/^251[79]\d{8}$/.test(digits)) return "+" + digits;
  if (/^2510[79]\d{8}$/.test(digits)) return "+251" + digits.slice(4);
  return null;
}

Deno.serve(async (request: Request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (request.method !== "POST") return reply(405, { error: "Method not allowed." });

  const url = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !anonKey || !serviceKey) return reply(503, { error: "Authentication service is not configured." });

  let body: { identifier?: string; password?: string };
  try {
    body = await request.json();
  } catch {
    return reply(400, { error: "Invalid request." });
  }

  const phone = normalizeEthiopianPhone((body.identifier || "").trim());
  if (!phone || !body.password) {
    return reply(400, { error: "Enter your phone number and password." });
  }

  const admin = createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: profile, error: profileError } = await admin
    .from("profiles")
    .select("id,display_name,phone_e164,username,invitation_code,referred_by_code,account_status,created_at,phone_verified_at")
    .eq("phone_e164", phone)
    .maybeSingle();

  if (profileError || !profile) return reply(401, { error: "Invalid phone number or password." });
  if (!profile.phone_verified_at) {
    return reply(403, { error: "Phone verification is pending. Please wait for a call before signing in." });
  }
  if (profile.account_status !== "active") {
    return reply(403, { error: "This account is restricted." });
  }

  const { data: authRecord, error: authRecordError } = await admin.auth.admin.getUserById(profile.id);
  const authUser = authRecord?.user;
  if (
    authRecordError ||
    !authUser?.email ||
    !authUser.email.endsWith("@accounts.royal.invalid") ||
    authUser.app_metadata?.royal_phone_verified !== true ||
    !authUser.email_confirmed_at
  ) {
    return reply(403, { error: "Phone verification is pending. Please wait for a call before signing in." });
  }

  const auth = createClient(url, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data, error } = await auth.auth.signInWithPassword({
    email: authUser.email,
    password: body.password,
  });

  if (error || !data.session || !data.user) {
    return reply(401, { error: "Invalid phone number or password." });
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
      phone: profile.phone_e164,
      username: profile.username,
      invitationCode: profile.invitation_code,
      referredByCode: profile.referred_by_code,
      accountStatus: profile.account_status,
      createdAt: profile.created_at,
      phoneVerifiedAt: profile.phone_verified_at,
      role: role.role === "admin" ? "admin" : "customer",
    },
  });
});
