# UI design: "Root line"

The agreed design for every Fesvebi screen. Read this file and open the matching screen before building any UI.
`docs/technical-design.md` decides what a page does; this folder decides how it looks and what it says.
If the two disagree, or a ticket disagrees with a screen, ask before building.

- `screens/*.png`: pictures of each screen (2x).
- `screens/*.html`: the same screens as plain HTML with exact sizes and the Georgian copy. Open them in a browser from a local checkout. They read their colours from `apps/web/src/app/globals.css`.
- `logo/`: the final logo for use outside the web app.

The HTML is a reference for sizes and copy, not code to paste: build with shadcn/ui, Tailwind theme classes and texts from `ka.json`. Everything in `[square brackets]`, and all amounts, dates and codes, is placeholder data.

## The idea

A lari grows a root, and the root is the path the money takes. The line always means the same thing:

| Line            | Meaning                             |
| --------------- | ----------------------------------- |
| Beet, dashed    | Money on its way, not confirmed yet |
| Leaf, solid     | Confirmed or done                   |
| Bark, thin dots | Still to come                       |

Rules that follow from it:

- Green means confirmed or done and nothing else. It is never a button, a link or a background for decoration.
- A pending pledge is never drawn as solid or green (AGENTS.md, invariant 5).
- Colour is never the only signal: every state also has text or an icon.
- Pages are white. Quiet panels are Parsnip. There is no dark theme.

## Colour

All colour values live in one place: the palette at the top of `apps/web/src/app/globals.css`. Below it, roles (`--primary`, `--border`, …) point at the palette, and components use only the roles through Tailwind classes. ESLint rejects raw colours in `apps/web/src`.

| Palette        | Use                                           | Tailwind class                  |
| -------------- | --------------------------------------------- | ------------------------------- |
| Beet           | Every action, money on its way                | `primary`                       |
| Beet deep      | Hover on Beet                                 | `primary-hover`                 |
| Leaf / Sage    | Confirmed or done / its soft background       | `confirmed` / `confirmed-muted` |
| Soil           | Text, footer, focus ring                      | `foreground`, `ring`            |
| Stone          | Secondary text                                | `muted-foreground`              |
| Bark           | Input borders, future steps                   | `input`                         |
| Rule           | Dividers, card outlines                       | `border`                        |
| Parsnip        | Quiet panels, sidebar                         | `muted`, `sidebar`              |
| Radish         | Soft Beet: collecting badge, active menu item | `accent`                        |
| Carrot / Peach | Errors and stopped rounds / warnings          | `destructive` / `warning-muted` |

**To change a colour everywhere:** change its value in the palette in `globals.css`. Buttons, links, badges, the logo in the header and the HTML screens here follow. `theme.spec.ts` fails if a text pair drops below WCAG AA or if the browser icon no longer matches. The files that cannot read CSS have to be updated by hand: `icon.svg`, `apple-icon.png` and `favicon.ico` in `apps/web/src/app/`, `logo/` here, and the emails: `palette.ts` and `logo.png` in `apps/api/src/modules/notifications/templates/`, which an API test compares with the web app. The PNG screens and the hex labels in `identity.html` and `components.html` are snapshots.

## Logo

The root network: one line that splits into many roots, like the path of the money. In the web app use `<LogoMark>` from `apps/web/src/components/logo.tsx` with the site name from `ka.json` next to it. Header size: 34 px mark, 24 px bold name (30 px on desktop). Do not recolour, rotate or outline it. On Beet or Soil use the white tile (`logo/lockup-on-beet.svg`).

## Type

Google Sans for everything, loaded with `next/font`. Emails load no font or other remote file, because that would tell a third party that the email was opened; they fall back to the system font. One exception: the backup codes of 2FA, and the field for one, use the monospaced font of the system, because Google Sans draws a capital I and a small l alike.

| Text          | Size and weight                                 |
| ------------- | ----------------------------------------------- |
| Home headline | 43 px phone, 74 px desktop, 700                 |
| Page title    | 32 to 36 px, 700                                |
| Section title | 20 to 26 px, 700                                |
| Reading text  | 17 px, 400; panels 16 px                        |
| Hints         | 15 px, Stone                                    |
| Money         | 700, `tabular-nums`, always through `formatGel` |

