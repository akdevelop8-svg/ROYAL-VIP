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
    return reply(503, { error: "Server configuration is incomplete." });
  }
  if (!authorization?.startsWith("Bearer ")) {
    return reply(401, { error: "Authentication required." });
  }

  let body: { userId?: string; role?: string };
  try {
    body = await request.json();
  } catch {
    return reply(400, { error: "Invalid JSON body." });
  }

  if (!body.userId || !uuidPattern.test(body.userId)) {
    return reply(400, { error: "A valid target user ID is required." });
  }
  if (body.role !== "customer" && body.role !== "admin") {
    return reply(400, { error: "Role must be customer or admin." });
  }

  const callerClient = createClient(url, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: authorization } },
  });
  const { data: callerData, error: callerError } = await callerClient.auth.getUser();
  if (callerError || !callerData.user) return reply(401, { error: "Session is invalid or expired." });

  const serverClient = createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data: verification, error: verificationError } = await serverClient
    .from("profiles")
    .select("phone_verified_at,account_status")
    .eq("id", callerData.user.id)
    .maybeSingle();
  if (verificationError || !verification?.phone_verified_at || verification.account_status !== "active") {
    return reply(403, { error: "Administrator phone verification is required." });
  }

  const { data: callerRole, error: roleError } = await serverClient
    .from("user_roles")
    .select("role")
    .eq("user_id", callerData.user.id)
    .maybeSingle();

  if (roleError || callerRole?.role !== "admin") {
    return reply(403, { error: "Administrator authorization required." });
  }

  if (body.userId === callerData.user.id && body.role !== "admin") {
    return reply(400, { error: "You cannot remove your own administrator role here." });
  }

  if (body.role === "customer") {
    const { data: target } = await serverClient
      .from("user_roles")
      .select("role")
      .eq("user_id", body.userId)
      .maybeSingle();

    if (target?.role === "admin") {
      const { count, error: countError } = await serverClient
        .from("user_roles")
        .select("user_id", { count: "exact", head: true })
        .eq("role", "admin");
      if (countError) return reply(500, { error: "Could not verify administrator count." });
      if ((count ?? 0) <= 1) {
        return reply(409, { error: "At least one administrator must remain." });
      }
    }
  }

  const { error } = await serverClient.rpc("set_user_role", {
    p_user_id: body.userId,
    p_role: body.role,
    p_actor_user_id: callerData.user.id,
  });
  if (error) return reply(400, { error: "Unable to update the user's role." });

  return reply(200, { ok: true, userId: body.userId, role: body.role });
});
