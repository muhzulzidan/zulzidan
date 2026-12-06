import { NextResponse } from "next/server";

import { getDatabase } from "@/lib/db";
import { isSupportMetaConfigured, sendSupportMetaEvent, verifyPayPalEvent } from "@/lib/website-support-payments";

export async function POST(request) {
  const event = await request.json().catch(() => null);
  if (!event?.event_type) return NextResponse.json({ received: false }, { status: 400 });
  if (event.event_type !== "PAYMENT.SALE.COMPLETED") return new Response(null, { status: 204 });

  const payment = event.resource;
  if (!payment?.id || !payment.billing_agreement_id) return new Response(null, { status: 204 });

  try {
    if (!await verifyPayPalEvent(request.headers, event)) {
      return NextResponse.json({ received: false }, { status: 401 });
    }

    const sql = getDatabase();
    const [existing] = await sql`
      SELECT id, price, first_payment_id
      FROM website_support_orders WHERE paypal_subscription_id = ${payment.billing_agreement_id}
    `;
    if (!existing || (existing.first_payment_id && existing.first_payment_id !== payment.id)) {
      return new Response(null, { status: 204 });
    }

    const amount = Number(payment.amount?.total);
    const paidAt = Date.parse(payment.create_time || event.create_time);
    if (payment.amount?.currency !== "USD" || amount !== existing.price || !Number.isFinite(paidAt)) {
      console.error("Website support PayPal payment terms did not match the order:", existing.id);
      return NextResponse.json({ received: false }, { status: 422 });
    }

    const [order] = await sql`
      UPDATE website_support_orders
      SET first_payment_id = ${payment.id}, paid_at = COALESCE(paid_at, ${new Date(paidAt).toISOString()}::timestamptz)
      WHERE id = ${existing.id}
        AND (first_payment_id IS NULL OR first_payment_id = ${payment.id})
      RETURNING advertising, meta_purchase_sent_at
    `;
    if (order?.advertising && isSupportMetaConfigured() && !order.meta_purchase_sent_at) {
      const [claim] = await sql`
        UPDATE website_support_orders
        SET meta_purchase_claimed_at = NOW()
        WHERE id = ${existing.id} AND meta_purchase_sent_at IS NULL
          AND (meta_purchase_claimed_at IS NULL OR meta_purchase_claimed_at < NOW() - INTERVAL '2 minutes')
        RETURNING plan, email, attribution
      `;
      if (!claim) return new Response(null, { status: 503 });

      try {
        await sendSupportMetaEvent("Purchase", claim, {
          eventId: `paypal-sale-${payment.id}`,
          eventTime: Math.floor(paidAt / 1000),
          value: amount,
        });
        await sql`
          UPDATE website_support_orders SET meta_purchase_sent_at = NOW()
          WHERE id = ${existing.id}
        `;
      } catch (error) {
        await sql`
          UPDATE website_support_orders SET meta_purchase_claimed_at = NULL
          WHERE id = ${existing.id} AND meta_purchase_sent_at IS NULL
        `;
        throw error;
      }
    }

    return new Response(null, { status: 204 });
  } catch (error) {
    console.error("Website support PayPal webhook failed:", error.message);
    return NextResponse.json({ received: false }, { status: 503 });
  }
}