## Layout

- Phone first: 24 px side margins, one column. The screens are drawn at 390 px and must also work at 320 px.
- Desktop: 1120 px of content with 80 px side margins. Only the home and round pages have a desktop drawing. The other public pages keep the phone column, at most 640 px wide, under the desktop header.
- Panels: Parsnip sidebar with a Beet marker on the active item, content on white. On a phone the sidebar becomes the menu, tables become lists and dialogs become full pages (`school-pledge-confirm-phone`).
- Donors are addressed informally (შენ), school staff and operators formally (თქვენ).

## Components

See `screens/components.png` for all of them, with the texts for every round and donation status.

- **Button** (`components/ui/button.tsx`): pill. While its action runs it is `components/action-button.tsx`: faded and without effect, but it keeps the keyboard focus, which `disabled` would drop. `lg` 56 px for the main action of a public page, `default` 48 px, `sm` 44 px in panels. One filled button per view; the rest are `outline` or links. `destructive` is a Carrot outline.
- **Site header** (`components/site-header.tsx`): the links of `home-desktop`, the open page underlined in Beet, „სკოლები“ also on the page of a school or a round. Below 1024 px the button of `home` opens the same links under the logo, in one column on Parsnip (not drawn).
- **Home between phone and desktop** (not drawn): below 1280 px it is the phone screen, at most 640 px wide. While there are no schools, the line ends at the last step and the link „ყველა სკოლის ნახვა“ is not there.
- **Text pages** (not drawn): `/about`, `/privacy` and `/terms` are a page title and sections with 26 px titles, 32 px apart. Until the first round opens, `/about` and `/terms` say so above the sections.
- **Input**: 54 px high, 12 px radius, label above, hint or error below and tied to the field with `aria-describedby`. An error has an icon and text.
- **Textarea** (`components/ui/textarea.tsx`): the border, radius and text of the input, three rows high.
- **Card**: white, 16 px radius, 1 px Rule outline, no shadow.
- **Note** (`components/note.tsx`): Parsnip for information, Peach with an icon for warnings. The pages of a suspended school and its rounds open with a warning: „სკოლა დროებით შეჩერებულია და ახალ თანხას არ იღებს. უკვე მიღებული თანხის ანგარიში ისევ ჩანს.“
- **Signing in** (`login`): one filled button for the password; Google and the sign-in link are outline buttons. A user with 2FA gets the field for the code in place of the form, with a link to start again.
- **Registration and new password** (`register`, `forgot-password`, `reset-password`): one filled button; the result is a Note under it (not drawn). After the password is saved, or when the link is used or expired, a Note and one button take the place of the form: to `/login`, or to ask for a new link.
- **Login states** (not drawn): the result of an action is a Note under the filled button of `login`: Parsnip for the sent link, Peach for an expired link or a failed sign-in. A signed-in visitor sees the email and one outline button to sign out instead of the form. Above it an operator has a filled button: to the 2FA page until the session has passed it, and then to the panel.
- **Operator 2FA** (not drawn): the column of `login`. Setup is one page with three steps: the QR code with its key, the backup codes on Parsnip, and the field for the first code. Before it, a user with a password enters it in a field above the button that starts the setup. Later only the field, with an outline button to use a backup code instead. After the code the operator lands on the requested page, or else on `/operator/applications`.
- **File field** (`features/files/components/file-upload.tsx`): the dashed box of `school-application`. The upload starts as soon as a file is chosen. Below the box: the file name while it uploads, then the name with a Leaf check, or the error; the button becomes „სხვა ფაილის არჩევა“.
- **School settings** (not drawn): the sections of `school-round-terms` in one column, at most 640 px wide. The current logo, or a new one that is not saved yet, shows above the file field: 120 px, Rule outline, never cropped. „შენახვა“ is the only button; the result is a Note under it.
- **Table of people** (`features/school/components/people-table.tsx`): the table of `school-pledges`. Below 1024 px, or below 1280 px when its columns need more room (`/school/rounds`), it is a list: the person in bold, then every value with the title of its column in front, then the action. There a long value may break anywhere. In the table a code stays on one line, and an email gives way to the other columns.
- **School members** (not drawn): the table of members, then the pending invitations and the form to invite someone, each under a section title. The result of an action on a row is a Note above the first table; the result of the form is a Note under its button. Only the last action has a Note.
- **Donations of a round** (`school-pledges`): only for the accountant; the admin gets the Peach Note of a refusal instead of the list. The menu item „დონაციები“ leads to the round that collects money, or else to one in „გაიცემა სტიპენდია“, „შეჩერებულია“ or „გაუქმებულია“, in this order, and is not there without one. The page of every such round also has a link to its donations (not drawn). Below 1280 px the table is a list. A code searches in all statuses, so no status button is pressed then and every row says its status; choosing a status ends the search (not drawn). The hint of „ტრანზაქციის ID“ in the dialog starts with a sentence that the screen does not have: „ჩაწერეთ მხოლოდ ID და არა გამგზავნის სახელი, ანგარიში ან გადახდის დანიშნულება.“ A confirmed pledge has the received amount, the bank date and the ID of the transaction in place of the link. The last day is the end of the pledge or of the fundraising, whichever is first, as on the page of the donor. After a confirmation the row goes away and a Note above the search says so; the same with a Peach Note when the pledge was confirmed or cancelled meanwhile. A screen reader hears which list has loaded and how many rows it shows. The menu marks „დონაციები“ on this page of any round.
- **Ledger of a round** (not drawn): the link „ჩანაწერები“ on the page of `operator-round`, in every status, puts the table of `school-pledges` in its place, and the name of the round above the title leads back. Under the type of an entry is the code of the donation. The last column has „შესწორების შემდეგ“ with the amount when it was corrected, and the link „შესწორება“. A correction has the entry that it corrects and the reason there instead. A closed round, a correction and an entry that was taken back completely have no link. Below 1280 px the table is a list.
- **Ledger correction** (not drawn): the dialog of `school-pledge-confirm`. The recorded and the current amount are on Parsnip, as in `school-pledge-confirm-phone`, at every width. The amount is what changes, with a minus to take away; the hint for an expense says that it is written with a minus. The hint of the reason: „არ ჩაწეროთ დონორის ან ბავშვის სახელი ან სხვა ამოსაცნობი დეტალი.“ The Note says that the entry cannot be undone, and for a donation what happens at 0. After the correction a Note above the table says so. When the entry was corrected meanwhile, a Peach Note in the dialog says so and the current amount is the new one. When it was taken back completely meanwhile, also by a request whose answer was lost, the dialog closes and the Peach Note is above the table.
- **Question before an action** (`components/question-dialog.tsx`): the dialog of `school-pledge-confirm`, a full page below 640 px. The action is the wide button, a `destructive` one when it takes something away. A refusal is a Peach Note above the buttons. When no answer came to a correction or a confirmation, the Note says that it may have been saved. Below 640 px it has the sizes of `school-pledge-confirm-phone`.
- **Panel frame** (`components/panel-frame.tsx`): the sidebar of `operator-applications`. Below 1024 px it is the header of `school-pledge-confirm-phone`, and its button opens the sidebar as a menu under it. Without pages there is no navigation in it.
  The school panel shows the name of the school and the role there. A member of several schools also has a link „სკოლის შეცვლა“ under them.
