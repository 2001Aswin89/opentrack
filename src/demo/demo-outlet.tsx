"use client";

import { KitchenSinkScreen } from "@/features/dev/kitchen-sink-screen";
import { ProjectScreen } from "@/features/projects/project-screen";
import { ProjectSettingsScreen } from "@/features/projects/project-settings-screen";
import { ProjectsIndexScreen } from "@/features/projects/projects-index-screen";
import { SettingsScreen } from "@/features/settings/settings-screen";
import { NotFoundScreen } from "@/features/shell/not-found-screen";
import { PageSkeleton } from "@/features/shell/page-skeleton";
import { useNavigation } from "@/lib/nav/context";

/** Maps the current route to its screen. The real app uses Next.js pages instead (from M2). */
export function DemoOutlet() {
  const navigation = useNavigation();
  const route = navigation.route;
  if (!navigation.ready) return <PageSkeleton />;
  switch (route.name) {
    case "home":
      return <ProjectsIndexScreen />;
    case "project":
      return <ProjectScreen key={route.key} projectKey={route.key} view={route.view} />;
    case "project-settings":
      return <ProjectSettingsScreen key={route.key} projectKey={route.key} />;
    case "settings":
      return <SettingsScreen />;
    case "kitchen-sink":
      return <KitchenSinkScreen />;
    case "not-found":
      return <NotFoundScreen />;
  }
}
