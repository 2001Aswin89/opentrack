import { LandingPage } from "@/features/landing/landing-page";
import { siteLinks } from "@/features/landing/site-links";
import { loadSiteSettings } from "@/server/config/site";

/** Landing page of the static demo site (DESIGN.md section 12); the demo is under demo/. */
export default function LandingRoute() {
  return <LandingPage links={siteLinks(loadSiteSettings())} />;
}
