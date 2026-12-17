# Settle: design brief

Design mockups for **Settle**, a web app for sharing expenses with friends and
groups. Developers will build directly from these mockups, so every screen and
every state listed here needs a frame.

This brief is complete on its own. It covers, in order: the product, the design
foundations, the rules for showing money, the sample data, the 17 screens, the
dialogs, and what to deliver.

> Changed since: wherever this brief or the mockups show a photo or initials, the
> app shows a monster drawn for that person instead. The app also opens on a new
> Home page with spending charts, the friends list has moved to its own tab, and
> expenses have categories.

## 1. The product

- Settle is a small private app for friends and family. It is not a commercial
  product: no marketing pages, pricing, ads or upsells.
- It records who paid for what and who owes whom. **It never moves money.**
  "Settling up" means recording a payment that already happened in cash, by UPI
  or by bank transfer. No screen may look like a payment checkout.
- Joining needs an invite link. The only login is Google.
- It is used mostly on phones, often while standing in a shop or restaurant.
  Adding an expense must be fast and work one-handed.

**Words to use.** Keep these the same everywhere.

| Use | Meaning | Avoid |
|---|---|---|
| Expense | Something one person paid for | Bill, transaction |
| Split | How an expense is divided | Share out, allocation |
| Payment | Money one person gave another to settle | Transfer, transaction |
| Settle up | The action of recording a payment | Pay, pay now |
| One-to-one | Between two friends, outside any group | Personal, direct |
| You owe / owes you | Direction of a balance | Debit, credit, plus, minus |
| Settled up | A balance of zero | Clear, nil |

Use "you" for the viewer and names for everyone else. Use "they" for a person,
never "he" or "she". Keep text short and plain.

## 2. Foundations

| Topic | Requirement |
|---|---|
| Platform | Responsive web app. No native app. |
| Sizes | Phone 390 × 844 first, then desktop 1280 × 800. Nothing may break at 360 wide. |
| Themes | Light and dark, following the system setting. There is no theme switch. |
| Components | shadcn/ui on Tailwind CSS 4. Use its standard components and adjust their style rather than inventing new ones. |
| Icons | Lucide |
| Font | Geist. Amounts use tabular figures so columns line up. |
| Current look | Neutral greys, near-black primary button, 10 px corner radius. You may propose an accent colour. |
| Accessibility | WCAG AA contrast, visible focus, touch targets of at least 44 × 44 px. |

**Navigation.** Two main sections, **Friends** and **Groups**, plus a prominent
**Add expense** action available from both. On a phone, use a bottom bar with
Add expense in the middle. On desktop, use the header, with content in a centred
column about 672 px wide. Your photo at the top right opens **Account** (Screen
17).
Screens deeper than these two have a back button and no bottom bar.

**States that apply to every screen.** Design each once as a shared pattern.

| State | Requirement |
|---|---|
| Loading | Skeletons in the shape of the content, not a spinner |
| Saving | The pressed button is disabled and shows progress. The form stays visible. |
| Success | A short toast, such as "Expense added" |
| Action failed | An error toast. Nothing the user typed is lost. |
| Offline | A slim banner: "You are offline. Changes cannot be saved." |

## 3. Showing money

Money is the heart of the app, so please define these as reusable components.

- Show the currency symbol and its usual decimals: `₹1,333.34`, `€20.00`,
  `¥500`. Yen has no decimals. Rupees use Indian grouping: `₹1,24,000.00`.
- **Never show direction by colour or a minus sign alone.** Always add words:
  "You owe ₹3,146.67" or "Owes you ₹133.33".
- "You owe" and "owes you" need clearly different styles. "You owe" is normal,
  so it must not look like an error.
- **Currencies are never added together or converted.** Someone can owe you
  rupees while you owe them euros, so every balance component must handle one,
  two and three currencies.

Balance component, all cases:

| ID | Case | Example |
|---|---|---|
| M-1 | You owe | You owe ₹3,146.67 |
| M-2 | Owes you | Owes you ₹133.33 |
| M-3 | Settled up, with past expenses | Settled up |
| M-4 | No expenses yet | No expenses yet |
| M-5 | Two currencies in opposite directions | Owes you ₹133.33 · You owe €20.00 |
| M-6 | Very long amount | You owe ₹12,34,56,789.00 |

