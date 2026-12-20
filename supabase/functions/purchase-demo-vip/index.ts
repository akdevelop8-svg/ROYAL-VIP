import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, x-client-info, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json",
};

function json(status: number, body: Record<string, unknown>) {
  return new Response(JSON.stringify(body), {
    status,
    headers: corsHeaders,
  });
}

const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

Deno.serve(async (request: Request) => {
  if (request.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  if (request.method !== "POST") {
    return json(405, { error: "Method not allowed." });
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const authorization = request.headers.get("Authorization");

  if (!supabaseUrl || !anonKey || !serviceRoleKey) {
    return json(503, { error: "Server configuration is incomplete." });
  }

  if (!authorization?.startsWith("Bearer ")) {
    return json(401, { error: "Authentication required." });
  }

  let body: { planId?: string; idempotencyKey?: string };
  try {
    body = await request.json();
  } catch {
    return json(400, { error: "Invalid JSON body." });
  }

  if (!body.planId || !uuidPattern.test(body.planId)) {
    return json(400, { error: "A valid demo plan ID is required." });
  }

  if (!body.idempotencyKey || !uuidPattern.test(body.idempotencyKey)) {
    return json(400, { error: "A valid idempotency key is required." });
  }

  const userClient = createClient(supabaseUrl, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: authorization } },
  });

  const { data: userData, error: userError } = await userClient.auth.getUser();
  if (userError || !userData.user) {
    return json(401, { error: "Session is invalid or expired." });
  }

  const serverClient = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data: verification, error: verificationError } = await serverClient
    .from("profiles")
    .select("phone_verified_at,account_status")
    .eq("id", userData.user.id)
    .maybeSingle();
  if (verificationError || !verification?.phone_verified_at || verification.account_status !== "active") {
    return json(403, { error: "Phone verification is pending or this account is restricted." });
  }

  const { data, error } = await serverClient.rpc("purchase_demo_vip_plan", {
    p_user_id: userData.user.id,
    p_plan_id: body.planId,
    p_idempotency_key: body.idempotencyKey,
  });

  if (error) {
    const message = error.message.includes("Insufficient demo credits")
      ? "Not enough demo credits."
      : error.message.includes("not found or inactive")
        ? "This demo plan is unavailable."
        : "Unable to complete the demo purchase.";
    return json(400, { error: message });
  }

  return json(200, {
    demoOnly: true,
    notice: "DEMO ONLY: credits have no cash value and cannot be withdrawn or exchanged.",
    purchase: Array.isArray(data) ? data[0] : data,
  });
});
