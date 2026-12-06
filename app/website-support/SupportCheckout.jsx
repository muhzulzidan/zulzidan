"use client";

import { useRef, useState } from "react";

import { supportPlans } from "@/lib/website-support-plans";

import styles from "./website-support.module.css";

const currency = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  maximumFractionDigits: 0,
});

export default function SupportCheckout({ checkoutAvailable, checkoutMessage }) {
  const [selection, setSelection] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [status, setStatus] = useState("");
  const formHeading = useRef(null);
  const requestId = useRef(null);
  const submittingRef = useRef(false);
  const visitStartedAt = useRef(null);

  function selectPlan(plan, action) {
    setSelection({ plan, action });
    setStatus("");
    requestId.current = window.crypto.randomUUID();
    visitStartedAt.current ||= Date.now() - Math.floor(performance.now());
    window.requestAnimationFrame(() => formHeading.current?.focus());
  }

  async function submit(event) {
    event.preventDefault();
    if (submittingRef.current) return;

    const values = new FormData(event.currentTarget);
    const params = new URLSearchParams(window.location.search);
    submittingRef.current = true;
    setSubmitting(true);
    setStatus("");
    try {
      const response = await fetch("/api/website-support/checkout/", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...Object.fromEntries(values),
          action: selection.action,
          plan: selection.plan.id,
          orderId: requestId.current,
          attribution: {
            source: params.get("utm_source"),
            campaign: params.get("utm_campaign"),
            content: params.get("utm_content"),
            adId: params.get("ad_id"),
            fbclid: params.get("fbclid"),
            clickTime: visitStartedAt.current,
          },
        }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.message);
      if (result.approvalUrl) {
        window.location.assign(result.approvalUrl);
        return;
      }
      setSelection(null);
      setStatus("Invoice request received. We’ll follow up at your work email with the plan and payment details.");
    } catch (error) {
      setStatus(error.message || "Please try again.");
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  }

  return (
    <section className={styles.pricing} id="plans" aria-labelledby="plans-title">
      <h2 id="plans-title">Choose your monthly support</h2>
      <p>Month-to-month in USD. We work on one request at a time and send content for approval before it goes live.</p>
      <div className={styles.cards}>
        {supportPlans.map((plan) => (
          <article key={plan.id} className={styles.card} data-featured={plan.id === "promote-a-program"}>
            <h3>{plan.name}</h3>
            <p className={styles.price}>{currency.format(plan.price)}<span> / month</span></p>
            <p>{plan.benefit}</p>
            <ul>{plan.includes.map((item) => <li key={item}>{item}</li>)}</ul>
            <div className={styles.cardActions}>
              {checkoutAvailable && <button disabled={submitting} className={styles.primary} onClick={() => selectPlan(plan, "subscribe")}>Start {plan.name}</button>}
              <button disabled={submitting} className={styles.secondary} aria-label={`Request an invoice for ${plan.name}`} onClick={() => selectPlan(plan, "invoice")}>Request an invoice</button>
            </div>
          </article>
        ))}
      </div>
      <p>Small edits use your existing site design. Short videos run up to 30 seconds. You review drafts before we publish.</p>
      {checkoutMessage && <p className={styles.status} role="status">{checkoutMessage}</p>}
      {selection && (
        <form className={styles.form} onSubmit={submit}>
          <h3 ref={formHeading} tabIndex={-1}>{selection.action === "subscribe" ? "Start" : "Request an invoice for"} {selection.plan.name}</h3>
          <p>{currency.format(selection.plan.price)} USD/month</p>
          <div className={styles.fields}>
            <label>Name<input name="name" autoComplete="name" required maxLength={120} /></label>
            <label>Work email<input name="email" type="email" autoComplete="email" required maxLength={254} /></label>
            <label>Organization<input name="organization" autoComplete="organization" required maxLength={160} /></label>
            <label>Website<input name="website" type="url" autoComplete="url" placeholder="https://example.org" maxLength={2048} /></label>
          </div>
          {selection.action === "subscribe" && (
            <>
              <p>PayPal will show your first charge and renewal schedule. You can cancel future charges in PayPal.</p>
              <label className={styles.consent}>
                <input type="checkbox" name="advertising" value="yes" />
                Allow us to share advertising measurement data with Meta. See our <a href="/privacy/#website-support">privacy policy</a>.
              </label>
            </>
          )}
          <button className={styles.primary} type="submit" disabled={submitting}>
            {submitting ? "Sending…" : selection.action === "subscribe" ? "Continue to PayPal" : "Send invoice request"}
          </button>
        </form>
      )}
      <p className={styles.status} aria-live="polite">{status}</p>
    </section>
  );
}
