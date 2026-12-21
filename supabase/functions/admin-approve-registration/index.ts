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

  if (!url || !anonKey || !serviceKey) {
    return reply(503, { error: "Registration approval service is not configured." });
  }
  if (!authorization?.startsWith("Bearer ")) {
    return reply(401, { error: "Authentication required." });
  }

  let body: { customerId?: string; reason?: string };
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
  if (callerError || !callerData.user) {
    return reply(401, { error: "Session is invalid or expired." });
  }

  const server = createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data: callerProfile, error: callerProfileError } = await server
    .from("profiles")
    .select("account_status")
    .eq("id", callerData.user.id)
    .maybeSingle();
  if (callerProfileError || callerProfile?.account_status !== "active") {
    return reply(403, { error: "An active administrator account is required." });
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
    .select("id,phone_e164,account_status")
    .eq("id", body.customerId)
    .maybeSingle();
  if (customerError || !customer?.phone_e164) {
    return reply(404, { error: "Customer account was not found." });
  }
  if (customer.account_status !== "pending") {
    return reply(409, { error: "This registration is not awaiting approval." });
  }

  const { data: customerRole, error: customerRoleError } = await server
    .from("user_roles")
    .select("role")
    .eq("user_id", customer.id)
    .maybeSingle();
  if (customerRoleError || customerRole?.role !== "customer") {
    return reply(400, { error: "Only customer registrations can be approved." });
  }

  const { data: authRecord, error: authRecordError } = await server.auth.admin.getUserById(customer.id);
  if (
    authRecordError ||
    !authRecord.user?.email ||
    !authRecord.user.email.endsWith("@accounts.royal.invalid")
  ) {
    return reply(400, { error: "This account does not use the ROYAL phone/password registration flow." });
  }

  // This internal email is a technical Supabase Auth identity, not a verified contact email.
  // Approval enables password sign-in but deliberately leaves phone_verified_at and app_metadata unchanged.
  const { error: confirmError } = await server.auth.admin.updateUserById(customer.id, {
    email_confirm: true,
  });
  if (confirmError) {
    return reply(500, { error: "Unable to activate sign-in for this account. Try again." });
  }

  const reason = (body.reason || "Administrator approved the registration.").trim().slice(0, 500);
  const { error: approveError } = await server.rpc("admin_approve_customer_registration", {
    p_actor_user_id: callerData.user.id,
    p_customer_user_id: customer.id,
    p_reason: reason,
  });
  if (approveError) {
    return reply(409, { error: "Sign-in confirmation was saved, but account approval did not finish. Retry the approval." });
  }

  return reply(200, {
    approved: true,
    customerId: customer.id,
    accountStatus: "active",
    phoneVerified: false,
  });
});
