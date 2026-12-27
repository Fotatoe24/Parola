"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/supabase";

export interface FormState {
  error?: string;
  ok?: string;
}

/** The checker calls <origin>/api/health, so store only the https origin. */
function normalizeUrl(raw: string): string | null {
  try {
    const u = new URL(raw.trim());
    return u.protocol === "https:" ? u.origin : null;
  } catch {
    return null;
  }
}

function readFields(formData: FormData): { name: string; url: string } | { error: string } {
  const name = String(formData.get("name") ?? "").trim();
  const url = normalizeUrl(String(formData.get("url") ?? ""));
  if (!name) return { error: "Enter a name." };
  if (name.length > 80) return { error: "Keep the name under 80 characters." };
  if (!url) return { error: "Enter a full https:// address, like https://app.example.com." };
  return { name, url };
}

function dbError(code: string | undefined): string {
  return code === "23505" ? "That address is already monitored." : "Couldn't save. Try again.";
}

function refresh() {
  revalidatePath("/", "layout");
}

export async function addApp(_prev: FormState, formData: FormData): Promise<FormState> {
  const fields = readFields(formData);
  if ("error" in fields) return fields;
  const { supabase } = await requireUser();
  const { error } = await supabase.from("apps").insert(fields);
  if (error) return { error: dbError(error.code) };
  refresh();
  return { ok: `Added ${fields.name}. The first check runs within 5 minutes.` };
}

export async function updateApp(_prev: FormState, formData: FormData): Promise<FormState> {
  const id = String(formData.get("id") ?? "");
  const fields = readFields(formData);
  if ("error" in fields) return fields;
  const { supabase } = await requireUser();
  const { error } = await supabase.from("apps").update(fields).eq("id", id);
  if (error) return { error: dbError(error.code) };
  refresh();
  return { ok: "Saved." };
}

export async function setEnabled(formData: FormData) {
  const id = String(formData.get("id") ?? "");
  const enabled = formData.get("enabled") === "true";
  const { supabase } = await requireUser();
  await supabase.from("apps").update({ enabled }).eq("id", id);
  refresh();
}

export async function deleteApp(formData: FormData) {
  const id = String(formData.get("id") ?? "");
  const { supabase } = await requireUser();
  // Cascades to the app's checks and incidents
  await supabase.from("apps").delete().eq("id", id);
  refresh();
}
