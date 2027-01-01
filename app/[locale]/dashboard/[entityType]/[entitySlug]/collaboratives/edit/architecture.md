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

The Add Resource button on the card.

### Business use case

Make a dataset, publication, event or use case without leaving the
Collaborative, with the same steps and buttons as in its own section.

### Flow (English)

1. The drawer lists four choices.
2. An event or use case is created empty, and a dataset after its type is
   chosen. A publication is created by its editor on the first save.
3. `FlowDrawer` shows that item's own editor in a frame of the same site, so the
   steps, checks, and Publish or Submit for review buttons are the full page's,
   laid out for the drawer's width.
4. In a frame, the dashboard layouts hide the site header and leave out the
   breadcrumbs, menu and footer (`provider-flow/embed.ts`). The header stays
   mounted because it loads the signed-in user.
5. Leaving the editor (its X, a button that goes to the listing, a sign-in
   redirect) closes the drawer. The card then connects the item once, as it is:
   draft, in review or published. An individual account's unpublished event or
   publication cannot be connected; the message says it was saved.

A draft that is abandoned is kept and connected, and can be removed from the card.

### Helpers

- `FlowDrawer`: the frame. It watches the frame's address, because the pages move
  without reloading.
- `provider-flow/create-mutations.ts`: shared with the dataset and use case
  listings.
- `ResourceSheet`: the shell of the list of choices.

### Data model, Indexing & performance, Security, SDK impact

Nothing of its own. The editors check rights themselves, and the server checks
every link.

### Tests

`provider-flow/embed.test.ts`; CivicDataSpace-test `test_prv_func_314` and `323`.

---

## Visual checklist (manual, on request)

Desktop (1440 px):

- [ ] The card title is blue, 16/24 semibold. Add Resource is top right, white with a border, 36 px high.
- [ ] Empty: "No resources connected yet." with the line below it.
- [ ] Typing shows the chips, then the results. The chosen chip is blue with white text.
- [ ] Loading, no match, and one failed kind each look right in the list.
- [ ] Groups are in the order Datasets, Use Cases, Publications, Events. A draft has a Draft badge.
- [ ] The drawer is 60% wide, at most 760 px, with round left corners. Choosing a kind shows its editor with no site header or menu.
- [ ] A published Collaborative has no Add Resource, search or bin.

Phone (390 px):

- [ ] Nothing scrolls sideways.
- [ ] Add Resource sits below the title and description.
- [ ] Chips wrap. A long title wraps to two lines and leaves View and the bin in reach.
- [ ] The drawer fills the screen with square corners.

Keyboard:

- [ ] The focus is visible on every chip, result, link and bin.
- [ ] Escape closes the list of choices, and the editor's X closes an editor; the focus returns to Add Resource.

Dark mode: n/a, the dashboard has none.

### LLM-judge points

n/a, all checks are exact.

---

## Limitations & future work

- Someone who may search an item may still be refused when connecting it. The message from the backend is shown.
- Items connected while still a draft are shown to the provider only. The public page leaves them out.
