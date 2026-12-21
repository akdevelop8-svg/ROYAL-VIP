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

  let body: { phoneNumber?: string; password?: string; invitationCode?: string };
  try {
    body = await request.json();
  } catch {
    return reply(400, { error: "Invalid request." });
  }

  const phone = normalizeEthiopianPhone((body.phoneNumber || "").trim());
  const password = body.password || "";
  const invitationCode = (body.invitationCode || "").trim();

  if (!phone) return reply(400, { error: "Enter a valid Ethiopian mobile number." });
  if (password.length < 8 || password.length > 72) {
    return reply(400, { error: "Password must be at least 8 characters." });
  }
  if (!/^[0-9]{4,10}$/.test(invitationCode)) {
    return reply(400, { error: "Invitation code must contain 4 to 10 digits." });
  }

  const server = createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const ipAddress =
    request.headers.get("cf-connecting-ip") ||
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    "unknown";
  const ipHash = await sha256Hex(ipAddress);
  const { data: allowed, error: rateLimitError } = await server.rpc(
    "allow_royal_phone_signup",
    { p_ip_hash: ipHash },
  );
  if (rateLimitError) return reply(503, { error: "Registration is temporarily unavailable. Try again later." });
  if (allowed !== true) return reply(429, { error: "Too many registration attempts. Try again in about one hour." });

  const { data: duplicate, error: duplicateError } = await server
    .from("profiles")
    .select("id")
    .eq("phone_e164", phone)
    .maybeSingle();
  if (duplicateError) return reply(503, { error: "Registration is temporarily unavailable." });
  if (duplicate) return reply(409, { error: "This phone number is already registered. Please enter a different phone number." });

  const digits = phone.replace(/\D/g, "");
  const internalEmail = `royal-phone-${digits}@accounts.royal.invalid`;
  const { data: created, error: createError } = await server.auth.admin.createUser({
    email: internalEmail,
    password,
    email_confirm: false,
    app_metadata: { royal_phone_verified: false },
    user_metadata: {
      display_name: "ROYAL Member " + digits.slice(-4),
      phone_e164: phone,
      invitation_code: invitationCode,
    },
  });

  if (createError || !created.user) {
    const message = createError?.message || "";
    if (/already|duplicate|unique/i.test(message)) {
      return reply(409, { error: "This phone number is already registered. Please enter a different phone number." });
    }
    if (/invitation code/i.test(message)) {
      return reply(400, { error: "Invitation code was not found or is invalid." });
    }
    return reply(400, { error: "Unable to create this account. Check the invitation code and try again." });
  }

  const { data: profile, error: profileError } = await server
    .from("profiles")
    .select("id,display_name,phone_e164,username,invitation_code,referred_by_code,account_status,created_at,phone_verified_at")
    .eq("id", created.user.id)
    .single();

  if (profileError || !profile) {
    await server.auth.admin.deleteUser(created.user.id);
    return reply(500, { error: "The account profile could not be created. Please try again." });
  }

  return reply(201, {
    pendingAdminApproval: true,
    pendingPhoneVerification: false,
    message: "Registration submitted. Your account is waiting for administrator approval.",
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
      role: "customer",
    },
  });
});
