# Video play queue

Preconditions: a TV development build (`pnpm run prebuild:tv`, then `pnpm run ios` or `pnpm run android`) is installed and signed in to an account with at least three videos on Home.

1. On the Home tab, inspect the toolbar above the video list → Expect: no Play Queue button is shown while the queue is empty.
2. Focus the first video card and hold Select (or D-pad center on Android TV) for a long press → Expect: an action menu opens titled with that video's title, with "Add to Queue" focused first and "Play Now" below it; the video does not start playing.
3. Press Select on "Add to Queue" → Expect: the menu closes, focus returns to the card, a `#1` queue badge appears at the top-left of the card, and `▶ Play Queue (1)` appears at the left of the toolbar above the list.
4. Long-press a second video card and select "Add to Queue" → Expect: the second card shows `#2` and the toolbar button updates to `▶ Play Queue (2)`.
5. Long-press the first video card again → Expect: the primary action now reads `Remove from Queue (#1)`. Press Back/Menu → Expect: the menu closes without changing the queue and focus returns to the card.
6. Switch to List View, long-press a third video item, and select "Add to Queue" → Expect: `#3` appears on the list item thumbnail and the button reads `▶ Play Queue (3)`.
7. Move focus to `▶ Play Queue (3)` and hold Select for a long press → Expect: the Play Queue modal opens with "Play Queue" focused, rows to remove each queued video, and "Clear Queue". Remove item #2 → Expect: the remaining items renumber (`#1`, `#2`) and the modal stays open. Close the modal with Back/Menu.
8. Press Select on `▶ Play Queue (2)` → Expect: video #1 opens and begins playback.
9. Let video #1 finish (or scrub to the end) → Expect: video #2 automatically begins playing without showing the Up Next overlay.
10. Let video #2 finish → Expect: the Up Next related videos overlay appears, and returning to Home shows no Play Queue button and no queue badges.
11. Queue one video on Home, open the History tab → Expect: `▶ Play Queue (1)` is shown next to "Watch History". Sign out from the profile menu and sign back in → Expect: the queue is empty.
12. From the phone: with Sinkplane Mobile signed in on the same Wi-Fi and the TV app in the foreground, long-press a video on the phone and choose "Add to queue on <TV name>" → Expect: the phone's sheet closes; on the TV the Play Queue button counts it and its card shows the next `#N` badge. Nothing starts playing on the TV.
13. While the TV plays a queued video, add another from the phone → Expect: it plays after the videos queued before it.
14. From the phone, add a video the TV's account can't watch (signed in to another account), or one already queued → Expect: the first shows "<TV name> couldn't load this video." on the phone and the TV queue is unchanged; the second closes the sheet and the queue keeps one entry for it.

Cleanup: clear any remaining queued videos or sign out so the next run starts clean.