## 4. Sample data

Use exactly this data, so every screen agrees and all the totals are correct. The
viewer is always **Asha Rao** (asha@example.com, friend code `7K2M-Q9XD`) unless
a state says otherwise. Today is 17 December 2026.

**People**

| Person | Relationship to Asha | Overall balance |
|---|---|---|
| Ben Okafor | Friend | You owe ₹3,146.67 |
| Chen Wei | Friend | Owes you ₹133.33, and you owe €20.00 |
| Diego Alvarez | Friend | Settled up |
| Maximiliana Featherstonehaugh-Cholmondeley | Friend. Tests long names. | No expenses yet |
| Priya Nair | Has sent Asha a friend request | None |
| Tom Becker | Asha has sent them a request | None |

Show some people with a photo and some with initials.

**Groups**

| Group | Members | Asha's balance |
|---|---|---|
| Goa trip | Asha, Ben, Chen, Diego | You owe ₹4,533.34 |
| Flat 4B | Asha, Ben | You are owed ₹1,700.00 |
| Lisbon weekend | Asha, Chen | You owe €20.00 |
| Book club | Asha, Diego | No expenses yet |

**Expenses and payments**

| Where | Date | What | Amount | Paid by | Added by | Split |
|---|---|---|---|---|---|---|
| Goa trip | 12 Dec | Villa | ₹24,000.00 | Ben | Ben | Equal: 4 people, ₹6,000.00 each |
| Goa trip | 13 Dec | Seafood dinner | ₹4,000.00 | Asha | Asha | Equal, **Diego left out**: Asha ₹1,333.34, Ben ₹1,333.33, Chen ₹1,333.33 |
| Goa trip | 14 Dec | Scooter rental | ₹3,000.00 | Chen | Asha | Percentage, **Diego left out**: Asha 40% ₹1,200.00, Ben 35% ₹1,050.00, Chen 25% ₹750.00 |
| Flat 4B | 1 Dec | Electricity | ₹2,400.00 | Asha | Ben | Equal: ₹1,200.00 each |
| Flat 4B | 3 Dec | Internet | ₹999.00 | Asha | Asha | Custom: Asha ₹499.00, Ben ₹500.00 |
| Lisbon weekend | 21 Nov | Museum tickets | €40.00 | Chen | Chen | Equal: €20.00 each |
| One-to-one, Ben | 28 Nov | Movie tickets | ₹800.00 | Ben | Ben | Equal: ₹400.00 each |
| One-to-one, Ben | 30 Nov | **Payment** | ₹400.00 | Asha to Ben | Asha | None |
| One-to-one, Ben | 10 Dec | Coffee | ₹360.00 | Ben | Ben | Equal: ₹180.00 each |
| One-to-one, Diego | 5 Dec | Taxi | ₹600.00 | Asha | Asha | Equal: ₹300.00 each |
| One-to-one, Diego | 6 Dec | **Payment** | ₹300.00 | Diego to Asha | Diego | None |

**Who owes whom in Goa trip:** Asha owes Ben ₹4,666.67. Chen owes Asha ₹133.33.
Chen owes Ben ₹4,950.00. Diego owes Ben ₹6,000.00. Total spent: ₹31,000.00.

**Asha and Ben, by place:** Goa trip, you owe ₹4,666.67. One-to-one, you owe
₹180.00. Flat 4B, owes you ₹1,700.00. Overall, you owe ₹3,146.67.

## 5. Screens

IDs such as 8c name one state. Please use them as frame names. Screens 1 to 6
already exist in a plain version and need a redesign. The rest are new.

### Screen 1: Login

**Purpose:** let an existing user in.

**Shows:** app name, one line ("Share expenses with friends and groups"), and
one button, "Continue with Google". There is no email or password.

| ID | State | Content |
|---|---|---|
| 1a | Default | As above |
| 1b | Opening Google | Button disabled, showing progress |
| 1c | No invite | "You need an invite to join. Ask a friend who uses Settle for a link, and open that link to sign up." Button still available. |
| 1d | Login failed | "Signing in did not work. Please try again." |

### How people connect

Screens 2 to 6 and 17 work together in two flows. Please design each flow as a
connected sequence as well as separate frames.

