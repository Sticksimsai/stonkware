import { redirect } from "next/navigation";

// There's no main token any more; old links land on the home page.
export default function TokenPage() {
  redirect("/");
}
