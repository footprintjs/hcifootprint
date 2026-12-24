import SiteHeader from './SiteHeader';
import SisterSites from './SisterSites';
import { BASE } from '../site.config';
import { version } from '../content/agent-map';

/* The shared header/footer, opted into by the pages that want it — today that
 * is /story/. The homepage builds its own footer (it carries the page's own
 * sign-off) but wears the SAME header, from <SiteHeader>. */
export function SiteChrome({ children }) {
  return (
    <>
      <a className="skip-link" href="#main">Skip to content</a>
      <SiteHeader version={version} here={`${BASE}/story/`} />
      {children}
      <footer className="site-ft">
        open source · <a href="https://github.com/footprintjs/hcifootprint/blob/main/LICENSE">MIT</a>
        <SisterSites />
      </footer>
    </>
  );
}
