ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS role TEXT NOT NULL DEFAULT 'user';

CREATE TABLE IF NOT EXISTS public.admin_otp_codes (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    code_hash TEXT NOT NULL,
    expires_at TIMESTAMPTZ NOT NULL,
    attempts INTEGER NOT NULL DEFAULT 0,
    used_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_admin_otp_user_id ON public.admin_otp_codes(user_id);
CREATE INDEX IF NOT EXISTS idx_admin_otp_expires ON public.admin_otp_codes(expires_at);

ALTER TABLE public.admin_otp_codes ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "No direct access to OTP codes" ON public.admin_otp_codes;
CREATE POLICY "No direct access to OTP codes"
    ON public.admin_otp_codes FOR ALL
    USING (false);

GRANT ALL ON public.admin_otp_codes TO service_role;

CREATE OR REPLACE FUNCTION public.cleanup_expired_otp_codes()
RETURNS void AS $$
BEGIN
    DELETE FROM public.admin_otp_codes WHERE expires_at < NOW();
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

GRANT EXECUTE ON FUNCTION public.cleanup_expired_otp_codes() TO service_role;
