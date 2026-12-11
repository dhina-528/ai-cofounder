import { LoadingSpinner } from "@/components/ui/LoadingSpinner";

export default function Loading() {
  return (
    <div className="min-h-screen bg-navy-950 flex items-center justify-center px-4">
      <LoadingSpinner size="lg" label="Loading AI Co-Founder workspace..." />
    </div>
  );
}
