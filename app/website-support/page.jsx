import Image from "next/image";
import Link from "next/link";

import EditorialFooter from "@/components/editorial/EditorialFooter";
import EditorialHeader from "@/components/editorial/EditorialHeader";
import { createMetadata } from "@/lib/site";
import { isSupportCheckoutConfigured } from "@/lib/website-support-payments";
import { getDatabase } from "@/lib/db";

import SupportCheckout from "./SupportCheckout";
import styles from "./website-support.module.css";

export const metadata = createMetadata({
  title: "Monthly Digital Support for Texas Nonprofits",
  description:
    "Get help publishing program pages, social posts, blog articles, and short videos. Monthly digital support from Zulzidan starts at $249.",
  path: "/website-support/",
  image: "/work/tasfrl.webp",
});

const proofLinks = [
  ["Land Management Services", "https://www.tasfrl.org/land-management-request"],
  ["News and guides", "https://www.tasfrl.org/news"],
  ["Social posts", "https://www.linkedin.com/company/tasfrl"],
  ["Videos", "https://www.youtube.com/@tasfrl_ag"],
];

export default async function WebsiteSupportPage({ searchParams }) {
  const { checkout, order } = await searchParams;
  let checkoutMessage = "";
  if (checkout === "cancelled") {
    checkoutMessage = "Checkout was cancelled. You can choose a plan or request an invoice below.";
  }
  if (checkout === "returned" && typeof order === "string" && /^[a-f0-9-]{36}$/i.test(order)) {
    checkoutMessage = "We’re checking your PayPal payment. Refresh this page in a moment for confirmation.";
    try {
      const sql = getDatabase();
      const [payment] = await sql`
        SELECT first_payment_id FROM website_support_orders WHERE id::text = ${order}
      `;
      if (payment?.first_payment_id) {
        checkoutMessage = "Your first payment is confirmed. We’ll use the work email you entered to arrange onboarding.";
      }
    } catch {
      checkoutMessage = "Check your PayPal receipt for payment confirmation. We’ll follow up once payment is verified.";
    }
  }

  return (
    <>
      <EditorialHeader />
      <main className={styles.page} id="main-content">
        <section className={styles.hero}>
          <p className={styles.eyebrow}>Monthly digital support for Texas nonprofits</p>
          <h1>Get the word out about your programs.</h1>
          <p className={styles.intro}>Send us the details for your next program, event, or announcement. We’ll update your website, write the content, and create social posts and short videos so people know what you offer and how to take part.</p>
          <div className={styles.heroActions}>
            <a className={styles.primary} href="#plans">See monthly plans</a>
            <span>From $249/month</span>
          </div>
        </section>

        <section className={styles.proof} aria-labelledby="proof-title">
          <div>
            <p className={styles.eyebrow}>Client work in East Texas</p>
            <h2 id="proof-title">What we built for TASFRL</h2>
            <p>Farmers, ranchers, and landowners can browse services, read practical guides, and request a land assessment. Our ongoing work also includes publishing, technical SEO, social content, and AI-assisted video production.</p>
            <ul className={styles.proofLinks}>
              {proofLinks.map(([label, href]) => <li key={href}><a href={href}>{label} <span aria-hidden="true">↗</span></a></li>)}
            </ul>
            <Link href="/works/texas-agriforestry-small-farmers-ranchers-and-landowners-tasfrl/">Read the TASFRL case study</Link>
          </div>
          <Image className={styles.proofImage} src="/work/tasfrl.webp" alt="TASFRL website portfolio preview" width={1448} height={1086} sizes="(max-width: 760px) 90vw, 50vw" />
        </section>

        <SupportCheckout checkoutAvailable={isSupportCheckoutConfigured()} checkoutMessage={checkoutMessage} />
      </main>
      <EditorialFooter />
    </>
  );
}
