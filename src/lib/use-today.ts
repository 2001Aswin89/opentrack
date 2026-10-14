"use client";

import { useState } from "react";

import { localIsoDate } from "@/shared/dates";

/** The viewer's local date ("YYYY-MM-DD"), read once when the component mounts. */
export function useToday(): string {
  const [today] = useState(() => localIsoDate(new Date()));
  return today;
}
