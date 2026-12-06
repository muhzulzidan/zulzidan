import Link from "next/link";

import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { requireAdminSession } from "@/lib/admin-auth";
import { getDatabase } from "@/lib/db";
import { supportPlans } from "@/lib/website-support-plans";

export const dynamic = "force-dynamic";
export const metadata = { title: "Website support orders", robots: { index: false, follow: false } };

const date = new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeZone: "Asia/Makassar" });
const usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });

export default async function WebsiteSupportAdminPage() {
  await requireAdminSession();
  const sql = getDatabase();
  const orders = await sql`
    SELECT id, action, plan, price, name, email, organization, website,
           attribution ->> 'campaign' AS campaign, attribution ->> 'adId' AS ad_id,
           created_at, paid_at, meta_purchase_sent_at
    FROM website_support_orders ORDER BY created_at DESC LIMIT 200
  `;

  return (
    <main className="min-h-screen bg-[#f4efe7] px-6 py-10 text-[#18201c]">
      <Link href="/admin/inquiries/" className="underline">Project enquiries</Link>
      <h1 className="my-6 text-3xl font-semibold">Website support orders</h1>
      {orders.length === 0 ? <p>No orders yet.</p> : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Organization</TableHead>
              <TableHead>Contact</TableHead>
              <TableHead>Plan</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Ad source</TableHead>
              <TableHead>Submitted (WITA)</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {orders.map((order) => (
              <TableRow key={order.id}>
                <TableCell>
                  {order.organization}
                  {order.website ? <a href={order.website} className="block underline" target="_blank" rel="noreferrer">Website</a> : null}
                </TableCell>
                <TableCell>{order.name}<a className="block underline" href={`mailto:${order.email}`}>{order.email}</a></TableCell>
                <TableCell>{supportPlans.find(({ id }) => id === order.plan)?.name} · {usd.format(order.price)}/month</TableCell>
                <TableCell>
                  {order.action === "invoice" ? "Invoice requested" : order.paid_at ? "First payment confirmed" : "Awaiting payment"}
                  {order.meta_purchase_sent_at ? <span className="block text-sm">Reported to Meta</span> : null}
                </TableCell>
                <TableCell>{[order.campaign, order.ad_id].filter(Boolean).join(" / ") || "Direct or unknown"}</TableCell>
                <TableCell>{date.format(new Date(order.created_at))}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </main>
  );
}
