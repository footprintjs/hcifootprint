import { AUTHOR, AUTHOR_LINKEDIN, SISTER_SITES } from '../site.config';

/* Who made this, and what else they made. Both footers sign off with it — the
 * homepage's own and the shared one in SiteChrome.jsx — so a site added to the
 * list in site.config.js shows up on every page. */
export default function SisterSites() {
  return (
    <div className="sisters">
      <span>by <a href={AUTHOR_LINKEDIN}>{AUTHOR}</a></span>
      <nav aria-label="Sister sites">
        {SISTER_SITES.map((site) => <a key={site.href} href={site.href}>{site.label}</a>)}
      </nav>
    </div>
  );
}