- **School choice** (not drawn): a page title and the schools as outlined buttons in one column, the current one marked with text. It takes the place of the page when it is opened from the menu, and when the session has no school yet. Choosing a page in the menu or going back closes it.
- **Invitation** (not drawn): the column of `login`. A visitor gets one sentence and a filled button to `/login`. After signing in: the school and the role on Parsnip, the email, and the button to accept. An invitation that cannot be accepted is a Peach Note; under it, a button to the panel if it was accepted, or an outline button to sign in with another address.
- **List and detail** (`operator-applications`, `components/item-list.tsx`, `components/item-detail.tsx`): nothing is open until the operator chooses an item. The detail takes the focus as soon as an item is chosen, also while it loads; below 1024 px it opens under the list and scrolls into view. „მეტის ჩვენება“ moves the focus to the first new item. A longer list ends with an outline button „მეტის ჩვენება“.
- **Data that cannot be loaded** (`components/load-failure.tsx`): a Peach Note, and under it an outline button „თავიდან ცდა“ unless the API refused the request, because then trying again does not help.
- **Decision about an application**: while it is saved, its button says so. An error is a Peach Note under the buttons. The link to the letter works for a few minutes; when the page could not renew it in time, an outline button „ბმულის განახლება“ takes its place, with the error under it when that fails.
- **Reviewed application** (not drawn): instead of the note field and the buttons, the decision with its day (Leaf check or Carrot cross) and the note of a rejection.
- **Operator schools** (not drawn): the list and detail, with the status buttons „აქტიური“ and „შეჩერებული“. The detail has the status, the page address and the day the school was added, then sections with their titles: the form for the verified data with the only filled button, the members, the pending invitations, the form to invite an admin, and the button that suspends the school (`destructive`) or reactivates it (`outline`). People are a list here, not a table, because the card is too narrow for one.
- **Bank details** (not drawn): `/school/recipients` is a column of cards, at most 640 px wide, each with the name of the organization, the status and the rows of `operator-round`, and an outline button to change it. The only filled button adds new ones. The form takes the place of the list and has the sections of `school-round-terms`; for verified details it opens with a warning that a change takes the verification away. Verified details have the Leaf check and text of `operator-round`, the others a clock and Soil text. The account number is written in groups of four.
  The operator sees the same rows in the detail of the school, with an outline button that asks before it verifies them. When the school changes details that the operator has open, a Peach Note above them says so. In the list, a school with something to verify has a third line with a clock.
