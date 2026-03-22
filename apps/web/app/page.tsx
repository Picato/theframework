import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export default async function RootPage(): Promise<never> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (user) {
    redirect("/knowledge");
  } else {
    redirect("/login");
  }
}