**Flow A: inviting someone who is new to Settle.** Asha invites Ben.

| Step | Who | What happens | State |
|---|---|---|---|
| 1 | Asha | Opens Friends and taps Add friend | 3a, 4a |
| 2 | Asha | Taps Create invite link | 4b |
| 3 | Asha | Copies the link and sends it in WhatsApp or any other app. Settle sends nothing itself. | 4e |
| 4 | Ben | Opens the link and sees who invited them | 2a |
| 5 | Ben | Taps Continue with Google and chooses an account | Google's own page |
| 6 | Ben | Comes back signed in and is asked about the friendship | 2b |
| 7 | Ben | Taps Accept and lands on Friends, with Asha in the list | 3g |
| 8 | Asha | Sees Ben in Friends the next time the list loads | 3a |

Other paths:

- At step 6 Ben taps **Not now**. Ben has an account but no friends (3b). Asha's
  open invite says "Someone signed up with it, but has not accepted yet" (4c).
- The link has expired, been used or been revoked (2c).
- Someone else already signed up with the link. They are sent to Login with the
  message that they need an invite (1c).
- Ben already uses Settle and is signed in. The link opens at step 6.

**Flow B: adding someone who already uses Settle.** Asha adds Tom, in person.

| Step | Who | What happens | State |
|---|---|---|---|
| 1 | Tom | Opens Account and shows the QR code | 17a, 17f |
| 2 | Asha | Opens Add friend and taps Scan QR code, or types the friend code | 4a, 5a |
| 3 | Asha | Checks it is the right person and sends a request | 6a |
| 4 | Asha | Sees Tom under "Waiting for an answer" | 3h |
| 5 | Tom | Sees the request on Friends and accepts or declines | 3e |
| 6 | Both | Are friends | 3a |

### Screen 2: Invite link

**Purpose:** the first thing a new person ever sees. It should feel personal and
trustworthy.

**Shows, from top to bottom**

1. App name, small
2. The inviter's photo, large
3. Title, such as "Asha Rao invited you to Settle"
4. One line of explanation
5. One clear main action

| ID | State | Title | Text | Actions |
|---|---|---|---|---|
| 2a | Not signed in | Asha Rao invited you to Settle | Settle keeps track of shared expenses. Sign in to accept. | Continue with Google |
| 2b | Signed in | Asha Rao wants to be friends | Friends can share expenses with each other. | Accept, Not now |
| 2c | Link no longer works | This invite no longer works | It may have expired, been used, or been cancelled. Ask your friend for a new link. | Go to Settle |
| 2d | Your own link | This is your own invite | Send this link to the friend you want to invite. It works once. | Go to Settle |
| 2e | Accepting | As 2b | As 2b | Accept is disabled and shows progress |

In 2c, do not show a photo or a name: the app does not say whose link it was.

### Screen 3: Friends (home)

**Purpose:** see at a glance who you owe and who owes you. This is the first
screen after signing in.

**Shows, from top to bottom**

1. Header: title "Friends", your photo (opens Account)
2. Overall totals per currency: you owe ₹3,146.67 and €20.00; you are owed
   ₹133.33
3. **Wants to be friends**, only when there are requests. Each row has a photo,
   a name, Accept and Decline. Declining does not tell the other person.
4. **Your friends**, in alphabetical order. Each row has a photo, a name and the
   overall balance. Tapping a row opens Screen 7.
5. **Waiting for an answer**, only when you have sent requests. Each row has a
   photo, a name and Cancel.
6. Button: Add friend. It must be easy to reach even with a long list.

The Friends tab shows a badge with the number of requests waiting for you.

| ID | State | Content |
|---|---|---|
| 3a | Normal | All the sample people |
| 3b | New user | No friends. Explain the first step and offer "Invite a friend". |
| 3c | Friends, but no expenses | Encourage adding the first expense |
| 3d | Everything settled | A calm "You are all settled up" |
| 3e | Only a request waiting | Priya Nair asks to be friends. No friends yet. |
| 3f | Loading | Skeleton |
| 3g | Just became friends | First friend in the list, with the toast "You are now friends" |
| 3h | Request just sent | Tom Becker under "Waiting for an answer", with the toast "Request sent" |
| 3i | Request has gone | Asha taps Accept, but the request was cancelled. Toast: "That request is no longer there." The row disappears. |
| 3j | Long list | 20 friends, scrolling |

