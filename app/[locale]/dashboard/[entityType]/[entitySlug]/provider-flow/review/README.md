# Review before publishing

In an organisation only admins and owners publish and unpublish. Everyone else
submits for review. Individual accounts are unchanged. The server enforces this;
the screens only show what it will allow.

## Who sees what on a publish step

`publishMode` in `review-state.ts`, rendered by `PublishControl`:

| Who                       | Item                 | Shown                                     |
| ------------------------- | -------------------- | ----------------------------------------- |
| Individual, or publisher  | any                  | The page's own Publish button             |
| Publisher                 | draft, in review     | Approve & publish, Send back (with note)  |
| Editor                    | draft                | Submit for review                         |
| Editor                    | in review            | In review, Withdraw                       |
| Editor                    | changes requested    | The note, Submit for review               |
| Editor                    | published            | Request unpublish (reason required)       |
| Editor                    | unpublish requested  | The reason, Withdraw request              |
| Editor                    | unpublish declined   | The admin's note, Request unpublish       |
| Publisher                 | unpublish requested  | The reason, Approve unpublish, Decline    |
| Anyone in an organisation | access not yet known | A spinner, or Try again. Never Publish    |

Server operations are in `queries.ts`: `canPublishHere`, `publishAccess`,
`publishReviews`, `submitForReview`, `withdrawReview`, `approveReview`,
`sendBackReview`, `requestUnpublish`. The backend must have them before this is deployed: without
them organisation admins see "Could not check whether you can publish here."

An older backend without unpublish requests still works: the two reads retry
without `action` and `requestNote`, and Request unpublish is not offered.

An unpublish request is a review with `action: UNPUBLISH`. The item stays live
and read-only for editors while it is pending, and a finished request says
nothing about the item once it is a draft. Listings offer the same request and
withdrawal as row actions.

## What changed since the last review

A publisher deciding on a resubmitted item sees, above Approve & publish, each
changed field with removed words struck through and added words highlighted
(`ReviewChanges`, `text-diff.ts`). The values come from `reviewChanges`, which
compares the item with the copy saved at its previous review. Nothing is shown
for a first submission, and a failed load never blocks the decision.

## Adding a new publishable type

1. Wrap its Publish button in `PublishControl`.
2. Add its type and publish step to `REVIEW_TYPES` in `review-state.ts`.
3. In its listing, use `useListingReviews`: `state` for `ListingStatus`,
   `...row()` in `listingRowActions`, and `dialog` on the table.
4. In its wizard, show `EditLockNotice` with the `lock` from `usePublishAccess`.
