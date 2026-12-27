import { requireUser } from "@/lib/supabase";
import { AddAppForm, AppRow } from "./AppForms";

export const metadata = { title: "Settings" };

export default async function SettingsPage() {
  const { supabase } = await requireUser();
  const { data: apps } = await supabase
    .from("apps")
    .select("id, name, url, enabled")
    .order("name");

  return (
    <>
      <div className="page-head">
        <h1>Settings</h1>
      </div>

      <section className="card">
        <h2>Add an app</h2>
        <AddAppForm />
      </section>

      <section className="section card">
        <h2>Apps</h2>
        {!apps?.length ? (
          <p className="muted" style={{ margin: 0 }}>
            No apps yet.
          </p>
        ) : (
          apps.map((a) => <AppRow key={a.id} app={a} />)
        )}
      </section>
    </>
  );
}
