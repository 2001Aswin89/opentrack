# Name candidates

**Decided on 2026-12-05: Plotstead.** The working name "OpenTrack" collided with other projects and a company (PLAN.md section 7), so these candidates were screened on 2026-10-22, and Plotstead, the first choice, was checked again on 2026-12-05 (still free on npm, GitHub and the web). The screen lowers the risk but is **not a trademark clearance**: before adopting a name, search the trademark registers listed under "Still to check" and, ideally, ask a trademark professional.

## What was checked

- **npm**: whether a package of that name exists.
- **GitHub**: whether an account or organisation of that name exists, and how many repositories use it in their name.
- **Web search**: products, companies or apps using the name, and close variants.
- **Domains**: whether the `.com`, `.org`, `.dev`, `.app` and `.io` names have DNS records (a rough sign of registration, not proof either way).

## Shortlist

| Name | Idea | npm | GitHub account | Web | Domains without DNS |
|---|---|---|---|---|---|
| **Plotstead** | A homestead for your plans: plot (a plan, a piece of land) + stead (a place of your own). Fits self-hosting. | free | free; no repositories | nothing found | .org, .dev, .app, .io (.com returned a server failure: unclear) |
| **Tendboard** | The board you tend. Says what it is. | free | free; no repositories | nothing found ("Workboard" and several "Tend" apps exist, spelled differently) | .org, .dev, .app, .io |
| **Steadwork** | Steady work, at home on your own server. | free | free; no repositories | nothing found (a "Steady" coordination app exists) | .org, .dev, .io |
| **Lanehouse** | Board lanes in your own house. | free | free; 1 small repository | nothing found ("Lane" workplace software and "Lanehub" exist) | .org, .dev, .app, .io |
| **Plotkeep** | Keep your plans; a keep is also a castle's stronghold. | free | free; 5 small repositories | nothing found | .org, .dev, .app, .io |

The logo mark (an open ring with a dot) does not depend on the name, so any of these keeps it.

**Suggested first choice: Plotstead.** It is the only candidate with no trace on GitHub, npm or the web, it is easy to say and spell, and it carries the product's promise (your plans, in a place you own).

## Ruled out in the screen

| Name | Why |
|---|---|
| HomeLane | An Indian interior-design company. |
| Kaarya, Karyam | Kaaryasthan, an existing open-source issue tracker, uses the Kaarya name; Karyam is common in repository names. |
| Orrery, Tondo, Roundel | Widely used; npm names taken. |
| Workfold, Pathlet, Taskwright, Workwright | npm names taken. |
| Ownlane, Hearthwork, Lanewise, Annulet, Workstead, Taskstead | GitHub accounts of those names exist. |
| Workloft | Free on npm and GitHub, but both `.com` and `.org` are registered. |

## Still to check, by the owner

1. Trademark registers, in Nice classes 9 (software) and 42 (software services): USPTO Trademark Search (United States), EUIPO eSearch (European Union), WIPO Global Brand Database (international), and the IP India public search (India).
2. Register the domain and the GitHub organisation as soon as a name is chosen.
3. Social and app-store names, if they will be used.

## The rename (2026-12-05)

Done before the first release, so nothing outside the repository had the old name yet: the product name (`app.name` in `src/messages/en.json`), the package and image names, every `PLOTSTEAD_` setting, the session cookie (`plotstead_session`), the browser storage keys (`plotstead.`), the Compose database and service names, the test base path `/plotstead`, the docs, and the brand files and screenshots (`npm run brand`, `npm run screenshots`). The demo had never been published, so no saved data was lost. Left for the owner: renaming the GitHub repository to `plotstead` (the links already point there; GitHub redirects the old address) and the trademark-register search above.
