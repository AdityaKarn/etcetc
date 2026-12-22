import { ogCard, ogSize } from "@/lib/og";

export const size = ogSize;
export const contentType = "image/jpeg";
export const alt = "etc. etc. Films are just the beginning.";

export default function Image() {
  return ogCard({ title: "Films are just the beginning.", line: "A little film club in Bengaluru", background: "#eceae4" });
}
