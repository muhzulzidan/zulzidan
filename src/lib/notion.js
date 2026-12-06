import "server-only";

const whatsapp = "https://api.whatsapp.com/send?phone=+6281354789375&text=";
const fallbackLinks = [
  ["Audit Websitemu : Gratis", whatsapp + encodeURIComponent("# Audit Websitemu : Gratis")],
  ["Jasa Landing Page: 500k", whatsapp + encodeURIComponent("[Jasa Landing Page: 500k]")],
  ["Jasa Website WordPress: Dimulai 1 juta", whatsapp + encodeURIComponent("[Jasa Website WordPress: Dimulai 1 juta]")],
  ["Jasa Website (Next.js): Dimulai  1,5 juta", "https://zulzidan.com/jasa-pembuatan-website"],
  ["Jasa Company Profile: Dimulai 2 juta", whatsapp + encodeURIComponent("[Jasa Company Profile: Dimulai 2 juta]")],
  ["Jasa Website eCommerce: Dimulai 10 juta", whatsapp + encodeURIComponent("[Jasa Website eCommerce: Dimulai 10 juta]")],
  ["Jasa Aplikasi: Dimulai 15 juta", whatsapp + encodeURIComponent("[Jasa Aplikasi: Dimulai 15 juta]")],
].map(([title, url], order) => ({ id: url, title, url, order }));

function richTextValue(property) {
  const values = property?.title || property?.rich_text || [];
  return values.map((item) => item.plain_text || item.text?.content || "").join("");
}

export async function getNotionLinks() {
  const token = process.env.NOTION_API_TOKEN;
  const databaseId = process.env.NOTION_DATABASE_ID;
  if (!token || !databaseId) return fallbackLinks;

  try {
    const response = await fetch(`https://api.notion.com/v1/databases/${databaseId}/query`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Notion-Version": "2022-06-28",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ sorts: [{ property: "order", direction: "ascending" }] }),
      next: { revalidate: 3600, tags: ["notion-links"] },
    });

    if (!response.ok) {
      console.warn(`Notion links request failed with status ${response.status}.`);
      return fallbackLinks;
    }

    const payload = await response.json();
    return (payload.results || []).map((page) => ({
      id: page.id,
      title: richTextValue(page.properties?.Name),
      url: page.properties?.Url?.url || "#",
      order: page.properties?.order?.number ?? 0,
    }));
  } catch {
    console.warn("Notion links could not be loaded.");
    return fallbackLinks;
  }
}
