## Purpose

Make clans something players come back to: give them a ranking, a way to apply, a place to talk, visible activity and a clear separation from large communities.

---

## Objectives

- Clan browser with sorting (Elo by default), filters and a boosted block (max. 5)
- Clan Elo (start value 1500) and a members-only Hall of Fame
- Applications with clan rules and requirements
- Members-only chat and clan log (joins, leaves, rank changes)
- Clan management with cap tax, member slots and a clear roles table
- Communities as a separate system: follow instead of join, no Elo, own community map

---

## Description

I built a clickable prototype of the proposed clan and community windows (sample data only, nothing is sent to OpenFront):

**Prototype:** https://cynclan.com/development/clans ("Reset demo" in the top strip starts over)
**Full proposal:** https://github.com/ZilkaTV/cynosure/blob/master/docs/openfront-clan-proposal.md

It is a design reference, not code to merge (the prototype is React, the client uses Lit). It was built with the help of an AI coding assistant (Claude Code) under my direction. I will only write code for parts you approve.

---

## Clans

### Clan browser
- Search by tag, **Sort by** (Elo by default, also Members, Plutonium, Caps, Name) and a filter (All clans / I meet the requirements / Open / Invite only).
- A **Boosted clans** block on top, max. 5 at the same time.
- Every row shows Elo, Plutonium, caps, cap tax, members / slots and the status.

