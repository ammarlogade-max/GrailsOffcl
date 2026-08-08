-- Create table to store one-time reset tokens for server-side redirect flow
CREATE TABLE IF NOT EXISTS reset_tokens (
  token varchar PRIMARY KEY,
  email varchar NOT NULL,
  expires_at timestamptz NOT NULL,
  created_at timestamptz DEFAULT now()
);
