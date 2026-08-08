-- ============================================================================
-- Grail's Official — 0026_auth_email_templates.sql
-- Add magic link and OTP auth email templates to be managed via admin panel.
-- ============================================================================

insert into public.email_templates (key, name, subject, body, active) values
  ('magic_link', 'Magic Link Sign-In', 'Your Grail''s Official sign-in link',
    'Click the link below to sign in to your Grail''s Official account. This link expires in 15 minutes and can only be used once.<br/><br/><a href="{{ .ConfirmationURL }}">Sign in</a><p>If the button doesn''t work, copy & paste this link into your browser:</p><p style="word-break:break-all;">{{ .ConfirmationURL }}</p>', true),
  ('otp', 'One-Time Password (OTP)', 'Your Grail''s Official sign-in code',
    'Your Grail''s Official sign-in code is: {{otp_code}}. This code expires in 10 minutes.', true)
on conflict (key) do nothing;
