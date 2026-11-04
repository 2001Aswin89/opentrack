"use client";

import dynamic from "next/dynamic";

import { ProjectScreen } from "@/features/projects/project-screen";
import { ProjectsIndexScreen } from "@/features/projects/projects-index-screen";
import { NotFoundScreen } from "@/features/shell/not-found-screen";
import { PageSkeleton } from "@/features/shell/page-skeleton";
import { useNavigation } from "@/lib/nav/context";

/**
 * Screens people open less often load when first opened, so the first page carries only the
 * project index and the project views (docs/PERFORMANCE.md).
 */
const loading = () => <PageSkeleton />;
const ProjectSettingsScreen = dynamic(
  () => import("@/features/projects/project-settings-screen").then((m) => m.ProjectSettingsScreen),
  { loading },
);
const SettingsScreen = dynamic(
  () => import("@/features/settings/settings-screen").then((m) => m.SettingsScreen),
  { loading },
);
const UpcomingScreen = dynamic(
  () => import("@/features/tasks/upcoming/upcoming-screen").then((m) => m.UpcomingScreen),
  { loading },
);
const KitchenSinkScreen = dynamic(
  () => import("@/features/dev/kitchen-sink-screen").then((m) => m.KitchenSinkScreen),
  { loading },
);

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
    case "upcoming":
      return <UpcomingScreen />;
    case "settings":
      return <SettingsScreen />;
    case "kitchen-sink":
      return <KitchenSinkScreen />;
    case "not-found":
      return <NotFoundScreen />;
  }
}
