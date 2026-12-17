# Settle: project plan

Settle is a self-hosted app for sharing expenses with friends and groups. This
page covers what we are building, the decisions behind it, and the build order.

- [architecture.md](architecture.md): how the code is organised and deployed
- [data-model.md](data-model.md): tables, splitting rules and balance rules
- [deployment.md](deployment.md): how to put it on a server
- [design-brief.md](design-brief.md): every screen and state, for designing mockups

## Features

| # | Feature | How it works in v1 | Phase |
|---|---|---|---|
| 1 | Sign up | Google login, by invite only. | 0, 1 |
| 2 | Invite by link | You create a link and send it yourself. The app sends no email. | 1 |
| 3 | Find people | By exact friend code, or by QR code. There is no name or email search. | 1 |
| 4 | Friend requests | Nobody becomes a friend until the invited person accepts. | 1 |
| 5 | One-to-one expenses | Between you and one friend, outside any group. | 2 |
| 6 | Split methods | Equal, percentage, or custom amounts. | 2 |
| 7 | Groups | Any member can add people from their own friends list. | 3 |
| 8 | Exclude people | Untick members when adding a group expense. | 3 |
| 9 | Settle up | Record a full or partial payment with one person. | 4 |
| 10 | Home page | Balances, things to do, spending by month, category and group, a group recap and awards. | After 4 |
| 11 | Categories | Guessed from the description. The person adding the expense can change it. | After 4 |

## Decisions

**Who can sign up**

- Settle is for personal use, so new people need an invite link from a member.
- Any member can create invite links.
- The emails listed in `OWNER_EMAILS` can sign up without one. That is how the
  first person gets in.
- The first person to sign up with a link claims it. Nobody else can use that
  link to sign up, even if the first person never accepts the friendship.

**Connecting people**

- An invite link works once, expires after 7 days, and can be revoked.
- Opening a link never creates a friendship by itself. The person signs in, sees
  who invited them, and presses Accept. That press is the required acceptance.
- Adding someone by code or QR sends a request, which they accept or decline.
- The QR code contains an ordinary link (`/add/<code>`), so a phone's camera app
  can open it. The app also has its own scanner.
- You can replace your friend code at any time. The old one stops working.
- You can remove a friend only when you are settled up. The expenses you shared
  are kept but can no longer be changed.

**Groups**

- Friends are added to a group directly, without a second acceptance.
- Group members need not be friends with each other. They can still share
  expenses and settle up.
- Any member can add or remove people. You can leave, or be removed, only when
  you are settled up with every other member. After that, expenses and payments
  that involve you in that group can no longer be changed or undone.

**Expenses**

- Each expense has one payer. The payer can be left out of the split, for
  example when buying something for other people.
- Only the person who added an expense can edit or delete it. Deleted expenses
  are hidden, not erased.
- Each expense has its own currency. Balances are kept per currency and never
  converted.

**Categories**

- The list is fixed: Food, Groceries, Travel, Rent, Bills, Shopping,
  Entertainment, Health and Other.
- The guess uses your own earlier choices first, then a list of words. It runs in
  the app, so it costs nothing and sends nothing to anyone.
- If too many expenses end up in Other, an AI model could guess those. We have
  not added one.

**Running it**

- Postgres runs on the same server as the app. DigitalOcean's managed database
  would cost about $15 a month more, and moving to it later is easy.

**Settling up**

- Settling records a payment made elsewhere (cash, UPI, bank transfer). The app
  does not move money.
- Either person can record it, and either can undo it. No confirmation needed.
- You cannot settle more than is owed.
- Settling with a person covers everything between you, across all shared groups
  and one-to-one expenses. You can also settle within a single group.

## Build order

Each phase ends with something usable, with tests passing.

### Phase 0: Scaffold

- Workspace, TypeScript, linting, tests and CI
- Local Postgres and database migrations
- Google login through Better Auth
- Typed API with one real endpoint, `GET /api/me`
- React app with shadcn/ui: login page, signed-in layout, profile with friend code

**Done when** you can sign in with Google locally and see your own friend code.

### Phase 1: Friends

- Invite-only sign-up
- Invite links: create, copy, revoke, accept
- Friend code: lookup, QR display, QR scanner, replace
- Requests: send, accept, decline, cancel. Remove a friend.

**Done when** two accounts can become friends by link, by code and by QR.

### Phase 2: One-to-one expenses

- Split calculation, with property-based tests
- Add, edit, delete and list expenses
- Balance with each friend

**Done when** both friends see the same expense and the same balance.

### Phase 3: Groups

- Create a group, add friends, leave, remove members
- Group expenses using all three split methods, with exclusions
- Who owes whom within the group

**Done when** a group of four can split an expense between three of them.

### Phase 4: Settle up

- Full and partial settlements, per person or per group
- Undo, and a combined history of expenses and payments

**Done when** settling in full brings every balance between two people to zero.

### Phase 5: Deploy to DigitalOcean

- Docker image, production Compose file, HTTPS through Caddy
- Nightly database backups stored off the server, and a tested restore
- Rate limits on login, friend-code lookup and invite acceptance

**Done when** the app runs on your domain and a backup has been restored once.

You can move this phase earlier. Deploying after Phase 1 makes it easier to test
QR scanning on real phones, because browsers allow camera access only on HTTPS.

## Not in v1

Email or push notifications, receipt photos, recurring expenses, currency
conversion, several payers on one expense, debt simplification, account
deletion, native mobile apps, and other login methods.
