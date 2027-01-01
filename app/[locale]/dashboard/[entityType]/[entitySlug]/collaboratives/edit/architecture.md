# Collaborative editor: Resources

> Part of feature: **collaborative-resources** · siblings: DataSpaceBackend/api/schema/collaborative_architecture.md

## Overview

The Content step of the Collaborative editor shows one Resources card. A provider searches published datasets, use cases, publications and events in one box, connects them, creates new ones in a drawer, and removes them. It replaced two cards that knew only datasets and use cases and saved by replacing the whole list, which could undo a change made in another tab.

The other steps (About, People, Review) are older and are described here only where they touch resources.

## Submodule map

| Submodule                    | Opened by                                                   |
| ---------------------------- | ----------------------------------------------------------- |
| Resources card               | `/dashboard/<type>/<slug>/collaboratives/edit/<id>/content` |
| Add Resource drawer          | The Add Resource button on the card                         |
| Create and publish a dataset | Create Dataset in the drawer                                |
| Review text                  | `/dashboard/<type>/<slug>/collaboratives/edit/<id>/publish` |

---

## Submodule: Resources card

### Trigger

The page loads the Collaborative with the `CollabDetails` query. All editor steps share that query's cache entry, so a change here also updates the stepper and the Review page.

### Business use case

Find, connect, view and remove the items that belong to a Collaborative, whatever their kind.

### Flow (English)

1. Load the Collaborative. Show a spinner, then the card, or an error with Try again.
2. If it is not a draft, or it is in review and this person may not publish, show the connected items with View links only, and a line that says why. The backend refuses those link changes.
   - Add Resource also waits for `canPublishHere`, because the drawers either publish or submit. A failed check shows Try again.
   - A draft that is waiting for an admin, or was sent back, says **In review** or **Changes requested** in place of **Draft**.
3. When text is typed, wait 300 ms and search the four kinds at the same time. Each kind has its own request and cache entry.
4. With All, list the first three of each kind. With one kind chosen, list all loaded results and offer Load more.
5. Leave out items that are already connected. If that empties the list while the server has more, offer Load more and not "No matches found."
6. If one kind fails, name it with its own Try again, and list the others.
7. A click connects one item, loads the Collaborative again, clears the box and returns the focus to it.
8. The bin removes one item and moves the focus to Add Resource.

Decisions:

- A row key is the kind and the id together. Use case ids are small numbers and can equal another kind's id.
- View opens the public page. A draft opens its editor or publish step, because its public page is a 404.
- The groups keep the element ids `datasets` and `use-cases`, and add `publications` and `events`. A link to a kind with nothing connected lands on the card (`resources`).
- Search answers are not kept after the box is cleared, because items are created and removed on the same page.

### Helpers

All are feature-scoped (tier 2).

- `components/resources/resource-rows.ts`: turns any item into a row, groups connected items, builds the search address, reads a result page (throws on an answer that is not one), and decides what the list shows.
- `collaborative-summary.ts`: says whether the Content step is complete and writes the Review text. Its `errorMessage` shows only what the server said, because the GraphQL client adds the whole request to its own message.
- `ResourceSearch`, `ConnectedResources`, `ResourceTile`: display only.

### Data model

Reads `datasets`, `useCases`, `publications` and `events` of `TypeCollaborative`. Writes links only, one at a time, with the add and remove mutation of each kind (`CollaborativeLinkMutations` in `wizard-documents.ts`).
Search reads `/api/search/dataset|usecase|publication|event/`. An event has `name` and `location` where the others have `title` and `geographies`.

### Indexing & performance

Four search requests for each pause in typing, 20 results a page. Pages load on request. A new item appears in search after the backend has indexed it; the card itself reads the database.

### Security

The browser sends the owner from the address as a header. The backend decides from the Collaborative itself.
"What happens if a user from another org sends this exact request?" The mutation is refused with a permission message in the GraphQL errors, the same for a Collaborative that does not exist. The card shows the message and changes nothing.

### SDK impact

SDK: no. This is a provider screen and adds no public API.

### Tests

- Layer 1: n/a, no database in this repo.
- Layer 2: `resource-rows.test.ts` and `collaborative-summary.test.ts` cover row text, clashing ids, group order, draft links, address escaping, unreadable answers, paging, one kind failing, no match, and the Review wording.
- Layer 3: n/a here. There is no component test setup, so the flow is covered by Layer 6.
- Layer 4: backend repo.
- Layers 5 and 6: CivicDataSpace-test. Connect and remove one item of each kind, one failing search, a published Collaborative, and Edit on the Review page.

---

## Submodule: Add Resource drawer

### Trigger

Add Resource on the card.

### Business use case

Create something new without leaving the Collaborative.

### Flow (English)

1. The drawer lists four choices.
2. Choosing one removes the list and opens that form in the same place, with no second slide or fade.
3. Saving depends on whether this person may publish here (`canPublishHere`, see [the review flow](../../provider-flow/review/README.md)).
   - May publish: the dataset and use case forms create, connect and then publish. The publication form publishes before it connects.
   - May not: every form creates, connects and then submits for review. The item stays a draft until an admin approves it.
   - The card is loaded again once the item is connected.
