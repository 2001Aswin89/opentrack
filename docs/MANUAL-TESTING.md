# Manual testing plan

A step-by-step plan for a person testing Plotstead by hand. The automated tests
([TEST-PLAN.md](TEST-PLAN.md)) already check most behaviour on every change; this plan is for
what only a person can judge: does it feel right, is anything confusing, does it work on your
own phone, and does a real install work from start to finish.

**How to use it:** work through the sections in order. Tick each box when the result matches
"Expect". When something does not match, write it down (section 12) and carry on. A full pass
takes about half a day; sections 2 to 4 alone take about an hour.

---

## 1. Where to test

You need three places. Each section below says which one it uses.

| Place | What it is | How to get it | Used in |
|---|---|---|---|
| **Demo** | The whole app in your browser, with sample projects. Nothing leaves your computer; no sign-in. | On a computer with Node.js 22: `npm ci`, then `npm run build:demo`, then `npm run serve:demo`, and open http://localhost:4173. (Once the demo is published on GitHub Pages, use that address instead.) | Sections 2 to 8 |
| **Server** | The real thing: Docker, a database, sign-in and a team. | Follow [docker/guides/own-computer.md](../docker/guides/own-computer.md) with `PLOTSTEAD_IMAGE=ghcr.io/2001aswin89/plotstead:0.1.0` in `.env`. It ends at http://localhost:3000. | Sections 9 and 10 |
| **Phone** | Your own phone, on the same Wi-Fi as the computer. | Open the demo or server using the computer's network address (for example `http://192.168.1.20:4173`). Find it with `ipconfig` on Windows. | Section 7 |

**Browsers:** do the main pass in Chrome or Edge. Then repeat sections 2 and 3 in Firefox, and
on a Mac or iPhone in Safari.

**Before each section:** in the demo, open **Settings > Demo data > Reset** so you start from
the sample projects.

---

## 2. First look (Demo, 10 minutes)

- [ ] **Landing page.** Open the demo's address.
      Expect: a page titled "Project tracking you can host yourself" with a real screenshot of a
      board, and buttons "Try the demo" and "Self-host it". It fits the first screen without
      scrolling to find the buttons.
- [ ] **Read it all.** Scroll to the bottom.
      Expect: "Made for people who run their own work", "Run it in three steps", "What works
      today" (eight features), "Common questions" (each opens when clicked), and a footer. No
      broken images, no text that runs off the screen.
- [ ] **Install page.** Click "Self-host it".
      Expect: the install guides, with commands in boxes. Long commands scroll inside their box.
- [ ] **Into the demo.** Go back and click "Try the demo".
      Expect: a project list with three sample projects (a bakery website, a logo for a textile
      shop, a quarterly GST filing).
- [ ] **First impression.** Write down, in a sentence, what you think the product does and
      anything that confused you in the first minute. This matters more than any single tick.

---

## 3. Everyday work (Demo, 30 minutes)

### 3.1 Projects

- [ ] Click **Create project**, name it "Test project".
      Expect: a key is suggested (for example `TES`); the project opens.
- [ ] Try a key that is already used (`MBW`).
      Expect: an error under the field saying the key is taken; nothing else is lost.
- [ ] Create another project with **Start from a template** > "Client project".
      Expect: statuses Backlog, To do, In progress, Waiting on client, Done, and some starter
      tasks such as "Send proposal".
- [ ] In a project's **Settings**, archive it.
      Expect: it asks first; afterwards the project is read-only and can be unarchived.

### 3.2 Tasks in the list

- [ ] In a project, type a title in quick add and press **Enter**. Type another and press
      Enter again.
      Expect: both appear; the field stays ready for the next one.
- [ ] Quick add with shortcuts: `Call printer !high ^fri #urgent` (use a label that exists).
      Expect: the line under the field explains what will happen; the task gets High priority,
      Friday's date and the label, and the title is just "Call printer".
- [ ] Change a task's **status**, **priority** and **due date** straight from its row.
      Expect: the change shows at once and is still there after a page reload.
- [ ] Click a task title.
      Expect: the task opens in a panel at the side (full screen on a narrow window).
- [ ] Use **Group by** (status, priority, none) and **Columns** to hide and show columns.
      Expect: the list regroups; your column choice is kept after a reload.
- [ ] Tick three tasks' checkboxes.
      Expect: a bar at the bottom offers Status, Priority, Delete and Clear. Change their status,
      then click **Undo** in the message. All three go back.

### 3.3 The open task

- [ ] Edit the **title** and the **description** (try **bold**, a list and a link in the
      description, then the Preview tab).
      Expect: "Saving…" then "Saved"; the preview shows the formatting.
- [ ] Add two **subtasks**, tick one.
      Expect: progress shows "1/2" on the task's row and card.
- [ ] Add a **label**, set **Repeat** to weekly, and mark the task done.
      Expect: a new copy of the task appears in the project's first status, with the next due
      date and the same repeat.
