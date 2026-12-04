import { RatingLeoBoard } from "@/components/rating-leo/RatingLeoBoard";

export const metadata = {
  title: "Rating Léo · Copa Junge",
  description: "Rating das demos no padrão SiteStats. Não substitui a página de Stats.",
};

export default function RatingLeoPage() {
  return (
    <div className="shell flex flex-col gap-6 py-6 lg:py-8">
      <RatingLeoBoard />
    </div>
  );
}
