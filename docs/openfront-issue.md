## Purpose

Make clans something players come back to: give them a ranking, a way to apply, visible activity and a clear separation from large communities.

---

## Objectives

- Clan browser with sorting (Elo by default), filters and a boosted block (max. 5)
- Clan Elo (start value 1500) and a members-only Hall of Fame
- Application flow with clan rules and requirements
- Members-only clan log (joins, leaves, rank changes) and chat
- Communities as a separate system: follow instead of join, no Elo, own community map

---

## Description

I built a clickable prototype of the proposed clan and community windows (sample data only, nothing is sent to OpenFront):

**Prototype:** https://cynclan.com/development/clans ("Reset demo" in the top strip starts over)
**Full proposal:** https://github.com/ZilkaTV/cynosure/blob/master/docs/openfront-clan-proposal.md

It is a design reference, not code to merge (the prototype is React, the client uses Lit). It was built with the help of an AI coding assistant (Claude Code) under my direction. I will only write code for parts you approve.

### Communities (a separate system next to clans)
- **Follow instead of join:** no member limit, any number of communities per player.
- **Types:** Nations, Creator (with YouTube / Twitch links) and Others, with a filter in the browser.
- **No Elo.** Communities are locked out of clan wars and the clan map and get their own **community map** instead.
- They have their own boosted block (max. 5), a cap tax, and chat and Hall of Fame for followers only.
- The owner manages tax, logo, banner and links.

Suggested order, each part works on its own:
1. Browser: sort, filter, boosted block, Elo column (needs clan Elo from the backend)
2. Create dialog checklist, fixed name and tag, 7-day cooldown with a confirmation when leaving
3. Rules, requirements and applications
4. Members-only tabs: Hall of Fame (top 10 plus your own place), clan log, chat
5. Roles and permissions (together with #6487)
6. Communities

Related issues: #6487, #4942, #6258, #2978

Questions for the maintainers:
- Should a clan's Elo come from clan wars (#4942) or from all member games?
- Which of these parts would you accept from an outside contributor, and which need the backend team?
- Is it better to split this into one issue per part?

---

## Screenshots

### Clans

**Clan browser: sort, filter, boosted block**
![Clan browser: sort, filter, boosted block](https://raw.githubusercontent.com/ZilkaTV/cynosure/master/docs/images/clan-proposal/01-browser.jpg)

**Clan page with the members-only tabs**
![Clan page with the members-only tabs](https://raw.githubusercontent.com/ZilkaTV/cynosure/master/docs/images/clan-proposal/02-clan.jpg)

**Create a clan: requirements checked live**
![Create a clan: requirements checked live](https://raw.githubusercontent.com/ZilkaTV/cynosure/master/docs/images/clan-proposal/03-create.jpg)

**Application form for an invite-only clan**
![Application form for an invite-only clan](https://raw.githubusercontent.com/ZilkaTV/cynosure/master/docs/images/clan-proposal/04-apply.jpg)

**Hall of Fame: top 10 plus your own place**
![Hall of Fame: top 10 plus your own place](https://raw.githubusercontent.com/ZilkaTV/cynosure/master/docs/images/clan-proposal/05-hall-of-fame.jpg)

**Clan log: joins, leaves, rank changes**
![Clan log: joins, leaves, rank changes](https://raw.githubusercontent.com/ZilkaTV/cynosure/master/docs/images/clan-proposal/06-clan-log.jpg)

**Manage: requirements and roles / permissions**
![Manage: requirements and roles / permissions](https://raw.githubusercontent.com/ZilkaTV/cynosure/master/docs/images/clan-proposal/07-roles.jpg)

### Communities

**Community browser: boosted block, filter, no Elo**
![Community browser: boosted block, filter, no Elo](https://raw.githubusercontent.com/ZilkaTV/cynosure/master/docs/images/clan-proposal/08-communities.jpg)

**Creator community: YouTube and Twitch, followers, cap tax**
![Creator community: YouTube and Twitch, followers, cap tax](https://raw.githubusercontent.com/ZilkaTV/cynosure/master/docs/images/clan-proposal/09-community.jpg)

---

## Assignment

- [ ] I'd like to be assigned to this issue and work on it myself
