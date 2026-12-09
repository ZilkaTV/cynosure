# Proposal: Clan & Community system overhaul (with a clickable prototype)

**Prototype:** https://cynclan.com/development/clans (sample data only, nothing is sent to OpenFront; use "Reset demo" in the top strip to start over)
**Report with screenshots:** attached (PDF)

> Note: the prototype was built with the help of an AI coding assistant (Claude Code) and reviewed/directed by me. It is meant as a **design reference**, not as code to merge (it is React, the client is Lit). I will only write code for parts you approve.

## Why

Clans today have no ranking, no way to see how active a clan is, no application flow, and nothing that makes a clan feel like a team. Several open issues already ask for pieces of this (#6487 co-leader rank, #4942 ranked clan wars, #6258 donations/leaderboard buttons, #2978 clan stats search). This proposal puts them into one consistent picture so the pieces fit together. Everything is split into independent parts (see "Suggested order") so it can be approved, changed or rejected piece by piece.

## What the prototype shows

### 1. Clan browser
- Search by tag, **Sort by** (Elo is the default, also Members, Plutonium, Caps, Name) and a filter (All clans / **I meet the requirements** / Open / Invite only).
- A **Boosted clans** block on top, **max 5** boosted clans at the same time.
- Every row: Elo, Plutonium, Caps, cap tax, members/slots, open / invite-only / full pill.
- Lists are sorted by Elo, high to low, ties alphabetical.

### 2. Clan Elo
- Clans have an Elo that is shown in the list, on the overview and in the Hall of Fame.
- Per player: how much Elo each member earned for the clan (the parts add up to the clan's Elo).

### 3. Creating a clan
- All requirements are shown up front and checked live: not in a clan, enough Plutonium, name length, tag format (2–5 letters/numbers), name/tag not taken, no forbidden words. Errors appear under the field only when they apply.
- **Name and tag cannot be changed after creating the clan** (stated in the dialog).
- One clan per player.
- **7-day cooldown** after leaving a clan (no joining or creating), to stop clan hopping for Elo and Hall of Fame places. Leaving asks for confirmation and states the cooldown there.

### 4. Applications, rules and requirements
- Clans can set **rules** (title + explanation) and **requirements** (min. wins, min. prestige/level, optional message to the leaders).
- Prestige counts before level (Prestige 2, Level 5 beats Prestige 0, Level 70). The page shows each requirement as met / not met with the player's own value.
- Applying is a short form: the applicant sees the rules and requirements, adds a few details and a message, and the pending application stays on the clan page where it can be edited or withdrawn.

### 5. Inside a clan (members only)
- **Overview**, **Members** (wins/losses per mode, promote/demote for the leader), **Game history**, **Donations**.
- **Chat** with an emoji picker that uses the in-game emojis. Messages go through the same word filter as clan names.
- **Hall of Fame** with FFA Rating, 1v1, 2v2, Team Winscore and Clan Elo, for week / month / all time. It shows the **top 10** and, if you are not in it, **you below with your own number**.
- **Clan log:** who joined, who left, every rank change (who changed it, from → to), filterable.
- Chat, Hall of Fame and the clan log are **not public**: only members of that clan see them.

### 6. Managing a clan
- Member slots (+10 for 100 Plutonium, up to 100), logo and banner (unlocked once for 100 Plutonium each), **cap tax** (0–10 % per day / week / month), rules and requirements.
- A **roles and permissions** table (leader / officer / member) so everybody sees who may do what. This is meant to fit together with #6487.

### 7. Communities (a separate system next to clans)
- Follow instead of join, no member limit, any number of communities per player. Types: **Nations**, **Creator** (YouTube/Twitch links), **Others**.
- Communities have **no Elo** and are locked out of clan wars and the clan map; they get their own **community map** instead.
- They can have a cap tax, a boosted block (max 5) and the same chat.

## Open questions for the maintainers
1. Is the Elo of a clan meant to come from clan wars (#4942) or from all member games? The prototype uses sample numbers.
2. Are Plutonium costs (create 500, slots 100, logo/banner 100 each) in the right range? They are placeholders.
3. Should the clan log be visible to everyone in the clan or only to officers and the leader?
4. How should boosting work (price, duration, who can boost)? The prototype only caps it at 5.
5. Which parts need a backend change that I cannot do (Elo, boost, log, applications)?

## Suggested order (each part works without the others)
1. Browser: sort / filter / boosted block / Elo column (needs clan Elo from the backend).
2. Create dialog checklist, immutable name and tag, 7-day cooldown.
3. Rules, requirements and the application form.
4. Members-only tabs: Hall of Fame (top 10 + you), clan log, chat.
5. Roles and permissions table (together with #6487).
6. Communities (follow, no Elo, community map).

I am happy to split this into separate issues, reorder it or drop parts. I would start with the UI-only parts (2 and the layout of 1/4) so they can be reviewed in small PRs.
