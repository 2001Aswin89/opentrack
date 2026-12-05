"use client";

import { UserIcon } from "@phosphor-icons/react";

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { IconButton } from "@/components/ui/tooltip";
import { useAccount } from "@/client/account";
import { useMe } from "@/client/session";
import { useCommandState } from "@/lib/commands/commands";
import { useNavigation } from "@/lib/nav/context";
import { t, type MessageKey } from "@/lib/i18n";
import { isThemePreference, THEME_PREFERENCES, type ThemePreference } from "@/lib/theme/theme";
import { useTheme } from "@/lib/theme/theme-provider";

const THEME_LABELS: Record<ThemePreference, MessageKey> = {
  system: "theme.system",
  light: "theme.light",
  dark: "theme.dark",
};

/**
 * Account and theme (LLD-frontend 4.1). On the server it ends with Sign out (S58-09); the demo has
 * one local user and no sign-out.
 */
export function UserMenu() {
  const navigation = useNavigation();
  const me = useMe();
  const account = useAccount();
  const { preference, setPreference } = useTheme();
  const showShortcuts = useCommandState("show-shortcuts");

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <IconButton label={t("userMenu.open")} icon={<UserIcon />} />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuLabel>{me.name}</DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuLabel>{t("theme.label")}</DropdownMenuLabel>
        <DropdownMenuRadioGroup
          value={preference}
          onValueChange={(value) => {
            if (isThemePreference(value)) setPreference(value);
          }}
        >
          {THEME_PREFERENCES.map((option) => (
            <DropdownMenuRadioItem key={option} value={option}>
              {t(THEME_LABELS[option])}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={showShortcuts.run}>{t("shortcuts.title")}</DropdownMenuItem>
        <DropdownMenuItem onSelect={() => navigation.navigate({ name: "settings" })}>
          {t("shell.settings")}
        </DropdownMenuItem>
        {account ? (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={() => void account.signOut()}>
              {t("account.signOut")}
            </DropdownMenuItem>
          </>
        ) : null}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
