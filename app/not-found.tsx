import Link from "next/link";
import { SiteChrome } from "@/components/site-chrome";

export default function NotFound() {
  return (
    <SiteChrome>
      <div className="gutter py-16">
        <h1 className="display max-w-[10ch] text-[clamp(4rem,15vw,13rem)]">Wrong reel.</h1>
        <p className="mt-6 text-xl">There&rsquo;s nothing at this address. Try <Link className="link" href="/events">what&rsquo;s on</Link> or <Link className="link" href="/archive">the archive</Link>.</p>
      </div>
    </SiteChrome>
  );
}
