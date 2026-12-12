// Customer-facing status only. A completed Checkout session can still be unpaid.
export function whiteLabelCheckoutStatus(session: {
  mode: string;
  metadata: Record<string, string> | null;
  status: string | null;
  payment_status: string;
}): "open" | "expired" | "pending" | "paid" | null {
  if (session.mode !== "subscription" || session.metadata?.gk_scope !== "whitelabel") return null;
  if (session.status === "open" || session.status === "expired") return session.status;
  if (session.status !== "complete") return null;
  return session.payment_status === "paid" ? "paid" : "pending";
}
