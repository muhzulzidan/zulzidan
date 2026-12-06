import { neon } from "@neondatabase/serverless";

const databaseUrl = process.env.DATABASE_URL || process.env.POSTGRES_URL;
if (!databaseUrl) throw new Error("Configure DATABASE_URL or POSTGRES_URL first.");

const sql = neon(databaseUrl);
await sql`
  CREATE TABLE IF NOT EXISTS website_support_orders (
    id UUID PRIMARY KEY,
    action TEXT NOT NULL CHECK (action IN ('invoice', 'subscribe')),
    plan TEXT NOT NULL CHECK (plan IN ('stay-current', 'promote-a-program', 'run-a-campaign')),
    price INTEGER NOT NULL CHECK (price > 0),
    name VARCHAR(120) NOT NULL,
    email VARCHAR(254) NOT NULL,
    organization VARCHAR(160) NOT NULL,
    website TEXT,
    attribution JSONB NOT NULL DEFAULT '{}',
    advertising BOOLEAN NOT NULL DEFAULT false,
    paypal_subscription_id TEXT UNIQUE,
    paypal_approval_url TEXT,
    first_payment_id TEXT UNIQUE,
    paid_at TIMESTAMPTZ,
    meta_checkout_sent_at TIMESTAMPTZ,
    meta_purchase_sent_at TIMESTAMPTZ,
    meta_purchase_claimed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )
`;

console.log("Website support database migration completed.");
