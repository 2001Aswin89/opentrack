"use client";

import { ListIcon, MagnifyingGlassIcon, PlusIcon, SidebarSimpleIcon } from "@phosphor-icons/react";
import { Dialog as DialogPrimitive, VisuallyHidden } from "radix-ui";
import { useState, useSyncExternalStore, type ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { IconButton } from "@/components/ui/tooltip";
import { useCommand, useCommandState } from "@/lib/commands/commands";
import { t } from "@/lib/i18n";
import { useNavigation } from "@/lib/nav/context";

import { Breadcrumbs } from "./breadcrumbs";
import { CommandPalette } from "./command-palette";
import { ShortcutsSheet } from "./shortcuts-sheet";
import { Sidebar } from "./sidebar";
import { useSidebarOpen } from "./sidebar-preference";
import { UserMenu } from "./user-menu";

const MAIN_ID = "main-content";

/** Shown only inside a project (a screen offers the command); phones use the bottom bar. */
function NewTaskButton() {
  const newTask = useCommandState("new-task");
  if (!newTask.available) return null;
  return (
    <Button size="compact" className="hidden md:inline-flex" onClick={newTask.run}>
      <PlusIcon aria-hidden className="size-4" />
      {t("quickAdd.newTask")}
    </Button>
  );
}

const isApple = () => /Mac|iPhone|iPad/.test(navigator.platform);
const noSubscription = () => () => {};

/** Opens the command palette; on desktop it also shows the keys that do (S10-01). */
function SearchButton() {
  const palette = useCommandState("open-palette");
  const apple = useSyncExternalStore(noSubscription, isApple, () => false);
  if (!palette.available) return null;
  return (
    <>
      <Button
        variant="secondary"
        size="compact"
        className="hidden w-56 justify-start text-fg-muted md:inline-flex"
        onClick={palette.run}
      >
        <MagnifyingGlassIcon aria-hidden className="size-4" />
        <span className="flex-1 text-start">{t("palette.open")}</span>
        <kbd className="font-mono text-xs">
          {t(apple ? "palette.keysHintMac" : "palette.keysHint")}
        </kbd>
      </Button>
      <IconButton
        className="md:hidden"
        label={t("palette.open")}
        icon={<MagnifyingGlassIcon />}
        onClick={palette.run}
      />
    </>
  );
}

/**
 * Sidebar + top bar + content (DESIGN.md 6.1, 6.2). From 1024 px the sidebar sits beside the
 * content and can be hidden; below that it is a slide-in menu opened from the top bar.
 */
export function AppShell({ children, notice }: { children: ReactNode; notice?: ReactNode }) {
  const [sidebarOpen, setSidebarOpen] = useSidebarOpen();
  const [menuOpen, setMenuOpen] = useState(false);
  const navigation = useNavigation();
  useCommand("go-upcoming", () => navigation.navigate({ name: "upcoming" }));

  return (
    <DialogPrimitive.Root open={menuOpen} onOpenChange={setMenuOpen}>
      <div className="flex min-h-dvh">
        <button
          type="button"
          onClick={() => document.getElementById(MAIN_ID)?.focus()}
          className="sr-only focus:not-sr-only focus:fixed focus:start-2 focus:top-2 focus:z-(--layer-toast) focus:rounded-control focus:bg-surface-raised focus:px-3 focus:py-2 focus:text-sm focus:shadow-2"
        >
          {t("shell.skipToContent")}
        </button>

        {sidebarOpen ? (
          <aside className="sticky top-0 hidden h-dvh w-(--width-sidebar) shrink-0 border-e border-border bg-surface-muted lg:block">
            <Sidebar footer={notice} />
          </aside>
        ) : null}

        <DialogPrimitive.Portal>
          <DialogPrimitive.Overlay className="fixed inset-0 z-(--layer-sidebar-overlay) bg-overlay data-[state=closed]:pointer-events-none! data-[state=closed]:animate-fade-out data-[state=open]:animate-fade-in lg:hidden" />
          <DialogPrimitive.Content
            aria-describedby={undefined}
            className="fixed inset-y-0 start-0 z-(--layer-sidebar-overlay) w-(--width-sidebar-drawer) max-w-[85vw] bg-surface-muted pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] shadow-3 data-[state=closed]:pointer-events-none! data-[state=closed]:animate-drawer-start-out data-[state=open]:animate-drawer-start-in lg:hidden"
          >
            <VisuallyHidden.Root asChild>
              <DialogPrimitive.Title>{t("shell.navigation")}</DialogPrimitive.Title>
            </VisuallyHidden.Root>
            <Sidebar footer={notice} onNavigate={() => setMenuOpen(false)} />
          </DialogPrimitive.Content>
        </DialogPrimitive.Portal>

        <div className="flex min-w-0 flex-1 flex-col">
          <header className="sticky top-0 z-(--layer-sticky) flex h-(--size-topbar) shrink-0 items-center gap-2 border-b border-border bg-surface px-2 sm:px-3">
            <DialogPrimitive.Trigger asChild>
              <IconButton className="lg:hidden" label={t("shell.openMenu")} icon={<ListIcon />} />
            </DialogPrimitive.Trigger>
            <IconButton
              className="hidden lg:inline-flex"
              label={sidebarOpen ? t("shell.hideSidebar") : t("shell.showSidebar")}
              aria-expanded={sidebarOpen}
              icon={<SidebarSimpleIcon />}
              onClick={() => setSidebarOpen(!sidebarOpen)}
            />
            <Breadcrumbs />
            <div className="ms-auto flex items-center gap-2">
              <SearchButton />
              <NewTaskButton />
              <UserMenu />
            </div>
          </header>
          <main id={MAIN_ID} tabIndex={-1} className="flex min-w-0 flex-1 flex-col outline-none">
            {children}
          </main>
          <ShortcutsSheet />
          <CommandPalette />
        </div>
      </div>
    </DialogPrimitive.Root>
  );
}