- **Rounds of a school** (not drawn): `/school/rounds` has the program (its name as a section title, the description and an outline button to change it), the table of `school-pledges` with the round, its status, goal and fundraising days, and the only filled button, which adds a round. The name of the round is a link to its page. Neither the name nor a day breaks inside; the fundraising days may take two lines. Only a draft has the link „შეცვლა“. The accountant sees the same without the buttons. Until the school has a program, its form takes the place of all this. The form opens with a warning Note: „პროგრამის სახელსა და აღწერას ყველა ნახავს. არ ჩაწეროთ ბავშვის სახელი ან სხვა ამოსაცნობი დეტალი.“
  The form of `school-round-terms` takes the place of the list, and the link „რაუნდები“ closes it. A warning Note above the section „შერჩევა“ says that the terms are public: „პირობებს ყველა ნახავს. არ ჩაწეროთ ბავშვის სახელი, კლასი, ოჯახის მდგომარეობა ან სხვა ამოსაცნობი დეტალი.“ Below 1280 px the card „რა მოხდება შემდეგ“ is under the form. When there is an earlier round without a next one, the section „თანხა“ also has the select „წინა რაუნდი“.
- **School search** (`schools`): an empty result takes the place of the list and of the panel under it. The text of `components` is for a search by name. Without a name (not drawn) the title is „ამ მუნიციპალიტეტში სკოლა ვერ მოიძებნა“ with the hint „აირჩიე სხვა მუნიციპალიტეტი.“, and without any filter „სკოლა ჯერ არ დამატებულა“. A longer list ends with an outline link „შემდეგი გვერდი“ (not drawn).
- **School without a logo** (not drawn): the Parsnip box of the logo with a school icon in Stone.
- **Temporary legal text** (not drawn): `/privacy` and `/terms` open with a warning Note under the page title until the final text is published: „ეს ტექსტი დროებითია. საბოლოო ვერსია პირველი რაუნდის გახსნამდე გამოქვეყნდება.“
- **Suspended school in its panel** (not drawn): every page opens with a warning Note that data can be read but not changed.
- **Stopped round** (not drawn): the page of a suspended or cancelled round opens with a warning Note: „რაუნდი შეჩერებულია.“ or „რაუნდი გაუქმებულია.“, then „მიზეზი:“ with the text. A cancelled round leaves out the terms that were never filled in. Its public page has no line: the dates are rows like the terms, because the steps were not taken.
- **Public round** (`round`, `round-desktop`): the desktop screen starts at 1280 px; below that it is the phone column. The description of the program is under the title (not drawn). The large amount is what the ledger has confirmed, with „დადასტურებულია 500,00 ₾-დან“ and the line under it. The line ends at the goal even when more was confirmed; the text has the whole amount. It begins with at least 1 % as soon as something is confirmed. Before the start (not drawn) the large amount is the goal and there is no line. Before the start, „შეგროვება დაიწყება“ with the day takes the place of the button. The goal stays on one line: a long amount gets smaller. The dates always have the year; inside a sentence it comes first, „2027 წლის 15 იანვარს“. A done step says so: „შეგროვება დაიწყო“, „შეგროვება დასრულდა“, „სტიპენდიის გაცემა დასრულდა“, „ნაშთის გადატანა ან დაბრუნება დასრულდა“.
- **Rounds on the page of a school** (`school`): a round that collects money or starts soon is a card, the others are rows. Only the card of a collecting round has the filled button; the others have an outline button or a link „რაუნდის ნახვა“. Without public rounds there is no section.
- **Reason for stopping a round** (not drawn): the question dialog with a textarea „მიზეზი“ and a warning Note above it: „მიზეზი საჯაროდ გამოჩნდება. არ დაწეროთ ბავშვის სახელი ან სხვა ამოსაცნობი დეტალი.“ When the operator cancels a draft or a round in review, another warning Note comes first, because its terms become public: „გაუქმებული რაუნდის პირობები საჯაროდ გამოჩნდება. თუ ტექსტში ბავშვის ამოსაცნობი დეტალი წერია, რაუნდს ნუ გააუქმებთ: დაუბრუნეთ სკოლას ან გაასწორებინეთ ტექსტი.“
- **Round in the school panel** (`school-round`): under the line of stages come the notes and then the 44 px buttons for what the role may do now; a change of status is a Note above the line. Below 640 px the line is vertical. A suspended round stands at the stage to which it returns, a cancelled one has no line. A returned draft shows a Peach Note „ოპერატორის შენიშვნა:“ with the text.
- **Sending a round for review** (`school-round-terms`): „შემოწმებაზე გაგზავნა“ saves the draft first. Empty terms are marked and nothing is sent. When the review refuses the round, the form stays open with a Peach Note that says what is missing.
- **Closing a round early** (not drawn): „შეგროვების დახურვა“ on `school-round` opens the question dialog: „შეგროვება ახლავე დაიხურება და ხელახლა ვეღარ გაიხსნება. უკვე დაწყებული დონაციები ძალაში რჩება.“
- **Rounds of all schools** (not drawn): `/operator/rounds` is the list of `operator-applications` with a status button for every round status, first the rounds to review. The page of `operator-round` takes the place of the list, and the link „რაუნდები“ closes it. Below 1280 px the card „გადაწყვეტილება“ is under the terms; it is gone when nothing can be decided. The terms also have the rows that the screen leaves out: „როგორ ნაწილდება“, „გადასახადი“, „დაბრუნება“, „საკომისიო“ and „წინა რაუნდი“. The deadlines and the end of the fundraising always have the year, its start only when that year is another one. The hint of the note for the school also says: „არ ჩაწეროთ ბავშვის სახელი ან სხვა ამოსაცნობი დეტალი.“ Bank details that are not verified have the clock of `/school/recipients`.
- **Suspended round for the operator** (not drawn): the filled button is „რაუნდის აღდგენა“, with a hint that names the status to which the round returns.
- **Approved round** in `operator-round` (not drawn): the note for the school and „სკოლისთვის დაბრუნება“ stay until fundraising starts.
- **Suggestions** (not drawn): the list and detail without the status buttons. The detail has the day and what the visitor filled in; an empty field has no row.
- **Application sent** (not drawn): the form of `school-application` gives way to a page title, one sentence and a Note with the address where the answer will come. A sent suggestion (`suggest-school`) shows only the title and the sentence, because nobody answers it.
- **Turnstile** (`components/turnstile-widget.tsx`): right above the submit button (on `donate`, above the bank fee note). The dashed box of the screens shows until Cloudflare's widget replaces it at the same size, 65 px high and full width; below 300 px of width it is the compact 150 × 140 px one. When it fails, waiting requests end with an error next to the button and the form keeps its data. The text inside the widget is Cloudflare's, which has no Georgian.
- **Donation** (`donate`, `donate-instructions`): the instructions take the place of the form and get the focus. A failed request is a Peach Note under the button. When the round takes no donations (not drawn), the title „დონაცია ახლა შეუძლებელია“, a Peach Note with the reason and a link to the round take the place of the form. While the bank details wait for the operator, the reason is „მიმღების საბანკო რეკვიზიტები მოწმდება. დონაცია შემოწმების შემდეგ გაგრძელდება.“, without the details themselves. The result of a copy button is a line of text under the details (not drawn). The hint of the public name has one more sentence than the screen: „არ ჩაწერო ბავშვის სახელი ან კლასი.“ The code never breaks at its hyphen, here and in the emails. Below 360 px the purpose is 19 px, so that „შემოწირულობა“ stays in one piece. The deadline is inside a sentence, so its year comes first. A treasury account has one more row, „სახაზინო კოდი“ (not drawn). When fundraising ends before the code expires, the deadline says „ამის შემდეგ შეგროვება სრულდება.“
- **Donation status** (`pledge-pending`, `pledge-confirmed`): the button „გადარიცხვის ინსტრუქცია“ puts the instructions of `donate-instructions` in place of the status, and their button leads back. While the bank details wait for the operator (not drawn), a Peach Note takes the place of the button: „მიმღების საბანკო რეკვიზიტები მოწმდება. ინსტრუქცია შემოწმების შემდეგ გამოჩნდება. მანამდე თანხა არ გადარიცხო.“ The same Note explains a suspended round and a suspended school (`pledgeStatus.blocked` in `ka.json`). Above it the step „შენ რიცხავ ბანკიდან“ then has no day and no text about the code. A cancelled round cannot come back, so its pending pledge looks like a cancelled one, with the title „რაუნდი გაუქმებულია“ and without the Note. Below the button stays „უკვე გადარიცხე? მეტი არაფერია საჭირო. დადასტურებას ელფოსტით შეიტყობ.“, because the school can still confirm the money. After the last day for the transfer the pledge looks expired at once, also before the scheduled job marks it. A round that was closed early keeps the button. An expired or cancelled pledge (not drawn) has two steps, with the line and the dots in Stone, and the second one says that nobody waits for the transfer any more. A confirmed pledge shows the amount that was received, also when another one was promised. Until #65 the button and the link „რაუნდის ანგარიში“ are „რაუნდის ნახვა“.
- **My donations** (`my-donations`): a confirmed pledge has the amount that was received, not the promised one. A cancelled pledge has the grey line of an expired one and „გაუქმებული“. Without donations (not drawn): „დონაცია ჯერ არ გაქვს.“ and the button „აირჩიე სკოლა“.
- **Root steps**: a vertical list of steps joined by the line above. Used on home, transfer instructions, pledge status and round dates; horizontal in panels for the round status.
- **Progress**: Leaf for the confirmed part, dots for the rest, a ring at the goal. Confirmed money only. Carried money is written separately, not added to the bar.