**Sort, filter and the boosted block**
![Sort, filter and the boosted block](https://raw.githubusercontent.com/ZilkaTV/cynosure/master/docs/images/clan-proposal/01-browser.jpg)

**The other clans, sorted by Elo, with open / invite only / full**
![The other clans, sorted by Elo, with open / invite only / full](https://raw.githubusercontent.com/ZilkaTV/cynosure/master/docs/images/clan-proposal/10-browser-rest.jpg)

### Creating a clan
- All requirements are checked live: not in a clan, no cooldown, 500 Plutonium, name and tag rules, no forbidden words.
- **Name and tag cannot be changed afterwards.** One clan per player.

**Create a clan**
![Create a clan](https://raw.githubusercontent.com/ZilkaTV/cynosure/master/docs/images/clan-proposal/03-create.jpg)

### Rules, requirements and applications
- Clans set **rules** and **requirements** (wins, prestige / level, message to the leaders). Prestige counts before level.
- A clan you are not in shows no chat, no Hall of Fame and no log.
- Invite-only clans take a short application; it stays on the clan page and can be edited or withdrawn.

**A clan you are not in**
![A clan you are not in](https://raw.githubusercontent.com/ZilkaTV/cynosure/master/docs/images/clan-proposal/11-not-a-member.jpg)

**Application form**
![Application form](https://raw.githubusercontent.com/ZilkaTV/cynosure/master/docs/images/clan-proposal/04-apply.jpg)

**Your pending application**
![Your pending application](https://raw.githubusercontent.com/ZilkaTV/cynosure/master/docs/images/clan-proposal/12-pending.jpg)

### Inside your clan (members only)

**Overview with the members-only tabs**
![Overview with the members-only tabs](https://raw.githubusercontent.com/ZilkaTV/cynosure/master/docs/images/clan-proposal/02-clan.jpg)

**Donate, Boost, Manage, Clan shop, Leave**
![Donate, Boost, Manage, Clan shop, Leave](https://raw.githubusercontent.com/ZilkaTV/cynosure/master/docs/images/clan-proposal/13-buttons.jpg)

**Members:** wins and losses per player; the leader can promote and demote.

**Member list (leader view)**
![Member list (leader view)](https://raw.githubusercontent.com/ZilkaTV/cynosure/master/docs/images/clan-proposal/14-members.jpg)

**Chat:** only for clan members, with the in-game emojis and the same word filter as clan names.

**Clan chat**
![Clan chat](https://raw.githubusercontent.com/ZilkaTV/cynosure/master/docs/images/clan-proposal/15-chat.jpg)

**Hall of Fame:** FFA Rating, 1v1, 2v2, Team Winscore and Clan Elo, for week / month / all time. Top 10, and below it your own place if you are not in it. Clan Elo shows how much Elo each player earned for the clan.

**Categories and periods**
![Categories and periods](https://raw.githubusercontent.com/ZilkaTV/cynosure/master/docs/images/clan-proposal/16-hall-of-fame.jpg)

**Top 10 plus your own place**
![Top 10 plus your own place](https://raw.githubusercontent.com/ZilkaTV/cynosure/master/docs/images/clan-proposal/05-hall-of-fame.jpg)

**Clan log:** who joined, who left and every rank change.

**Clan log**
![Clan log](https://raw.githubusercontent.com/ZilkaTV/cynosure/master/docs/images/clan-proposal/06-clan-log.jpg)

### Leaving a clan
- Leaving asks for confirmation.
- Then there is a **7-day cooldown**: no joining and no creating. It stops clan hopping for Elo and Hall of Fame places.

**Confirmation before leaving**
![Confirmation before leaving](https://raw.githubusercontent.com/ZilkaTV/cynosure/master/docs/images/clan-proposal/17-leave.jpg)

**Joining is blocked during the cooldown**
![Joining is blocked during the cooldown](https://raw.githubusercontent.com/ZilkaTV/cynosure/master/docs/images/clan-proposal/18-cooldown.jpg)

### Managing a clan
- Member slots (+10 for 100 Plutonium, up to 100), **cap tax** (0 to 10 % per day / week / month), rules, requirements, logo and banner.
- A **roles and permissions** table (fits together with #6487).

**Slots, treasury, cap tax and rules**
![Slots, treasury, cap tax and rules](https://raw.githubusercontent.com/ZilkaTV/cynosure/master/docs/images/clan-proposal/19-manage.jpg)

**Requirements, logo / banner and roles**
![Requirements, logo / banner and roles](https://raw.githubusercontent.com/ZilkaTV/cynosure/master/docs/images/clan-proposal/07-roles.jpg)

---

## Communities (a separate system next to clans)
- **Follow instead of join:** no member limit, any number of communities per player.
- **Types:** Nations, Creator (with YouTube / Twitch links) and Others.
- **No Elo.** Communities are locked out of clan wars and the clan map and get their own **community map** instead.
- Own boosted block (max. 5), cap tax, and chat and Hall of Fame for followers only.
- The owner manages tax, logo, banner and links.

**Community browser**
![Community browser](https://raw.githubusercontent.com/ZilkaTV/cynosure/master/docs/images/clan-proposal/08-communities.jpg)

**Creator community**
![Creator community](https://raw.githubusercontent.com/ZilkaTV/cynosure/master/docs/images/clan-proposal/09-community.jpg)

**Community map (placeholder in the prototype)**
![Community map (placeholder in the prototype)](https://raw.githubusercontent.com/ZilkaTV/cynosure/master/docs/images/clan-proposal/20-community-map.jpg)

---

## Moderation
- Clan names and tags go through a word filter (hate symbols, slurs, insults in English and German).
- Clans and communities can be reported, like players.

**Report dialog**
![Report dialog](https://raw.githubusercontent.com/ZilkaTV/cynosure/master/docs/images/clan-proposal/21-report.jpg)

---

## Suggested order (each part works on its own)
1. Browser: sort, filter, boosted block, Elo column (needs clan Elo from the backend)
2. Create dialog checklist, fixed name and tag, leave confirmation and cooldown
3. Rules, requirements and applications
4. Members-only tabs: Hall of Fame, clan log, chat
5. Roles and permissions (together with #6487)
6. Communities

Related issues: #6487, #4942, #6258, #2978

Questions for the maintainers:
- Should a clan's Elo come from clan wars (#4942) or from all member games?
- Which of these parts would you accept from an outside contributor, and which need the backend team?
- Is it better to split this into one issue per part?

---

## Assignment

- [ ] I'd like to be assigned to this issue and work on it myself
