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

const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

Deno.serve(async (request: Request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (request.method !== "POST") return reply(405, { error: "Method not allowed." });

  const url = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const authorization = request.headers.get("Authorization");
  if (!url || !anonKey || !serviceKey) return reply(503, { error: "Phone verification service is not configured." });
  if (!authorization?.startsWith("Bearer ")) return reply(401, { error: "Authentication required." });

  let body: { customerId?: string };
  try {
    body = await request.json();
  } catch {
    return reply(400, { error: "Invalid request." });
  }
  if (!body.customerId || !uuidPattern.test(body.customerId)) {
    return reply(400, { error: "A valid customer ID is required." });
  }

  const callerClient = createClient(url, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: authorization } },
  });
  const { data: callerData, error: callerError } = await callerClient.auth.getUser();
  if (callerError || !callerData.user) return reply(401, { error: "Session is invalid or expired." });

  const server = createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data: callerProfile, error: callerProfileError } = await server
    .from("profiles")
    .select("phone_verified_at,account_status")
    .eq("id", callerData.user.id)
    .maybeSingle();
  if (callerProfileError || !callerProfile?.phone_verified_at || callerProfile.account_status !== "active") {
    return reply(403, { error: "Administrator phone verification is required." });
  }

  const { data: callerRole, error: callerRoleError } = await server
    .from("user_roles")
    .select("role")
    .eq("user_id", callerData.user.id)
    .maybeSingle();
  if (callerRoleError || callerRole?.role !== "admin") {
    return reply(403, { error: "Administrator authorization required." });
  }

  const { data: customer, error: customerError } = await server
    .from("profiles")
    .select("id,phone_e164,phone_verified_at,account_status")
    .eq("id", body.customerId)
    .maybeSingle();
  if (customerError || !customer?.phone_e164 || customer.account_status !== "active") {
    return reply(404, { error: "Active customer account was not found." });
  }
  if (customer.phone_verified_at) {
    return reply(200, { ok: true, alreadyVerified: true, customerId: customer.id });
  }

  const { data: customerRole, error: customerRoleError } = await server
    .from("user_roles")
    .select("role")
    .eq("user_id", customer.id)
    .maybeSingle();
  if (customerRoleError || customerRole?.role !== "customer") {
    return reply(400, { error: "Only customer accounts can be verified here." });
  }

  const { data: authRecord, error: authRecordError } = await server.auth.admin.getUserById(customer.id);
  if (authRecordError || !authRecord.user?.email ||
      !authRecord.user.email.endsWith("@accounts.royal.invalid")) {
    return reply(400, { error: "This account does not use the manual phone verification flow." });
  }

  const appMetadata = authRecord.user.app_metadata || {};
  const { error: confirmError } = await server.auth.admin.updateUserById(customer.id, {
    email_confirm: true,
    app_metadata: { ...appMetadata, royal_phone_verified: true },
  });
  if (confirmError) return reply(500, { error: "Unable to complete account verification. Try again." });

  const verifiedAt = new Date().toISOString();
  const { data: updated, error: updateError } = await server
    .from("profiles")
    .update({ phone_verified_at: verifiedAt })
    .eq("id", customer.id)
    .is("phone_verified_at", null)
    .select("id")
    .maybeSingle();

  if (updateError || !updated) {
    return reply(500, { error: "Auth confirmation was saved, but the profile verification needs a retry." });
  }

  const { error: auditError } = await server.from("admin_audit_logs").insert({
    actor_user_id: callerData.user.id,
    action: "phone_verified_by_call",
    target_type: "customer",
    target_id: customer.id,
    metadata: {
      decision: "verified",
      reason: "Administrator confirmed the phone number by direct call.",
      verified_phone: customer.phone_e164,
    },
  });
  if (auditError) return reply(500, { error: "Phone was verified, but the audit entry could not be saved." });

  return reply(200, {
    ok: true,
    customerId: customer.id,
    phoneVerifiedAt: verifiedAt,
  });
});
