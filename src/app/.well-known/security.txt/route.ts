import { getSettings } from "@/server/settings";
import { siteUrl } from "@/lib/shop/config";
import { securityTxt } from "@/lib/security/security-txt";

/** /.well-known/security.txt (RFC 9116): how to report a security problem to the shop. */
export async function GET() {
  const body = securityTxt((await getSettings()).shopInfo.email, siteUrl);
  if (!body) return new Response("Nije pronađeno.", { status: 404, headers: { "Content-Type": "text/plain; charset=utf-8" } });
  return new Response(body, { headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "public, max-age=86400" } });
}
