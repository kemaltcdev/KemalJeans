import { CategoryPage, categoryMetadata } from "@/components/catalog/category-page";

export const metadata = categoryMetadata("pantalone");

export default function Page() {
  return <CategoryPage id="pantalone" />;
}