- [ ] Write a **comment**, then edit it and delete it.
      Expect: edited comments say so; deleting asks first.
- [ ] Open **History**.
      Expect: every change you just made is listed.
- [ ] **Copy link**, open it in a new tab.
      Expect: the same task opens.
- [ ] **Duplicate** the task, then **Delete** the copy and click **Undo**.
      Expect: the copy comes back.
- [ ] Press the browser's **Back** button with a task open.
      Expect: the panel closes; you stay on the list.

### 3.4 Board

- [ ] Switch to **Board**. Drag a card to another column and to another place in its column.
      Expect: it lands where you dropped it and stays there after a reload.
- [ ] Use the card's **…** menu > **Move to**.
      Expect: the same result without dragging.
- [ ] Add a task with a column's **+** button.
      Expect: it appears in that column.

### 3.5 Finding things

- [ ] Type in the **search** field.
      Expect: the list narrows as you type; clearing it brings everything back.
- [ ] Filter by **Priority**, **Labels** and **Due date**, then copy the page address into a
      new tab.
      Expect: the new tab shows the same filtered list.
- [ ] With a filter on, open **Saved views** > Save view, name it, clear the filters, then choose
      the view.
      Expect: the filters come back, also after a reload.
- [ ] Open **Upcoming** in the sidebar.
      Expect: tasks due soon across all projects; ticking one marks it done (with Undo). The
      sidebar shows how many are overdue.
- [ ] Press **Ctrl+K** (Cmd+K on a Mac) and type a task key such as `MBW-3`.
      Expect: the command palette finds it; Enter opens it. A blue outline shows the search field
      has the keyboard.

### 3.6 Settings

- [ ] **Theme:** switch between System, Light and Dark.
      Expect: the whole app follows, and stays that way after a reload.
- [ ] **Labels:** rename one, change its colour, delete one.
      Expect: every task with the label follows; deleting says how many tasks use it.