4. On close the focus returns to Add Resource. The drawer cannot close while a save runs.

### Helpers

- `ResourceSheet`: the drawer shell. Escape closes an open menu inside it before the drawer.
- `runSaveSteps`: runs named steps in order and skips the finished ones on Retry.
- `resource-save.ts`, `publication-form.ts`, `usecase-form.ts`: the call order, draft clean-up and required fields of the publication and use case forms.

### Data model, Indexing & performance, Security, SDK impact

Same as the Resources card. Each form uses the create mutations its own editor uses.

### Tests

- Layer 2: `save-steps.test.ts`, `resource-save.test.ts`, `publication-form.test.ts`, `usecase-form.test.ts`. The public page rows are in `collaborative-detail.test.ts`.
- Layer 6: open and close with the keyboard, and create one item of each kind.
- Other layers: n/a, as for the card.

---

### Add Event: the editor itself, in the drawer

`FlowDrawer` shows the Events editor (`events/edit/<id>/details`) in a frame of
the same site, so its steps, checks, and Publish or Submit for review buttons are
the ones on the full page, laid out for the drawer's width.

1. The card creates an empty event, then the drawer opens its editor.
2. In a frame, the dashboard layouts leave out the site header, breadcrumbs,
   menu and footer (`provider-flow/embed.ts`).
3. Leaving the editor (its X, Save Changes, a sign-in redirect) closes the
   drawer. The card then connects the event once, as it is: draft, in review or
   published. An individual account's unpublished event cannot be connected; the
   toast says it was saved.

A draft that is abandoned is kept and connected, and can be removed from the card.
Use cases, publications and datasets still use the shorter forms below.

## Submodule: Create and publish a dataset

### Trigger

Create Dataset in the drawer. It is `AddDatasetSheet`, shared with the Use Case editor, with `publishOnSave` set.

### Business use case

Publish a dataset and connect it in one go. A Collaborative page shows only published items.

### Flow (English)

1. Fill the form. A file and at least one tag are required here, because publishing needs them.
2. Or import from a public platform. The import creates a draft that stays in the drawer. Its details fill the fields that are still empty, and its link counts as a file.
3. Save: create, name, details, files, connect, publish. For someone who may not publish, the last call is submit for review (`onPublish`).
4. If a step fails, the form stays and the button says Retry. Finished steps are skipped. A step runs again when its values changed.
5. Closing deletes the draft only when connecting was never tried. After that the dataset is kept, because a request that timed out may have worked.

Decisions:

- Files go up one at a time. The backend stores the files before a refused one, so sending them together again would store those twice.
- Without `publishOnSave` and `onImported`, the Use Case drawer and the dataset editor keep their earlier flow.

### Helpers

- `components/resources/dataset-save.ts`: the order of the calls, what to delete on close, the extra required fields, and filling blank fields.

### Data model

Creates a dataset and its file resources. A create request that times out after it worked leaves an empty draft behind; the backend has no key to recognise the retry.

### Indexing & performance

One upload request for each file, in order.

### Security

As for the card. The dataset belongs to the owner in the header, and the backend checks that the person may create datasets for that owner.

### SDK impact

SDK: no. Same reason as the card.

### Tests

- Layer 2: `dataset-save.test.ts` covers the order, Retry after a refused file, a removed file, a changed name, an import, and when a draft may be deleted.
- Layer 6: publish with a file, missing file and tags, and one refused step followed by Retry.
- Other layers: n/a, as for the card.

---

## Visual checklist (manual, on request)

Desktop (1440 px):

- [ ] The card title is blue, 16/24 semibold. Add Resource is top right, white with a border, 36 px high.
- [ ] Empty: "No resources connected yet." with the line below it.
- [ ] Typing shows the chips, then the results. The chosen chip is blue with white text.
- [ ] Loading, no match, and one failed kind each look right in the list.
- [ ] Groups are in the order Datasets, Use Cases, Publications, Events. A draft has a Draft badge.
- [ ] The drawer is 60% wide, at most 760 px, with round left corners. Choosing a kind does not flash.
- [ ] A published Collaborative has no Add Resource, search or bin.

Phone (390 px):

- [ ] Nothing scrolls sideways.
- [ ] Add Resource sits below the title and description.
- [ ] Chips wrap. A long title wraps to two lines and leaves View and the bin in reach.
- [ ] The drawer fills the screen with square corners, and the Access Type cards stack.

Keyboard:

- [ ] The focus is visible on every chip, result, link and bin.
- [ ] Escape closes the drawer and the focus returns to Add Resource.
- [ ] Saving an incomplete form moves the focus to the first message.

Dark mode: n/a, the dashboard has none.

### LLM-judge points

n/a, all checks are exact.

---

## Limitations & future work

- Someone who may search an item may still be refused when connecting it. The message from the backend is shown.
- Items connected while still a draft are shown to the provider only. The public page leaves them out.
