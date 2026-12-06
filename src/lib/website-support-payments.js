import "server-only";

import { createHash } from "node:crypto";

import { SITE_URL } from "./site";

const paypalPlanVariables = {
  "stay-current": "PAYPAL_PLAN_STAY_CURRENT",
  "promote-a-program": "PAYPAL_PLAN_PROMOTE_A_PROGRAM",
  "run-a-campaign": "PAYPAL_PLAN_RUN_A_CAMPAIGN",
};

const paypalHost = () => process.env.PAYPAL_MODE === "live"
  ? "https://api-m.paypal.com"
  : "https://api-m.sandbox.paypal.com";

export function isSupportCheckoutConfigured() {
  return Boolean(
    ["sandbox", "live"].includes(process.env.PAYPAL_MODE) &&
    process.env.PAYPAL_CLIENT_ID &&
    process.env.PAYPAL_CLIENT_SECRET &&
    process.env.PAYPAL_WEBHOOK_ID &&
    (process.env.DATABASE_URL || process.env.POSTGRES_URL) &&
    Object.values(paypalPlanVariables).every((name) => /^P-[A-Z0-9]+$/.test(process.env[name] || "")),
  );
}

async function paypalAccessToken() {
  const credentials = Buffer.from(
    `${process.env.PAYPAL_CLIENT_ID}:${process.env.PAYPAL_CLIENT_SECRET}`,
  ).toString("base64");

  const response = await fetch(`${paypalHost()}/v1/oauth2/token`, {
    method: "POST",
    headers: {
      Authorization: `Basic ${credentials}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: "grant_type=client_credentials",
    signal: AbortSignal.timeout(8000),
    cache: "no-store",
  });
  if (!response.ok) throw new Error(`PayPal authorization returned ${response.status}`);
  return (await response.json()).access_token;
}

async function paypalRequest(path, token, { body, requestId } = {}) {
  const headers = { Authorization: `Bearer ${token}` };
  if (body) headers["Content-Type"] = "application/json";
  if (requestId) headers["PayPal-Request-Id"] = requestId;

  const response = await fetch(`${paypalHost()}${path}`, {
    method: body ? "POST" : "GET",
    headers,
    body: body && JSON.stringify(body),
    signal: AbortSignal.timeout(8000),
    cache: "no-store",
  });
  if (!response.ok) throw new Error(`PayPal request returned ${response.status}`);
  return response.json();
}

export function isExpectedBillingPlan(paypalPlan, price) {
  const cycles = paypalPlan.billing_cycles;
  if (paypalPlan.status !== "ACTIVE" || !Array.isArray(cycles) || cycles.length !== 1) return false;

  const [cycle] = cycles;
  const fixedPrice = cycle.pricing_scheme?.fixed_price;
  const setupFee = paypalPlan.payment_preferences?.setup_fee;
  return (
    cycle.tenure_type === "REGULAR" &&
    cycle.frequency?.interval_unit === "MONTH" &&
    cycle.frequency?.interval_count === 1 &&
    cycle.total_cycles === 0 &&
    fixedPrice?.currency_code === "USD" &&
    Number(fixedPrice.value) === price &&
    Number(setupFee?.value ?? 0) === 0 &&
    Number(paypalPlan.taxes?.percentage ?? 0) === 0
  );
}

export async function createSupportSubscription(orderId, plan) {
  const token = await paypalAccessToken();
  const paypalPlanId = process.env[paypalPlanVariables[plan.id]];
  const paypalPlan = await paypalRequest(`/v1/billing/plans/${paypalPlanId}`, token);
  if (!isExpectedBillingPlan(paypalPlan, plan.price)) {
    throw new Error(`PayPal terms do not match the website support plan: ${plan.id}`);
  }

  const siteUrl = process.env.WEBSITE_SUPPORT_RETURN_ORIGIN || SITE_URL;
  const returnUrl = new URL("/website-support/", siteUrl);
  returnUrl.searchParams.set("checkout", "returned");
  returnUrl.searchParams.set("order", orderId);
  returnUrl.hash = "plans";
  const cancelUrl = new URL("/website-support/?checkout=cancelled#plans", siteUrl);
  const subscription = await paypalRequest("/v1/billing/subscriptions", token, {
    requestId: orderId,
    body: {
      plan_id: paypalPlanId,
      custom_id: orderId,
      application_context: {
        brand_name: "Zulzidan",
        user_action: "SUBSCRIBE_NOW",
        return_url: returnUrl.href,
        cancel_url: cancelUrl.href,
      },
    },
  });

  const approvalUrl = subscription.links?.find((link) => link.rel === "approve")?.href;
  if (!subscription.id || !approvalUrl) throw new Error("PayPal returned an incomplete subscription.");
  const { protocol, hostname } = new URL(approvalUrl);
  if (protocol !== "https:" || !["www.paypal.com", "www.sandbox.paypal.com"].includes(hostname)) {
    throw new Error("PayPal approval URL has an unexpected origin.");
  }
  return { subscriptionId: subscription.id, approvalUrl };
}

export async function verifyPayPalEvent(headers, event) {
  const signature = {
    auth_algo: headers.get("paypal-auth-algo"),
    cert_url: headers.get("paypal-cert-url"),
    transmission_id: headers.get("paypal-transmission-id"),
    transmission_sig: headers.get("paypal-transmission-sig"),
    transmission_time: headers.get("paypal-transmission-time"),
  };
  if (!process.env.PAYPAL_WEBHOOK_ID || Object.values(signature).some((value) => !value)) {
    return false;
  }

  const token = await paypalAccessToken();
  const response = await paypalRequest("/v1/notifications/verify-webhook-signature", token, {
    body: { ...signature, webhook_id: process.env.PAYPAL_WEBHOOK_ID, webhook_event: event },
  });
  return response.verification_status === "SUCCESS";
}

export function isSupportMetaConfigured() {
  return Boolean(
    /^\d+$/.test(process.env.META_DATASET_ID || "") &&
    /^v\d+\.\d+$/.test(process.env.META_GRAPH_API_VERSION || "") &&
    process.env.META_CAPI_ACCESS_TOKEN,
  );
}

export async function sendSupportMetaEvent(eventName, order, { eventId, eventTime, value }) {
  const userData = {
    em: [createHash("sha256").update(order.email).digest("hex")],
  };

  const { fbclid, clickTime, browserId, userAgent, ipAddress } = order.attribution || {};
  if (fbclid && clickTime) userData.fbc = `fb.1.${clickTime}.${fbclid}`;
  if (browserId) userData.fbp = browserId;
  if (userAgent) userData.client_user_agent = userAgent;
  if (ipAddress) userData.client_ip_address = ipAddress;

  const payload = {
    data: [{
      event_name: eventName,
      event_time: eventTime,
      event_id: eventId,
      action_source: "website",
      event_source_url: `${SITE_URL}/website-support/`,
      user_data: userData,
      custom_data: { currency: "USD", value, content_ids: [order.plan] },
    }],
  };
  if (process.env.META_TEST_EVENT_CODE) payload.test_event_code = process.env.META_TEST_EVENT_CODE;

  const response = await fetch(
    `https://graph.facebook.com/${process.env.META_GRAPH_API_VERSION}/${process.env.META_DATASET_ID}/events`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${process.env.META_CAPI_ACCESS_TOKEN}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(5000),
      cache: "no-store",
    },
  );
  if (!response.ok) throw new Error(`Meta Conversions API returned ${response.status}`);
  const result = await response.json();
  if (result.events_received !== 1) throw new Error("Meta did not acknowledge the conversion event.");
}
