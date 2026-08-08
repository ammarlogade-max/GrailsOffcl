Add this HTML into your Brevo / transactional template Source (paste near the button):

<p>If the button doesn’t work, copy & paste this link into your browser:</p>
<p style="word-break:break-all;">{{ .ConfirmationURL }}</p>

Notes:
- Use the template editor's "Source" view and paste the snippet below the main CTA button so users see the raw link if Brevo rewrites/click-tracks the CTA.
- If your Brevo template variables differ, replace `{{ .ConfirmationURL }}` with the correct variable for the recovery/magic link.
- After updating the template, send a test email and inspect Gmail → Show original to confirm the raw href contains the expected Supabase fragment or token.

Example full snippet (copyable):

<p>If the button doesn’t work, copy & paste this link into your browser:</p>
<p style="word-break:break-all;">{{ .ConfirmationURL }}</p>
