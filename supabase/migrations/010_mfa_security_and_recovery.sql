-- LAW HAMMER Legal Platform — MFA Security Hardening & Recovery Schema (PostgreSQL / Supabase)
-- Additive & idempotent migration: preserves all existing user accounts, roles, and data.

-- 1. Additive MFA hardening columns on public.profiles
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS mfa_pending_secret_encrypted TEXT;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS mfa_type TEXT NOT NULL DEFAULT 'totp';
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS mfa_verified_at TIMESTAMPTZ;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS mfa_last_success_at TIMESTAMPTZ;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS mfa_last_totp_step BIGINT;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS mfa_failed_attempts INT NOT NULL DEFAULT 0;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS mfa_locked_until TIMESTAMPTZ;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS last_successful_login_at TIMESTAMPTZ;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS mfa_key_version TEXT;

-- 2. Single-use scrypt-hashed MFA recovery codes (NEVER plaintext)
CREATE TABLE IF NOT EXISTS public.mfa_recovery_codes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  code_hash TEXT NOT NULL,
  salt TEXT NOT NULL,
  used_at TIMESTAMPTZ,
  revoked_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_mfa_recovery_codes_profile ON public.mfa_recovery_codes(profile_id);

-- 3. Short-lived single-use recovery challenges (token stored as SHA-256 hash)
CREATE TABLE IF NOT EXISTS public.mfa_recovery_challenges (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  method TEXT NOT NULL,
  ip_address TEXT,
  user_agent TEXT,
  expires_at TIMESTAMPTZ NOT NULL,
  consumed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_mfa_recovery_challenges_profile ON public.mfa_recovery_challenges(profile_id);

-- 4. Strict Row Level Security: only backend service_role may read/write recovery secrets & hashes
ALTER TABLE public.mfa_recovery_codes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mfa_recovery_challenges ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "mfa_recovery_codes_deny_clients" ON public.mfa_recovery_codes;
CREATE POLICY "mfa_recovery_codes_deny_clients" ON public.mfa_recovery_codes
  FOR ALL USING (FALSE) WITH CHECK (FALSE);

DROP POLICY IF EXISTS "mfa_recovery_challenges_deny_clients" ON public.mfa_recovery_challenges;
CREATE POLICY "mfa_recovery_challenges_deny_clients" ON public.mfa_recovery_challenges
  FOR ALL USING (FALSE) WITH CHECK (FALSE);

-- 5. Protect the exclusive abraz_superadmin account & prevent removing the last SUPER_ADMIN
CREATE OR REPLACE FUNCTION public.protect_super_admin_role()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  remaining_count INT;
  target_username TEXT;
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF OLD.role = 'SUPER_ADMIN' THEN
      SELECT COUNT(*) INTO remaining_count
      FROM public.user_roles
      WHERE role = 'SUPER_ADMIN' AND id <> OLD.id;
      IF remaining_count = 0 THEN
        RAISE EXCEPTION 'CANNOT_DELETE_LAST_SUPER_ADMIN';
      END IF;
    END IF;
    RETURN OLD;
  END IF;

  IF TG_OP = 'UPDATE' AND OLD.role = 'SUPER_ADMIN' AND NEW.role <> 'SUPER_ADMIN' THEN
    SELECT COUNT(*) INTO remaining_count
    FROM public.user_roles
    WHERE role = 'SUPER_ADMIN' AND id <> OLD.id;
    IF remaining_count = 0 THEN
      RAISE EXCEPTION 'CANNOT_DEMOTE_LAST_SUPER_ADMIN';
    END IF;
  END IF;

  IF NEW.role = 'SUPER_ADMIN' THEN
    SELECT username INTO target_username FROM public.profiles WHERE id = NEW.profile_id;
    IF COALESCE(target_username, '') <> 'abraz_superadmin' THEN
      RAISE EXCEPTION 'SUPER_ADMIN_EXCLUSIVE_TO_ABRAZ';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_protect_super_admin_role ON public.user_roles;
CREATE TRIGGER trg_protect_super_admin_role
  BEFORE INSERT OR UPDATE OR DELETE ON public.user_roles
  FOR EACH ROW
  EXECUTE FUNCTION public.protect_super_admin_role();
