import { PageSkeleton } from "@/components/ui/MusicUI";

export default function Loading() {
  return (
    <div className="min-h-screen bg-[#FFF9F1] flex items-start justify-center pt-10">
      <PageSkeleton />
    </div>
  );
}
