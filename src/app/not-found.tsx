import Link from "next/link";

export default function NotFound() {
  return <div className="empty-state" style={{ marginTop: 80 }}><strong>Research record not found</strong><p>This ticker is not in the local watchlist.</p><Link className="button button-secondary" href="/">Return to overview</Link></div>;
}
