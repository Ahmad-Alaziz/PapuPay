import Link from "next/link";
import { Logo } from "@/components/brand/logo";

// Shown for unknown addresses and for cafés the signed-in person can't access.
// The two look the same on purpose, so the page doesn't reveal which cafés exist.
const DashboardNotFound = () => {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-6 px-4 text-center">
      <Logo className="[&_svg]:size-8 [&>span]:text-[1.45rem]" />
      <div className="max-w-md rounded-[2rem] border border-border bg-card p-8">
        <h1 className="font-heading text-2xl font-extrabold tracking-[-0.02em]">
          Nie znaleziono strony
        </h1>
        <p className="mt-2 text-muted-foreground">
          Ta strona nie istnieje albo nie masz do niej dostępu.
        </p>
        <h2 lang="en" className="mt-6 font-heading text-xl font-bold tracking-[-0.02em]">
          Page not found
        </h2>
        <p lang="en" className="mt-2 text-muted-foreground">
          This page doesn&apos;t exist, or you don&apos;t have access to it.
        </p>
        <Link
          href="/dashboard"
          className="mt-6 inline-flex rounded-full bg-leaf px-5 py-2.5 text-sm font-semibold text-cream hover:bg-leaf-soft"
        >
          Panel · Dashboard
        </Link>
      </div>
    </main>
  );
};

export default DashboardNotFound;