**Friend row.** Please design these cases as one component:

| Case | Example |
|---|---|
| Photo, and no photo | A picture, or initials on a plain circle |
| One currency | You owe ₹3,146.67 |
| Two currencies | Owes you ₹133.33 · You owe €20.00 |
| Settled up | Settled up |
| Nothing yet | No expenses yet |
| Long name | Maximiliana Featherstonehaugh-Cholmondeley, with a balance still readable |

### Screen 4: Add friend

**Purpose:** connect with someone. There are two different situations, and people
must easily see which one is theirs.

- **They are new to Settle:** send them an invite link.
- **They already use Settle:** use a friend code or QR code.

**Shows, from top to bottom**

1. **Invite someone new.** Text: "They need a link to join Settle. Each link
   works for one person and lasts 7 days." Button: Create invite link.
2. The new link, once created: the link in a read-only field, a Copy button, and
   "Copy this link now. It will not be shown again." The button becomes "Create
   another link".
3. **Open invites**, only when there are some. Each row has the expiry date, a
   status and Revoke. Status is "Not used yet" or "Someone signed up with it, but
   has not accepted yet". The app cannot show who an unused link was meant for.
4. **Find someone on Settle.** A field for a friend code (example `7K2M-Q9XD`), a
   Find button, and "Scan QR code".
5. A link, "Show my code", which opens Account.

| ID | State | Content |
|---|---|---|
| 4a | Default | No open invites |
| 4b | Link just created | Link visible with Copy |
| 4c | Several open invites | Three rows showing both statuses |
| 4d | Invalid code typed | "That is not a friend code. Codes look like 7K2M-Q9XD." |
| 4e | Copied | Feedback after Copy |
| 4f | Invite revoked | The row disappears, and so does the link if it was showing |

### Screen 5: QR scanner

**Purpose:** scan a friend's code. Full screen on a phone, a dialog on desktop.

**Shows:** live camera image, a frame to aim with, a short hint and Close. It
moves on by itself when it finds a code.

| ID | State | Content |
|---|---|---|
| 5a | Scanning | Camera with frame |
| 5b | Waiting for permission | Before the browser's camera question is answered |
| 5c | Permission denied | "Camera access is blocked. Allow it in your browser settings, then try again." Offer typing the code instead. |
| 5d | No camera | "Could not start the camera." Offer typing the code instead. |

### Screen 6: Person found

**Purpose:** confirm it is the right person before sending a request. It opens
after entering a code, scanning, or opening a QR link.

**Shows:** photo, name and one action. Never their email address.

| ID | State | Text | Action |
|---|---|---|---|
| 6a | Not connected | "They will need to accept before you are friends." | Send friend request |
| 6b | They already asked you | "They already asked to be your friend." | Accept |
| 6c | You already asked them | "You have sent a request. They have not answered yet." | Go to friends |
| 6d | Already friends | "You are already friends." | Go to friends |
| 6e | Your own code | "This is your own code." | Go to friends |
| 6f | Nobody has this code | "Check it with your friend. They may have replaced it with a new one." | Try another code |

### Screen 7: Friend

**Purpose:** everything between you and one person.

**Shows**

- Photo, name and overall balance per currency
- Main actions: Settle up, Add expense
- Balance by place: one-to-one and each shared group. Tapping a group opens it.
- One-to-one history, newest first, grouped by month. Expenses show the
  description, date, who paid, the total, and what it means for you. Payments
  look clearly different from expenses.
- In a menu: Remove friend

| ID | State | Content |
|---|---|---|
| 7a | You owe, across several places | Ben |
| 7b | Two currencies, opposite directions | Chen |
| 7c | Settled up, with history | Diego. Settle up is hidden. |
| 7d | No expenses yet | Maximiliana, testing the long name |
| 7e | Zero overall, but not in each place | You owe ₹500.00 in one group and they owe you ₹500.00 in another. Explain this clearly. |
| 7f | Not a friend, only in a shared group | No one-to-one section. Offer Settle up but not Add expense. |
| 7g | Long history | "Load more" at the end |
| 7h | Loading | Skeleton |

