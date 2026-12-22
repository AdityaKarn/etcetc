/** The name trails off: the second "etc." is the first one losing breath. */
export function Wordmark({ className = "" }: { className?: string }) {
  return (
    <span className={`whitespace-nowrap ${className}`}>
      <span className="wide">etc.</span>{" "}
      <span style={{ fontWeight: 850, fontStretch: "62%", letterSpacing: "-0.02em" }}>etc.</span>
    </span>
  );
}
