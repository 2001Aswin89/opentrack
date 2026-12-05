"use client";

import { KitchenSinkScreen } from "@/features/dev/kitchen-sink-screen";
import { ProjectScreen } from "@/features/projects/project-screen";
import { ProjectsIndexScreen } from "@/features/projects/projects-index-screen";
import { NotFoundScreen } from "@/features/shell/not-found-screen";
import { useRoute } from "@/lib/nav/context";

/** Maps the current route to its screen. The real app uses Next.js pages instead (from M2). */
export function DemoOutlet() {
  const route = useRoute();
  switch (route.name) {
    case "home":
      return <ProjectsIndexScreen />;
    case "project":
      return <ProjectScreen key={route.key} projectKey={route.key} view={route.view} />;
    case "kitchen-sink":
      return <KitchenSinkScreen />;
    case "not-found":
      return <NotFoundScreen />;
  }
}
