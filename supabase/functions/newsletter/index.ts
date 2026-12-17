import postgres from "npm:postgres@3.4.5";
import { createNewsletterHandler } from "../_shared/newsletter-handler.ts";
import { pgNewsletterStore } from "../_shared/newsletter-db.ts";
import { stripeNewsletterProof } from "../_shared/newsletter-paid.ts";
import { brevoNewsletter } from "../_shared/newsletter-provider.ts";
// provider-check does not touch this connection or require the newsletter migration.
const db = postgres(Deno.env.get("SUPABASE_DB_URL") || "", {
  prepare: false,
  max: 2,
  connect_timeout: 4,
  connection: {
    statement_timeout: 8000,
    idle_in_transaction_session_timeout: 20000,
  },
});
Deno.serve(createNewsletterHandler({
  store: pgNewsletterStore(db),
  provider: brevoNewsletter(
    Deno.env.get("BREVO_API_KEY") || "",
    Deno.env.get("WHITELABEL_EMAIL_FROM") || "",
    fetch,
    Deno.env.get("BREVO_NEWSLETTER_CONTACTS_KEY") || "",
    stripeNewsletterProof(Deno.env.get("STRIPE_SECRET_KEY") || ""),
  ),
  cronSecret: Deno.env.get("WHITELABEL_EMAIL_CRON_SECRET") || "",
  hashSecret: Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "",
}));
