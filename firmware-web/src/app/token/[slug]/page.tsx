// A coin's locked website: quantware.app/token/<ticker>. Same page as /c/<slug>.
import CompanyView from "@/components/CompanyView";

export default function TokenPage({ params }: { params: { slug: string } }) {
  return <CompanyView slug={params.slug} />;
}
