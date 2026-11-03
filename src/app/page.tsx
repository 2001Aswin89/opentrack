import { redirect } from "next/navigation";

/** The server's front door opens the app (the demo's landing page is src/app/page.demo.tsx). */
export default function HomePage() {
  redirect("/app");
}