### Screen 8: Add or edit expense

**Purpose:** record an expense in a few seconds. This is the most important
screen. The common case, an equal split paid by you, should need only an amount
and a description.

**Fields**

| Field | Details |
|---|---|
| With | One friend or one group. Already filled in when opened from a friend or group. |
| Amount | Large. Opens the number keypad on a phone. |
| Currency | Next to the amount. Starts with the last one used. |
| Description | Required. For example "Seafood dinner". |
| Paid by | Exactly one person. Starts with you. They can be left out of the split. |
| Date | Starts with today |
| Split | Summary such as "Equally between 4 people". Opens Screen 9. |

| ID | State | Content |
|---|---|---|
| 8a | Empty, opened from the main button | Nothing chosen yet |
| 8b | Choosing who it is with | Search across friends and groups |
| 8c | Filled in for a friend | Coffee with Ben |
| 8d | Filled in for a group | Seafood dinner, Diego left out |
| 8e | Choosing who paid | List of people, one choice |
| 8f | Choosing a currency | Searchable list |
| 8g | Missing or invalid fields | "Enter an amount", "Add a description" |
| 8h | Split does not add up | Save is blocked, with a way to fix the split |
| 8i | Editing | Same form, filled in. Buttons: Save changes and Delete. |
| 8j | Changed by you elsewhere | Saving fails because a newer version exists. "This expense was changed since you opened it." Action: Load the latest version. |
| 8k | No friends or groups yet | Explain, and link to Add friend |

### Screen 9: Split

**Purpose:** decide who is included and how much each person pays. A sheet over
Screen 8 on a phone; inline or a dialog on desktop.

**Shows:** the three methods (Equally, By percentage, Custom amounts), each person
with a checkbox to include or leave them out, and a running check at the bottom.

| Method | Each person's row | Running check |
|---|---|---|
| Equally | Checkbox, calculated amount | "₹1,333.33 per person" |
| By percentage | Checkbox, % field, calculated amount | "90% of 100%, 10% left" |
| Custom amounts | Checkbox, amount field | "₹3,500.00 of ₹4,000.00, ₹500.00 left" |

| ID | State | Content |
|---|---|---|
| 9a | Equally, everyone included | Villa, 4 people |
| 9b | Equally, one person left out | Seafood dinner. Diego is dimmed but easy to add back. |
| 9c | Uneven remainder | Asha pays ₹0.01 more. Add a short explanation. |
| 9d | Percentage, adds up | Scooter rental |
| 9e | Percentage, under and over | 90% and 110% |
| 9f | Custom, adds up | Internet |
| 9g | Custom, under and over | Money left over, and too much assigned |
| 9h | Nobody included | "Include at least one person." |
| 9i | Payer left out | Asha paid but is not included |
| 9j | Two people only | The one-to-one version |
| 9k | Large group | 15 people, scrolling, with the running check always visible |

Done is blocked until the split adds up.

### Screen 10: Expense

**Purpose:** see exactly how an expense was divided.

**Shows:** description, amount, date, group or friend, who paid, the split method,
each person's share, who was left out, who added it, and what it means for you
("You lent ₹2,666.66").

Only **the person who added** the expense can edit or delete it. This can differ
from who paid.

| ID | State | Content |
|---|---|---|
| 10a | You paid and added it | Seafood dinner. Edit and Delete shown. |
| 10b | Someone else paid and added it | Villa. No Edit or Delete. "Added by Ben". |
| 10c | You paid, someone else added it | Electricity. "Only Ben can edit this." |
| 10d | Percentage split | Scooter rental, showing percentages and amounts |
| 10e | You are not included | Diego's view of Seafood dinner: "You are not part of this expense." |
| 10f | Includes someone who left the group | Name shown with "left the group" |

### Screen 11: Groups

**Purpose:** see all groups and your balance in each.

**Shows:** group name, member photos, your balance, and "New group".

| ID | State | Content |
|---|---|---|
| 11a | Normal | The four sample groups |
| 11b | No groups yet | Explain what groups are for. Button: New group. |
| 11c | No groups and no friends | Adding a friend comes first |
| 11d | Loading | Skeleton |

