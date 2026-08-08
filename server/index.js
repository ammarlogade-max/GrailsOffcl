
require('dotenv').config();
const express = require('express');
const crypto = require('crypto');
const { Pool } = require('pg');
const fetch = require('node-fetch');
const cors = require('cors');

const app = express();
app.use(cors());
app.use(express.json());

const PORT = process.env.PORT || 8765;
const SITE_URL = process.env.VITE_SITE_URL || 'https://www.grailsofficial.in';
const SUPABASE_URL = process.env.VITE_SUPABASE_URL;
const SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!SUPABASE_URL || !SERVICE_ROLE_KEY) {
  console.warn('Missing SUPABASE_SERVICE_ROLE_KEY or VITE_SUPABASE_URL in env; /r/:token will fail until set.');
}

const pool = new Pool({ connectionString: process.env.DATABASE_URL });

function randomToken(len = 32) {
  return crypto.randomBytes(len).toString('hex');
}

// Create a one-time token for a given email. This endpoint can be called by your app
// when a user requests a password reset (instead of sending the Supabase link directly).
app.post('/create-reset', async (req, res) => {
  const { email } = req.body || {};
  if (!email) return res.status(400).json({ error: 'missing email' });
  const token = randomToken(16);
  const expiresAt = new Date(Date.now() + 1000 * 60 * 60).toISOString(); // 1h
  try {
    await pool.query('INSERT INTO reset_tokens(token, email, expires_at) VALUES($1,$2,$3)', [token, email, expiresAt]);
    return res.json({ url: `${SITE_URL.replace(/\/$/, '')}/r/${token}`, token });
  } catch (err) {
    console.error('create-reset failed', err);
    return res.status(500).json({ error: 'db error' });
  }
});

// Redirect handler: exchange server token for a Supabase recovery link and redirect.
app.get('/r/:token', async (req, res) => {
  const { token } = req.params;
  try {
    console.log('/r/:token called for', token);
    const { rows } = await pool.query('SELECT email,expires_at FROM reset_tokens WHERE token=$1 LIMIT 1', [token]);
    if (!rows[0]) return res.status(404).send('Invalid or expired link');
    const row = rows[0];
    console.log('found token for email', row.email, 'expires_at', row.expires_at);
    if (new Date(row.expires_at) < new Date()) return res.status(410).send('Link expired');

    // Call Supabase Admin generate link API to create a recovery link for this email.
    // NOTE: This uses the service_role key and the admin endpoint. If your Supabase
    // version or API differs, update the path accordingly.
    const genUrl = `${SUPABASE_URL.replace(/\/$/, '')}/auth/v1/admin/generate_link`;
    const body = { type: 'recovery', email: row.email };
    const r = await fetch(genUrl, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${SERVICE_ROLE_KEY}`,
        apikey: SERVICE_ROLE_KEY,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    });
    if (!r.ok) {
      const txt = await r.text();
      console.error('generate_link failed', r.status, txt);
      return res.status(502).send('Failed to generate recovery link');
    }
    const data = await r.json();
    // Try known fields for returned link
    const link = data.action_link || data.link || data.url || data?.action_link_url;
    if (!link) {
      console.error('generate_link response missing link', data);
      return res.status(502).send('Invalid response from auth provider');
    }

    console.log('generated recovery link, redirecting to', link);

    // Consume token so it can't be reused
    await pool.query('DELETE FROM reset_tokens WHERE token=$1', [token]);

    return res.redirect(302, link);
  } catch (err) {
    console.error('/r/:token error', err);
    return res.status(500).send('Server error');
  }
});

app.listen(PORT, () => console.log(`Server listening on ${PORT}`));
