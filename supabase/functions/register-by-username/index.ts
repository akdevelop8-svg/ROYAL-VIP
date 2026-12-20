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

async function sha256Hex(value: string): Promise<string> {
  const bytes = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

Deno.serve(async (request: Request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (request.method !== "POST") return reply(405, { error: "Method not allowed." });

  const url = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !serviceKey) return reply(503, { error: "Registration service is not configured." });

  let body: {
    nameOrUsername?: string;
    password?: string;
    confirmPassword?: string;
    invitationCode?: string;
  };
  try {
    body = await request.json();
  } catch {
    return reply(400, { error: "Invalid request." });
  }

  const displayName = (body.nameOrUsername || "").normalize("NFKC").trim().replace(/\s+/g, " ");
  const username = displayName.toLowerCase();
  const password = body.password || "";
  const confirmPassword = body.confirmPassword || "";
  const invitationCode = (body.invitationCode || "").trim();

  if (
    displayName.length < 3 ||
    displayName.length > 40 ||
    !/^[\p{L}\p{N}][\p{L}\p{N} ._-]*$/u.test(displayName)
  ) {
    return reply(400, {
      error: "Name or username must be 3 to 40 characters and use letters, numbers, spaces, dots, underscores, or hyphens.",
    });
  }
  if (password.length < 8 || password.length > 72) {
    return reply(400, { error: "Password must be 8 to 72 characters." });
  }
  if (password !== confirmPassword) {
    return reply(400, { error: "Passwords do not match." });
  }
  if (!/^[0-9]{4,10}$/.test(invitationCode)) {
    return reply(400, { error: "Invitation code must contain 4 to 10 digits." });
  }

  const server = createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const ipAddress =
    request.headers.get("cf-connecting-ip") ||
    request.headers.get("x-real-ip") ||
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    "unknown";
  const ipHash = await sha256Hex(ipAddress);
  const { data: allowed, error: rateLimitError } = await server.rpc(
    "allow_royal_phone_signup",
    { p_ip_hash: ipHash },
  );
  if (rateLimitError) {
    return reply(503, { error: "Registration is temporarily unavailable. Try again later." });
  }
  if (allowed !== true) {
    return reply(429, { error: "Too many registration attempts. Try again in about one hour." });
  }

  const { data: duplicate, error: duplicateError } = await server
    .from("profiles")
    .select("id")
    .eq("username", username)
    .maybeSingle();
  if (duplicateError) return reply(503, { error: "Registration is temporarily unavailable." });
  if (duplicate) return reply(409, { error: "This username is already taken. Please choose another one." });

  if (invitationCode !== "100000") {
    const { data: inviter, error: inviterError } = await server
      .from("profiles")
      .select("id")
      .eq("invitation_code", invitationCode)
      .maybeSingle();
    if (inviterError) return reply(503, { error: "Registration is temporarily unavailable." });
    if (!inviter) return reply(400, { error: "Invitation code was not found or is invalid." });
  }

  const usernameHash = await sha256Hex(username);
  const internalEmail = "royal-user-" + usernameHash + "@accounts.royal.invalid";
  const { data: created, error: createError } = await server.auth.admin.createUser({
    email: internalEmail,
    password,
    email_confirm: true,
    user_metadata: {
      display_name: displayName,
      username,
      invitation_code: invitationCode,
    },
  });

  if (createError || !created.user) {
    const message = createError?.message || "";
    if (/already|duplicate|unique/i.test(message)) {
      return reply(409, { error: "This username is already taken. Please choose another one." });
    }
    if (/invitation code/i.test(message)) {
      return reply(400, { error: "Invitation code was not found or is invalid." });
    }
    return reply(400, { error: "Unable to create this account. Please check the details and try again." });
  }

  const { data: profile, error: profileError } = await server
    .from("profiles")
    .select("id,display_name,username,invitation_code,referred_by_code,account_status,created_at")
    .eq("id", created.user.id)
    .single();

  if (profileError || !profile) {
    await server.auth.admin.deleteUser(created.user.id);
    return reply(500, { error: "The account profile could not be created. Please try again." });
  }

  return reply(201, {
    message: "Account created. You can now log in with your username and password.",
    user: {
      id: profile.id,
      displayName: profile.display_name,
      username: profile.username,
      invitationCode: profile.invitation_code,
      referredByCode: profile.referred_by_code,
      accountStatus: profile.account_status,
      createdAt: profile.created_at,
      role: "customer",
    },
  });
});