### Screen 12: New group

**Purpose:** name a group and choose its members.

**Shows:** group name, and a searchable list of your friends to select. Friends
join straight away; they do not need to accept again.

| ID | State | Content |
|---|---|---|
| 12a | Empty | Create is disabled |
| 12b | Filled in | Name and three selected friends, easy to unselect |
| 12c | Name missing | "Give the group a name." |
| 12d | Search finds nobody | Offer Add friend |
| 12e | No friends yet | Explain, and link to Add friend |

### Screen 13: Group

**Purpose:** a group's expenses and balances.

**Shows**

- Group name, member photos, your balance
- Main actions: Add expense, Settle up
- **Expenses:** newest first, grouped by month, mixed with payments. Each row
  shows the description, who paid, the total, and your part: "You lent
  ₹2,666.66", "You borrowed ₹6,000.00" or "Not involved".
- **Balances:** who owes whom, for every pair that is not settled. Pairs that
  include you come first and have Settle up. Other pairs are for reading only.
- Total spent, per currency

| ID | State | Content |
|---|---|---|
| 13a | Expenses | Goa trip |
| 13b | Balances | Goa trip, all four pairs |
| 13c | No expenses yet | Book club |
| 13d | Everyone settled | Balances shows "Everyone is settled up" |
| 13e | You are settled, others are not | Only pairs without you remain |
| 13f | Two currencies | Balances and totals in ₹ and € |
| 13g | You are the only member | Offer Add people |
| 13h | Loading | Skeleton |

### Screen 14: Group members

**Purpose:** see and manage who is in the group.

**Shows:** each member with their balance in this group, Add people, Remove, and
Leave group. Members can share a group without being friends; show "Add friend"
next to them.

Any member can add or remove people. Someone can leave, or be removed, only when
they are settled up with every other member of the group.

| ID | State | Content |
|---|---|---|
| 14a | Normal | Goa trip |
| 14b | Adding people | Choose from your friends. Existing members are marked and cannot be selected. |
| 14c | Cannot leave yet | "Settle up before you leave." List what is open: you owe Ben ₹4,666.67, Chen owes you ₹133.33. |
| 14d | Cannot remove someone yet | Diego owes Ben ₹6,000.00 |
| 14e | All your friends are already members | Offer an invite link |

### Screen 15: Settle up

**Purpose:** record that a payment happened outside the app.

**Shows**

- Who paid whom, with both photos and an arrow. The direction is set by who owes
  and cannot be changed.
- What it covers: everything between you (the default) or one group
- Amount, starting with the full balance. It can be less but not more.
- How the payment is divided between places
- The balance left afterwards
- A reminder that Settle only records the payment
- Button: Record payment

The other person does not have to confirm.

| ID | State | Content |
|---|---|---|
| 15a | Full payment, several places | Asha pays Ben ₹3,146.67. Goa trip ₹4,666.67, one-to-one ₹180.00, minus ₹1,700.00 that Ben owes in Flat 4B. |
| 15b | Partial payment | ₹2,000.00, all going to Goa trip. Left afterwards: ₹1,146.67. |
| 15c | One group only | Goa trip, ₹4,666.67 |
| 15d | They paid you | Chen pays Asha ₹133.33 |
| 15e | Amount too high | "You owe ₹3,146.67. Enter that amount or less." |
| 15f | Two currencies | Choose which currency first. One payment uses one currency. |
| 15g | Balance changed meanwhile | "The balance has changed. Check the new amount." |
| 15h | Choosing a person | Opened from a group where you owe several people |
| 15i | Recorded | Confirmation with the new balance |

15a is the hardest idea in the app. Show the result first and keep the breakdown
available for people who want it.

### Screen 16: Payment

**Purpose:** look at a recorded payment, or undo it.

**Shows:** who paid whom, amount, date, what it covered, who recorded it, and
Undo. Either person can undo it. Payments cannot be edited.

| ID | State | Content |
|---|---|---|
| 16a | You recorded it | ₹400.00 to Ben |
| 16b | The other person recorded it | ₹300.00 from Diego. "Recorded by Diego". |
| 16c | Covers several places | Breakdown as in 15a |

### Screen 17: Account

