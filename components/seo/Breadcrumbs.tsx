import Link from "next/link";
import { breadcrumbSchema } from "@/lib/structured-data";
import { JsonLd } from "./JsonLd";

export function Breadcrumbs({ items }: { items: { name: string; path: string }[] }) {
  return (
    <>
      <JsonLd data={breadcrumbSchema(items)} />
      <nav aria-label="Breadcrumb" className="mb-5 font-sans text-xs text-[#505050]">
        <ol className="flex flex-wrap items-center gap-2">
          {items.map(({ name, path }, index) => (
            <li key={path} className="flex items-center gap-2">
              {index > 0 && <span aria-hidden="true">/</span>}
              {index === items.length - 1
                ? <span aria-current="page">{name}</span>
                : <Link href={path} className="underline underline-offset-4">{name}</Link>}
            </li>
          ))}
        </ol>
      </nav>
    </>
  );
}
