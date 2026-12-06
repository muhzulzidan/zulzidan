import { isIP } from "node:net";

import { NextResponse } from "next/server";

import { getDatabase } from "@/lib/db";
import { supportPlans } from "@/lib/website-support-plans";
import {
  createSupportSubscription,
  isSupportCheckoutConfigured,
  isSupportMetaConfigured,
  sendSupportMetaEvent,
} from "@/lib/website-support-payments";

const text = (value, maxLength) => typeof value === "string" ? value.trim().slice(0, maxLength) : "";
const validEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const validOrderId = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;

function readAttribution(request, source, advertising) {
  const attribution = {
    source: text(source?.source, 120),
    campaign: text(source?.campaign, 150),
    content: text(source?.content, 150),
    adId: text(source?.adId, 50),
  };
  if (!advertising) return attribution;

  const fbclid = text(source?.fbclid, 512);
  const browserId = request.cookies.get("_fbp")?.value;
  const ipAddress = request.headers.get("x-vercel-forwarded-for")?.split(",")[0].trim();
  if (/^[a-zA-Z0-9_-]+$/.test(fbclid)) {
    attribution.fbclid = fbclid;
    const reportedClickTime = Number(source?.clickTime);
    const now = Date.now();
    const oneWeek = 7 * 24 * 60 * 60 * 1000;
    attribution.clickTime = Number.isSafeInteger(reportedClickTime) &&
      reportedClickTime >= now - oneWeek && reportedClickTime <= now ? reportedClickTime : now;
  }
  if (/^fb\.\d+\.\d+\.\d+$/.test(browserId || "")) attribution.browserId = browserId;
  if (ipAddress && isIP(ipAddress)) attribution.ipAddress = ipAddress;
  attribution.userAgent = text(request.headers.get("user-agent"), 500);
  return attribution;
}

export async function POST(request) {
  const body = await request.json().catch(() => null);
  const plan = supportPlans.find(({ id }) => id === body?.plan);
  const action = body?.action;
  const orderId = text(body?.orderId, 36);
  const name = text(body?.name, 120);
  const email = text(body?.email, 254).toLowerCase();
  const organization = text(body?.organization, 160);
  const website = text(body?.website, 2048);
  const websiteUrl = website ? URL.parse(website) : null;

  if (!plan || !["subscribe", "invoice"].includes(action) || !validOrderId.test(orderId) ||
      !name || !validEmail.test(email) || !organization ||
      (website && !["http:", "https:"].includes(websiteUrl?.protocol))) {
    return NextResponse.json(
      { message: "Enter a name, work email, organization, and a valid website URL if provided." },
      { status: 400 },
    );
  }

  if (action === "subscribe" && !isSupportCheckoutConfigured()) {
    return NextResponse.json({ message: "PayPal checkout is unavailable. Please request an invoice." }, { status: 503 });
  }

  const advertising = action === "subscribe" && body.advertising === "yes" && request.headers.get("sec-gpc") !== "1";
  const attribution = readAttribution(request, body.attribution, advertising);

  try {
    const sql = getDatabase();
    await sql`
      INSERT INTO website_support_orders
        (id, action, plan, price, name, email, organization, website, attribution, advertising)
      VALUES
        (${orderId}, ${action}, ${plan.id}, ${plan.price}, ${name}, ${email}, ${organization},
        ${websiteUrl?.href ?? null}, ${JSON.stringify(attribution)}::jsonb, ${advertising})
      ON CONFLICT (id) DO NOTHING
    `;
    const [order] = await sql`
      SELECT action, plan, price, email, paypal_approval_url, advertising, attribution, meta_checkout_sent_at
      FROM website_support_orders WHERE id = ${orderId}
    `;

    if (order.action !== action || order.plan !== plan.id || order.price !== plan.price || order.email !== email ||
        order.advertising !== advertising) {
      return NextResponse.json({ message: "Select your plan again to start a fresh request." }, { status: 409 });
    }
    if (action === "invoice") return NextResponse.json({ received: true }, { status: 201 });

    let approvalUrl = order.paypal_approval_url;
    if (!approvalUrl) {
      const subscription = await createSupportSubscription(orderId, plan);
      approvalUrl = subscription.approvalUrl;
      await sql`
        UPDATE website_support_orders
        SET paypal_subscription_id = ${subscription.subscriptionId}, paypal_approval_url = ${approvalUrl}
        WHERE id = ${orderId}
      `;
    }

    if (advertising && isSupportMetaConfigured() && !order.meta_checkout_sent_at) {
      try {
        await sendSupportMetaEvent("InitiateCheckout", order, {
          eventId: `support-checkout-${orderId}`,
          eventTime: Math.floor(Date.now() / 1000),
          value: plan.price,
        });
        await sql`UPDATE website_support_orders SET meta_checkout_sent_at = NOW() WHERE id = ${orderId}`;
      } catch (error) {
        console.error("Website support checkout event:", error.message);
      }
    }

    return NextResponse.json({ approvalUrl }, { status: 201 });
  } catch (error) {
    console.error("Website support checkout failed:", error.message);
    return NextResponse.json({ message: "We couldn’t start your request. Please try again or contact mail@zulzidan.com." }, { status: 500 });
  }
}