**Purpose:** show your code so a friend can add you, and sign out. People will
hold this screen up for someone else to scan, so the QR code is the main element.

**Opens from:** your photo at the top right of Friends and Groups, and "Show my
code" on Add friend.

**Shows, from top to bottom**

1. Back button and the title "Account"
2. Your photo (large), name and email. These come from your Google account and
   cannot be edited in Settle, so do not show an edit button.
3. **Your friend code** card:
   - The QR code, large. Tapping it opens the enlarged view (17f).
   - The friend code in large, evenly spaced characters: `7K2M-Q9XD`
   - Text: "Show this to someone who already uses Settle. You decide whether to
     accept them."
   - Copy code
   - Replace code, as a quiet action. It asks for confirmation (D-4).
4. A pointer for people who are not on Settle yet: "Friend not on Settle? Send an
   invite link." It opens Add friend.
5. Sign out, at the bottom, clearly separate

**QR code rules**

- Always dark on white with a white margin, in both themes. Scanners often fail
  on inverted codes.
- At least 200 × 200 px on a phone
- No logo or decoration inside the code
- It opens a link ending in `/add/7K2MQ9XD`, so a phone's normal camera app works
  too

**Codes** are 8 characters, shown as two groups of 4. They use digits and capital
letters but never I, L, O or U, because those are easy to misread. Use a font in
which 0, 8 and B look clearly different.

| ID | State | Content |
|---|---|---|
| 17a | Normal | Asha Rao, asha@example.com, with a photo |
| 17b | No photo | Initials instead |
| 17c | Long name and email | Maximiliana Featherstonehaugh-Cholmondeley, maximiliana.featherstonehaugh@example.com |
| 17d | Code copied | Feedback after Copy |
| 17e | Code replaced | A new code and QR code, with the toast "Your friend code was replaced" |
| 17f | Enlarged QR code | Full screen on white: your name, the QR code as large as possible, the code below it, and Close |
| 17g | Signing out | Button disabled, showing progress |
| 17h | Loading | Skeleton |

### Shared pages

| ID | Item | Content |
|---|---|---|
| S-1 | Page not found | Also used when someone has no access. Button: Go home. |
| S-2 | Something went wrong | Button: Try again |
| S-3 | Session ended | "Please sign in again" |

## 6. Confirmation dialogs

Each has Cancel and a button that names the action. Never use "OK" or "Yes".

| ID | Action | Message |
|---|---|---|
| D-1 | Remove friend | Remove Diego Alvarez? You can add them again later. |
| D-2 | Remove friend, not settled | You cannot remove Ben yet. Settle up first. (Only a Close button) |
| D-3 | Revoke invite | The link will stop working. |
| D-4 | Replace friend code | Your current code and QR code will stop working. Your friends stay your friends. |
| D-5 | Delete expense | Delete "Seafood dinner"? Balances will change for everyone in it. |
| D-6 | Leave group | Leave Book club? A member can add you again. |
| D-7 | Remove member | Remove Diego from Book club? |
| D-8 | Undo payment | Undo this ₹400.00 payment? The balance will go back to what it was. |
| D-9 | Leave an unfinished expense | Discard this expense? |

## 7. What to deliver

1. **Every state above at phone size in the light theme**, with its ID as the
   frame name.
2. **Desktop size** for states 2a, 3a, 4b, 7a, 8d, 9b, 10a, 11a, 13a, 13b, 15a and
   17a.
3. **Dark theme** for states 2a, 3a, 8d, 9e, 13b, 15a and 17a.
4. **A component sheet:** balance, amount field, person row, expense row, payment
   row, group row, split row with running check, empty state, banner, toast and
   skeletons. Show every variant, including hover, focus, disabled and error.
5. **Design values:** colours for both themes using shadcn's variable names
   (`--background`, `--primary`, `--muted` and so on), plus any new ones for "you
   owe" and "owes you". Include type sizes, spacing and corner radius.
6. **Short notes** wherever behaviour is not obvious: what scrolls, what stays
   fixed, what opens as a sheet, and how long text is cut off.

**Not part of this version, so please leave out:** notifications, receipt photos,
recurring expenses, categories, charts, currency conversion, several payers on
one expense, automatic debt simplification, comments, and paying inside the app.