## Screens

| Screen                                                                                                                                                                           | Route                                  | Ticket                                                      |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------- | ----------------------------------------------------------- |
| [home](screens/home.png), [home-desktop](screens/home-desktop.png)                                                                                                               | `/`                                    | #38; school list #36                                        |
| [schools](screens/schools.png)                                                                                                                                                   | `/schools`                             | #36                                                         |
| [school](screens/school.png)                                                                                                                                                     | `/schools/[slug]`                      | #37; rounds #48, progress #52, news #67, post reporting #68 |
| [round](screens/round.png), [round-desktop](screens/round-desktop.png)                                                                                                           | `/rounds/[id]`                         | #48; progress #52                                           |
| [round-report](screens/round-report.png)                                                                                                                                         | `/rounds/[id]/report`                  | #65                                                         |
| [donate](screens/donate.png), [donate-instructions](screens/donate-instructions.png)                                                                                             | `/donate/[roundId]`                    | #50                                                         |
| [pledge-pending](screens/pledge-pending.png), [pledge-confirmed](screens/pledge-confirmed.png)                                                                                   | `/pledges/[code]`                      | #51                                                         |
| [my-donations](screens/my-donations.png)                                                                                                                                         | `/donor/donations`                     | #51                                                         |
| [login](screens/login.png)                                                                                                                                                       | `/login`                               | #24, #117                                                   |
| [register](screens/register.png)                                                                                                                                                 | `/register`                            | #117                                                        |
| [forgot-password](screens/forgot-password.png), [reset-password](screens/reset-password.png)                                                                                     | `/forgot-password`, `/reset-password`  | #117                                                        |
| [suggest-school](screens/suggest-school.png)                                                                                                                                     | `/suggest-school`                      | #35                                                         |
| [school-application](screens/school-application.png)                                                                                                                             | `/schools/apply`                       | #29                                                         |
| [not-found](screens/not-found.png)                                                                                                                                               | 404                                    | #38                                                         |
| [school-round-terms](screens/school-round-terms.png)                                                                                                                             | `/school/rounds`, create and edit form | #44                                                         |
| [school-round](screens/school-round.png)                                                                                                                                         | `/school/rounds/[id]`                  | #45; payouts #62, carry-over #63, refunds #64, closing #65  |
| [school-disbursement-confirm](screens/school-disbursement-confirm.png)                                                                                                           | dialog on the round                    | #62                                                         |
| [school-pledges](screens/school-pledges.png), [school-pledge-confirm](screens/school-pledge-confirm.png), [school-pledge-confirm-phone](screens/school-pledge-confirm-phone.png) | `/school/rounds/[id]/pledges`          | #52                                                         |
| [school-posts](screens/school-posts.png)                                                                                                                                         | `/school/posts`                        | #67                                                         |
| [operator-applications](screens/operator-applications.png)                                                                                                                       | `/operator/applications`               | #30                                                         |
| [operator-round](screens/operator-round.png)                                                                                                                                     | `/operator/rounds`                     | #46                                                         |
| [identity](screens/identity.png), [components](screens/components.png)                                                                                                           | logo, palette, type, components        | all                                                         |

