import { Router } from "express";
import { supabase, supabaseAuth } from "../lib/supabase";
import {
  sendTelegramMessage,
  formatRegistrationAlert,
} from "../lib/telegram";

const router = Router();

function generateReferralCode(): string {
  return Math.random().toString(36).substring(2, 8).toUpperCase();
}

async function getAdminSecrets() {
  const { data } = await supabase.from("admin_secrets").select("*").limit(1).single();
  return data;
}

router.post("/register", async (req, res) => {
  const { fullName, email, phone, password, referralCode, legalConsent } = req.body as {
    fullName: string;
    email: string;
    phone: string;
    password: string;
    referralCode?: string;
    legalConsent?: boolean;
  };

  if (!fullName || !email || !phone || !password) {
    return res.status(400).json({ error: "Missing required fields" });
  }

  if (!legalConsent) {
    return res.status(400).json({ error: "You must accept the terms and conditions to register" });
  }

  try {
    const { data: authData, error: authError } = await supabaseAuth.auth.signUp({
      email,
      password,
      options: {
        data: { full_name: fullName, phone },
      },
    });

    if (authError) {
      return res.status(400).json({ error: authError.message });
    }

    if (!authData.user) {
      return res.status(400).json({ error: "Registration failed" });
    }

    let referredBy: string | null = null;
    let profitBonus = 0;

    if (referralCode) {
      const { data: referrer } = await supabase
        .from("profiles")
        .select("id")
        .eq("referral_code", referralCode)
        .single();

      if (referrer) {
        referredBy = referrer.id;
        profitBonus = 1;
      }
    }

    const userReferralCode = generateReferralCode();

    // Step 1: Insert minimal required columns only (id, full_name, phone)
    const { error: profileError } = await supabase.from("profiles").upsert({
      id: authData.user.id,
      full_name: fullName,
      phone,
    });

    if (profileError) {
      req.log.error(
        {
          err: profileError,
          code: (profileError as { code?: string }).code,
          message: profileError.message,
          details: (profileError as { details?: string }).details,
          hint: (profileError as { hint?: string }).hint,
          userId: authData.user.id,
        },
        "PROFILE INSERT FAILED — attempting to delete orphaned auth user",
      );
      const { error: deleteError } = await supabase.auth.admin.deleteUser(authData.user.id);
      if (deleteError) {
        req.log.error({ err: deleteError }, "Failed to clean up orphaned auth user");
      }
      return res.status(500).json({ error: "Failed to create user profile. Please try again." });
    }

    // Step 2: Patch extended columns — silently skip if column doesn't exist yet
    const extendedPatch: Record<string, unknown> = {
      referral_code: userReferralCode,
      balance: 0,
      total_invested: 0,
      total_profit: 0,
      referred_by: referredBy,
      profit_bonus: profitBonus,
    };
    const { error: patchError } = await supabase
      .from("profiles")
      .update(extendedPatch)
      .eq("id", authData.user.id);
    if (patchError) {
      req.log.warn(
        { err: patchError, code: (patchError as { code?: string }).code },
        "Extended profile patch failed — some columns may not exist yet. Run supabase-fix-profiles.sql to add them.",
      );
    }

    const settings = await getAdminSecrets();
    if (settings?.telegram_bot_token && settings?.admin_telegram_id) {
      sendTelegramMessage(
        settings.telegram_bot_token,
        settings.admin_telegram_id,
        formatRegistrationAlert(fullName, email, phone),
      );
    }

    const token = authData.session?.access_token || "";
    const refreshToken = authData.session?.refresh_token || "";

    const profile = {
      id: authData.user.id,
      email,
      fullName,
      phone,
      balance: 0,
      totalInvested: 0,
      totalProfit: 0,
      referralCode: userReferralCode,
      referredBy,
      profitBonus,
      isAdmin: false,
      createdAt: authData.user.created_at,
    };

    return res.json({ token, refreshToken, user: profile });
  } catch (err) {
    req.log.error({ err }, "Register error");
    return res.status(500).json({ error: "Internal server error" });
  }
});

router.post("/login", async (req, res) => {
  const { email, phone, password } = req.body as { email?: string; phone?: string; password: string };

  if ((!email && !phone) || !password) {
    return res.status(400).json({ error: "Phone/email and password required" });
  }

  try {
    let resolvedEmail = email?.trim();

    // If username-based login: look up the email from auth.users via profiles.full_name
    if (!resolvedEmail && phone) {
      const { data: profileData } = await supabase
        .from("profiles")
        .select("id")
        .ilike("full_name", phone.trim())
        .single();

      if (!profileData) {
        return res.status(401).json({ error: "اسم المستخدم أو كلمة المرور غير صحيحة" });
      }

      const { data: adminUser, error: adminError } = await supabase.auth.admin.getUserById(profileData.id);
      if (adminError || !adminUser?.user?.email) {
        return res.status(401).json({ error: "اسم المستخدم أو كلمة المرور غير صحيحة" });
      }
      resolvedEmail = adminUser.user.email;
    }

    const { data, error } = await supabaseAuth.auth.signInWithPassword({
      email: resolvedEmail!,
      password,
    });

    if (error || !data.user) {
      return res.status(401).json({ error: "Invalid credentials" });
    }

    const { data: profileData } = await supabase
      .from("profiles")
      .select("*")
      .eq("id", data.user.id)
      .single();

    if (!profileData) {
      return res.status(404).json({ error: "Profile not found" });
    }

    const profile = {
      id: profileData.id,
      email: data.user.email ?? "",
      fullName: profileData.full_name,
      phone: profileData.phone,
      balance: profileData.balance || 0,
      totalInvested: profileData.total_invested || 0,
      totalProfit: profileData.total_profit || 0,
      referralCode: profileData.referral_code,
      referredBy: profileData.referred_by,
      profitBonus: profileData.profit_bonus || 0,
      isAdmin: profileData.is_admin === true,
      createdAt: profileData.created_at,
    };

    return res.json({
      token: data.session.access_token,
      refreshToken: data.session.refresh_token,
      user: profile,
    });
  } catch (err) {
    req.log.error({ err }, "Login error");
    return res.status(500).json({ error: "Internal server error" });
  }
});

router.post("/refresh", async (req, res) => {
  const { refreshToken } = req.body as { refreshToken?: string };
  if (!refreshToken) {
    return res.status(400).json({ error: "refreshToken required" });
  }
  try {
    const { data, error } = await supabaseAuth.auth.refreshSession({ refresh_token: refreshToken });
    if (error || !data.session || !data.user) {
      return res.status(401).json({ error: "Session expired. Please log in again." });
    }
    return res.json({
      token: data.session.access_token,
      refreshToken: data.session.refresh_token,
    });
  } catch (err) {
    req.log.error({ err }, "Token refresh error");
    return res.status(500).json({ error: "Internal server error" });
  }
});

router.post("/logout", async (_req, res) => {
  return res.json({ success: true });
});

export default router;
