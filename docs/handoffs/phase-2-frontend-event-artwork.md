# Phase 2 frontend handoff for event artwork and previews

- Date 2026-12-13
- Branch main
- Test-first commit `2e3070a`

## What changed

The featured event, catalog cards, homepage categories, booking dialogs, booking history and admin event cards use local event artwork. The 20 sample codes each resolve to a distinct image. New listings use category artwork, with a general event image for an unknown category or an image error. Booking history uses the event code already present in its API response.

Opening an event image shows the date, venue, description, price and availability. Keyboard users can open the preview, close it with Escape and return focus to the image control. Available events can proceed to ticket selection. The existing Book action still opens ticket selection directly.

## Generated assets

The built-in ImageGen tool generated three contact sheets. The prompts requested candid editorial photographs of Indian event scenes with no text or logos. The first sheet covered comedy, cinema, theatre, nightlife, cricket, festivals, food, pottery, exhibitions, social meetups, architectural light shows and live music. The second covered additional comedy, Jaipur music and theatre performances and the Delhi art fair. The third covered a Bengaluru cosplay convention, gingerbread workshop and Christmas brunch. The final JPGs are stored in `client/public/events-art/`. They depict illustrative scenes.

## Test evidence

- The two new Vitest cases failed before implementation because event art and the preview controls were missing.
- `npm.cmd test --prefix client` reported 14 files and 74 tests passed.
- `npm.cmd run lint` exited 0.
- Docker rebuilt the client and reported it healthy.
- Chrome on the local stack with stubbed session, catalog and booking history responses decoded all 20 distinct catalog images. It verified a 390px viewport, mobile preview and ticket selection, Escape focus restoration and booking history artwork. No booking was submitted.

## Contracts

No API, event or database contract changes.

## Files

Client event artwork component and JPEG assets, home page, discovery, booking dialog and history, admin event cards, stylesheet and discovery tests. This handoff records the deployment and verification.
