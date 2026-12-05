import type { DefaultStatusName } from "@/shared/domain/statuses";
import type { PaletteColor } from "@/shared/palette";
import type { Priority } from "@/shared/schemas/task";

/**
 * Sample content for a first visit to the demo (DESIGN.md section 10): realistic freelancer and
 * small-business work. This is user data, not interface text, so it is not in the message
 * catalog; the person trying the demo edits or deletes it like their own.
 */

export type SampleTask = {
  title: string;
  description?: string;
  status: DefaultStatusName;
  priority?: Priority;
  /** Due date relative to the day the sample is created; negative means overdue. */
  dueInDays?: number;
  labels?: string[];
  /** Assigned to the demo user. */
  mine?: boolean;
  subtasks?: Omit<SampleTask, "subtasks">[];
};

export type SampleProject = {
  name: string;
  key: string;
  description: string;
  tasks: SampleTask[];
};

export type SampleData = {
  labels: { name: string; color: PaletteColor }[];
  projects: SampleProject[];
};

const LOW = 1;
const MEDIUM = 2;
const HIGH = 3;
const URGENT = 4;

export const SAMPLE_DATA: SampleData = {
  labels: [
    { name: "Client feedback", color: "orange" },
    { name: "Design", color: "purple" },
    { name: "Invoice", color: "green" },
    { name: "Waiting", color: "yellow" },
    { name: "Urgent", color: "red" },
    { name: "Admin", color: "gray" },
  ],
  projects: [
    {
      name: "Malabar Bakes website",
      key: "MBW",
      description:
        "Website refresh for a family bakery in Kozhikode: menu, photos and ordering on WhatsApp.",
      tasks: [
        {
          title: "Design the home page",
          description: "Phone first. Most visitors come from the Instagram link in the bio.",
          status: "status.inProgress",
          priority: HIGH,
          dueInDays: 2,
          labels: ["Design"],
          mine: true,
          subtasks: [
            { title: "Hero section with the festival offer", status: "status.done" },
            { title: "Menu grid for phones", status: "status.inProgress", mine: true },
            { title: "Footer with opening hours and map", status: "status.todo" },
          ],
        },
        {
          title: "Set up the domain and hosting",
          status: "status.todo",
          priority: URGENT,
          dueInDays: -1,
          labels: ["Urgent", "Admin"],
          mine: true,
        },
        {
          title: "Add a WhatsApp order button",
          status: "status.todo",
          priority: MEDIUM,
          dueInDays: 5,
        },
        {
          title: "Write the ‘Our story’ page",
          description: "Waiting for Fathima’s notes on how the bakery started in 1987.",
          status: "status.todo",
          labels: ["Waiting", "Client feedback"],
        },
        {
          title: "Onam special banner",
          status: "status.backlog",
          priority: LOW,
          dueInDays: 20,
          labels: ["Design"],
        },
        { title: "Update the Google Business profile", status: "status.backlog" },
        {
          title: "Collect the menu and prices",
          status: "status.done",
          labels: ["Client feedback"],
        },
        {
          title: "Send the advance invoice (50%)",
          status: "status.done",
          labels: ["Invoice"],
        },
      ],
    },
    {
      name: "Asha Textiles logo",
      key: "ATL",
      description: "Logo options and a small brand kit for a handloom shop in Kannur.",
      tasks: [
        {
          title: "Three logo concepts",
          status: "status.inProgress",
          priority: HIGH,
          dueInDays: 3,
          labels: ["Design"],
          mine: true,
          subtasks: [
            { title: "Concept 1: kasavu border", status: "status.done" },
            { title: "Concept 2: loom monogram", status: "status.inProgress" },
            { title: "Concept 3: wordmark in Malayalam and English", status: "status.todo" },
          ],
        },
        {
          title: "Review call with Asha",
          status: "status.todo",
          dueInDays: 0,
          labels: ["Client feedback"],
          mine: true,
        },
        {
          title: "Get the signboard size from the printer",
          status: "status.todo",
          labels: ["Waiting"],
        },
        {
          title: "Final files: SVG, PNG and print PDF",
          status: "status.backlog",
          priority: MEDIUM,
        },
        {
          title: "Invoice for the logo package",
          status: "status.backlog",
          dueInDays: 14,
          labels: ["Invoice"],
        },
        {
          title: "Moodboard from the saree collection",
          status: "status.done",
          labels: ["Design"],
        },
      ],
    },
    {
      name: "Quarterly GST filing",
      key: "GST",
      description: "July to September returns for the freelance practice.",
      tasks: [
        {
          title: "Match the bank statement with invoices",
          status: "status.inProgress",
          priority: HIGH,
          dueInDays: 1,
          labels: ["Admin"],
          mine: true,
        },
        {
          title: "File GSTR-1",
          status: "status.todo",
          priority: URGENT,
          dueInDays: 6,
          labels: ["Urgent"],
          mine: true,
        },
        {
          title: "Collect purchase bills for input credit",
          status: "status.todo",
          dueInDays: 4,
          labels: ["Waiting"],
        },
        {
          title: "Pay the tax due before filing GSTR-3B",
          status: "status.todo",
          priority: HIGH,
          dueInDays: 8,
        },
        { title: "Ask the accountant about the late fee", status: "status.backlog" },
        {
          title: "Download sales invoices from the billing app",
          status: "status.done",
          labels: ["Admin"],
        },
      ],
    },
  ],
};