### Not drawn: build from these

| Page                                     | Start from                                                   | Ticket                |
| ---------------------------------------- | ------------------------------------------------------------ | --------------------- |
| Operator 2FA, `/invite/[token]`          | `login`                                                      | #26, #31              |
| `/school` frame and dashboard            | sidebar of `school-round`                                    | #31                   |
| `/school/settings`, `/school/recipients` | form of `school-round-terms`                                 | #32, #34              |
| `/school/rounds`, the list               | table of `school-pledges`                                    | #44                   |
| `/school/members`                        | table of `school-pledges`, dialog of `school-pledge-confirm` | #33                   |
| `/operator/schools`                      | list and detail of `operator-applications`                   | #99; bank details #34 |
| `/operator/rounds`, the list             | list of `operator-applications`                              | #46                   |
| `/operator/suggestions`, reported posts  | list and detail of `operator-applications`                   | #35, #68              |
| Ledger correction                        | dialog of `school-pledge-confirm`                            | #54                   |
| Ledger entries of a round (operator)     | table of `school-pledges`, opened from `/operator/rounds`    | #54                   |
| `/school/audit`, `/operator/audit`       | table of `school-pledges`                                    | #70                   |
| Operator dashboard                       | cards of `school-round`                                      | #71                   |
| `/about`, `/privacy`, `/terms`           | type and margins of `round`                                  | #38                   |

## Changing the design

A PR that changes how a screen looks on purpose updates this folder too: the rule here, and the HTML and PNG of the screen if it is drawn.
