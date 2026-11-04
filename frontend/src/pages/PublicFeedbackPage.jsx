import { Link, useSearchParams } from "react-router-dom";
import FeedbackPage from "../components/FeedbackPage";

export default function PublicFeedbackPage() {
  const [searchParams] = useSearchParams();
  const deviceId = searchParams.get("device") || "";

  return (
    <div className="min-h-screen p-4 sm:p-8">
      <div className="max-w-4xl mx-auto space-y-4">
        <div className="flex flex-wrap justify-between items-center gap-2">
          <h1 className="font-display text-2xl font-extrabold">Report Community Issue</h1>
          <Link to={deviceId ? `/public?device=${encodeURIComponent(deviceId)}` : "/public"} className="btn border border-white/20 hover:bg-white/10">
            Back to Public Status
          </Link>
        </div>
        <FeedbackPage mode="public" prefillVillage={deviceId} />
      </div>
    </div>
  );
}
