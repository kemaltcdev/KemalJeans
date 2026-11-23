import { CategoryPage, categoryMetadata } from "@/components/catalog/category-page";

export const metadata = categoryMetadata("farmerke");

export default function Page() {
  return <CategoryPage id="farmerke" />;
}