- [ ] **Statuses** (in a project's settings): rename one, reorder by dragging, delete one.
      Expect: deleting asks where its tasks should go.
- [ ] **Download export.**
      Expect: one `.json` file downloads.

---

## 4. Keyboard only (Demo, 15 minutes)

Put the mouse away for this section.

- [ ] Press **Tab** from the top of the page.
      Expect: a "Skip to content" link first; then every control in a sensible order, each with
      a clearly visible blue outline.
- [ ] Press **?**.
      Expect: the list of keyboard shortcuts.
- [ ] In a project: **c** adds a task, **/** goes to search, **j** and **k** move between tasks,
      **Enter** opens one, **Esc** closes it.
- [ ] On the board: focus a card, press **Space** to pick it up, the arrow keys to move it,
      **Space** to drop it, or **Esc** to put it back.
      Expect: the move is announced and the card ends where you put it.
- [ ] In Settings, turn off **Use single-key shortcuts**, then press **c**.
      Expect: nothing happens; Ctrl+K and the arrow keys still work.

---

## 5. Things going wrong (Demo, 10 minutes)

- [ ] Submit forms with empty or too-long values (a project with no name, a label name that
      already exists).
      Expect: a message under the field that says what to fix; what you typed is kept.
- [ ] Edit a task description, and while it says "Saving…", try to close the tab.
      Expect: the browser asks whether to leave.
- [ ] Open a project address that does not exist (change the key in the address bar).
      Expect: a clear "not found" message with a way back, not a blank page.
- [ ] Very long text: a task title of 300 characters, a label with a very long word, a title in
      another script (for example Malayalam or Arabic).
      Expect: nothing overlaps or runs off the screen; long text is cut with "…" and shown in
      full in the task panel.

---

## 6. Looks and reading (Demo, 15 minutes)

- [ ] Go through every screen in **Light** and then **Dark**.
      Expect: all text is easy to read; nothing stays bright white in the dark theme.
- [ ] Zoom the browser to **200%** (Ctrl and +).
      Expect: everything still fits and works; no sideways scrolling except the board.
- [ ] Narrow the window to its smallest width.
      Expect: the sidebar becomes a menu button; the list stays usable.
- [ ] Note anything that looks out of place: uneven spacing, a word that sounds odd, a button
      whose label does not say what it does.

---

## 7. On your phone (Phone, 20 minutes)

Use both the demo and, if you can, the server.

- [ ] Open the app on the phone.
      Expect: the list view first; text large enough to read without zooming; tapping a field
      does not zoom the page.
- [ ] Add a task with the **bar at the bottom**.
      Expect: the bar stays above the phone's keyboard and home bar.
- [ ] Open a task.
      Expect: it fills the screen; closing it returns you to where you were.
- [ ] Open the **board**.
      Expect: one column at a time with a switcher at the top; you can move a card with **…** >
      **Move to**.
- [ ] Use **Filters** (one button beside the search).
      Expect: a sheet with every filter; closing it shows the filtered list.
- [ ] Turn the phone sideways and back.
      Expect: nothing breaks.
- [ ] Try the phone's **screen reader** (VoiceOver on iPhone, TalkBack on Android) on the list
      and one task.
      Expect: each item is read with a sensible name ("MBW-3, Design the home page, status To
      do…").

---

## 8. Leaving the demo (Demo, 5 minutes)

- [ ] **Settings > Demo data > Reset.**
      Expect: it asks first; then the sample projects are back and your changes are gone.
- [ ] Clear the browser's site data, then reopen the demo.
      Expect: a fresh demo.

---

## 9. Installing it (Server, 45 minutes)

Follow [docker/guides/own-computer.md](../docker/guides/own-computer.md) word for word. The goal
is to find anything in the guide that is unclear or wrong, so note every place you hesitated.

- [ ] Install Docker Desktop and start Plotstead as the guide says.
      Expect: http://localhost:3000 opens a **setup** page.
- [ ] Find the **setup token** as the guide explains, and create the first account.
      Expect: a wrong token is refused with a clear message; the right one creates the account
      and signs you in as the owner.
- [ ] Sign out and sign in again. Try a wrong password.
      Expect: "That email and password don't match", without saying which one was wrong.
- [ ] Repeat sections 3.1 to 3.3 briefly on the server.
      Expect: they behave as in the demo.
- [ ] **Restart:** stop and start Plotstead as the guide says (or restart the computer).
      Expect: everything is still there.
- [ ] **Back up:** make a database dump as in
      [docker/README.md, section 3](../docker/README.md#3-backups), and download an export in
      **Settings > Your data**.
      Expect: a `.dump` file and a `.json` file.

The next two steps need an empty installation. In the `docker` folder,
`docker compose down -v` removes Plotstead **and its data**, so only run it once both backups
above exist.

- [ ] **Load the demo's export:** run `docker compose down -v`, then follow "To load it into a new,
      empty installation" in [docker/README.md, section 3](../docker/README.md#3-backups) with
      the demo export from section 3.6.
      Expect: the demo's projects and tasks appear on the server.
- [ ] **Restore the dump:** run `docker compose down -v` again, then follow "To restore it into a
      fresh installation" in the same section with your `.dump` file.
      Expect: everything is as it was at the backup, and you can sign in as before.

---

## 10. Working as a team (Server, 30 minutes)

You need a second browser (or a private window) to play the second person.

- [ ] As the owner, open **Settings > Members > Invite someone**, choose "As a member", and copy
      the link.
      Expect: the link is shown once, with when it expires.
- [ ] Open the link in the private window and create the second account.
      Expect: the new person lands in the workspace and appears under Members as a member.
- [ ] Open the same link again.
      Expect: it is refused as already used.
- [ ] Create another invite and **revoke** it, then open it.
      Expect: refused.
- [ ] As the owner, **assign** a task to the member. As the member, open that task (search for
      its title) and comment on it.
      Expect: both people see the assignment and the comment after a reload.
- [ ] As the **member**, look for project settings, statuses, members management and export.
      Expect: they are not offered; the member can still add and edit tasks, labels and comments.
- [ ] As the owner, change the member to **admin**.
      Expect: the second person can now manage projects and members.
- [ ] As the owner, **remove** the member.
      Expect: it asks first; the second person is signed out and can no longer get in; their
      tasks and comments stay.
- [ ] Both people edit the **same task's description** at the same time, then save.
      Expect: the second person sees "This task was changed somewhere else after you started
      editing." with a choice of what to keep, and nothing is lost silently.

---

## 11. Optional: Render hosting (Server, 30 minutes)

Only if you want to check the one-click hosting. It creates a paid Render service, so delete it
afterwards.

- [ ] Follow [docker/guides/render.md](../docker/guides/render.md).
      Expect: the service starts, the address opens the setup page, and the setup token is under
      the service's Environment tab.

---

## 12. Reporting what you find

For each problem, open an issue at https://github.com/2001Aswin89/plotstead/issues (or note it
in a file) with:

1. **Where:** Demo, Server or Phone; browser and device.
2. **Section and step** in this plan (for example "3.4, second box").
3. **What you did**, step by step.
4. **What you expected** and **what happened** instead.
5. A **screenshot**, if it shows the problem.
6. **How bad:** blocks the work / annoying / cosmetic.

Do not include passwords, setup tokens or invite links in reports.

### Summary of a pass

| Section | Place | Browser / device | Date | Passed | Problems found |
|---|---|---|---|---|---|
| 2 First look | Demo | | | | |
| 3 Everyday work | Demo | | | | |
| 4 Keyboard | Demo | | | | |
| 5 Things going wrong | Demo | | | | |
| 6 Looks | Demo | | | | |
| 7 Phone | Phone | | | | |
| 8 Leaving the demo | Demo | | | | |
| 9 Installing | Server | | | | |
| 10 Team | Server | | | | |
| 11 Render | Render | | | | |
