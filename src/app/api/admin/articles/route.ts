import { getAllArticles } from "@/data/blog";
import { createClient } from "@/lib/supabase/server";

export async function GET() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  console.log("triggerDeploy")
  if (!user) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const articles = await getAllArticles();
  return Response.json(articles);
}
