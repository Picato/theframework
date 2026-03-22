"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

interface NavLink {
  label: string;
  href: string;
  exact?: boolean;
}

const ADMIN_LINKS: NavLink[] = [
  { label: "Overview", href: "/admin", exact: true },
  { label: "Users", href: "/admin/users" },
  { label: "Groups", href: "/admin/groups" },
  { label: "Knowledges", href: "/admin/knowledges" },
  { label: "RAG Config", href: "/admin/rag-config" },
  { label: "Retrieval Test", href: "/admin/retrieval-test" },
];

export function AdminNav(): React.JSX.Element {
  const pathname = usePathname();

  return (
    <nav className="flex items-center gap-1 border-b bg-background px-6">
      {ADMIN_LINKS.map((link) => {
        const isActive = link.exact
          ? pathname === link.href
          : pathname.startsWith(link.href);
        return (
          <Link
            key={link.href}
            href={link.href}
            className={cn(
              "relative flex items-center px-3 py-2.5 text-sm transition-colors",
              isActive
                ? "text-foreground font-medium after:absolute after:bottom-0 after:left-0 after:right-0 after:h-0.5 after:bg-primary"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            {link.label}
          </Link>
        );
      })}
    </nav>
  );
}
