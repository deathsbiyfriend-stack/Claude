/**
 * The site's public address, for links in emails and previews. It comes from settings and never from
 * the request, so nobody can make the forum email out a link to a site of theirs.
 */
export function siteUrl(): string {
  const railway = process.env.RAILWAY_PUBLIC_DOMAIN;
  return (process.env.AUTH_URL || (railway ? `https://${railway}` : `http://localhost:${process.env.PORT || 3000}`)).replace(/\/+$/, "");
}
