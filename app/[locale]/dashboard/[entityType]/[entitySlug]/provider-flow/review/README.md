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
| Editor                    | published            | A line saying only an admin can change it |
| Anyone in an organisation | access not yet known | A spinner, or Try again. Never Publish    |

Server operations are in `queries.ts`: `canPublishHere`, `publishAccess`,
`publishReviews`, `submitForReview`, `withdrawReview`, `approveReview`,
`sendBackReview`. The backend must have them before this is deployed: without
them organisation admins see "Could not check whether you can publish here."

## Adding a new publishable type

1. Wrap its Publish button in `PublishControl`.
2. Add its type and publish step to `REVIEW_TYPES` in `review-state.ts`.
3. In its listing, pass `review` to `ListingStatus` and `listingRowActions`
   (`useListingReviews`).
4. In its wizard, show `EditLockNotice` with the `lock` from `usePublishAccess`.
