"use client";

import {
  createContext,
  useContext,
  type AnchorHTMLAttributes,
  type MouseEvent,
  type Ref,
} from "react";

import type { Navigation } from "./navigation";
import type { Route, SearchInit } from "./routes";

const NavigationContext = createContext<Navigation | null>(null);

export const NavigationProvider = NavigationContext.Provider;

export function useNavigation(): Navigation {
  const navigation = useContext(NavigationContext);
  if (!navigation) throw new Error("useNavigation must be used inside a NavigationProvider");
  return navigation;
}

export function useRoute(): Route {
  return useNavigation().route;
}

type NavLinkProps = Omit<AnchorHTMLAttributes<HTMLAnchorElement>, "href"> & {
  to: Route;
  search?: SearchInit;
  ref?: Ref<HTMLAnchorElement>;
};

function isPlainLeftClick(event: MouseEvent<HTMLAnchorElement>): boolean {
  return event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey;
}

/**
 * A real link to an app route. Plain clicks navigate in place; modified clicks (new tab,
 * new window) are left to the browser because the href is a working URL.
 */
export function NavLink({ to, search, onClick, target, ...rest }: NavLinkProps) {
  const navigation = useNavigation();
  return (
    <a
      {...rest}
      target={target}
      href={navigation.href(to, search)}
      onClick={(event) => {
        onClick?.(event);
        if (event.defaultPrevented || target || !isPlainLeftClick(event)) return;
        event.preventDefault();
        navigation.navigate(to, { search });
      }}
    />
  );
}
