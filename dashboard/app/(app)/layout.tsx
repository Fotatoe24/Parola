import Link from "next/link";
import { Logo } from "@/components/Logo";
import { Nav } from "@/components/Nav";
import { requireUser } from "@/lib/supabase";
import { signOut } from "../login/actions";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const { supabase } = await requireUser();
  const { data: isOwner } = await supabase.rpc("is_owner");

  return (
    <>
      <header className="topbar">
        <div className="topbar-inner">
          <Link href="/" className="brand" aria-label="Parola overview">
            <Logo height={30} />
          </Link>
          <Nav />
          <form action={signOut}>
            <button className="btn btn-ghost" type="submit">
              Sign out
            </button>
          </form>
        </div>
      </header>
      <main className="page">
        {isOwner ? (
          children
        ) : (
          <div className="card empty-state">
            <h1>Not the owner account</h1>
            <p className="muted">
              This account can sign in but can&apos;t see any data. Add its user ID to{" "}
              <code>private.owner</code> in Supabase.
            </p>
          </div>
        )}
      </main>
    </>
  );
}
