import { redirect } from "next/navigation";

/** Legacy `/v2` URLs redirect to `/`. */
export default function V2RedirectPage() {
  redirect("/");
}
