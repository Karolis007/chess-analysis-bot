# Design Guidelines
- These design guidelines should also follow software-quality.md
- This is not exclusive to one app type, some of these elements may likely only apply to i.e. web app rather then an actual software installable on a desktop or mobile device. However, many principles apply globally to any software.

## Main Ideas
- Designs should be shared utilities and code is not duplicated.
- Every action should have visual feedback, like clicking or hovering or loading
- Not cramped uncomfortable slop
- Non excessive use of text, i.e. : Subtexts under every title or action spoonfeeding what something does, something that is typically already known how to do however text to explain what it does anyway, text showing keyboard controls. 
- Professional consistency that elements have animations
- Everything should also be designed for dark mode
- If there are site fonts and colors, those should be consistent and not randomly start using a different font, or font size for what type of text it is, or different shade of color, colors should stick to pallet
- Site custom scroll bar that is used in any instance of a scroll bar
- Professionally make sure all UI/UX is comfortable to use on any screen size
- Never browser default elements
- Avoid "box-in-a-box" nesting inside hero or summary cards; use clean spacing or a subtle divider line instead of putting a bordered container inside another card.
- Use meaningful status labels based on existing domain terms or obvious context (e.g. `On track`, `Watch`, `Off track`, `Inactive`) rather than raw color names (`Green`, `Yellow`, `Red`, `Gray`) next to color indicators.
- Keep overview/dashboard views focused on high-level summary metrics without repeating the same numbers across adjacent sections—leave detailed breakdowns on their dedicated pages.
- Use generous, harmonious Apple-style rounded corners across the UI (larger radii on cards, modals, and banners; medium radii on popovers, inputs, and buttons; subtle radii or full pills on small chips and status badges).

## Drop Downs
- An animation for it opening down expanding and closing up collapsing, not it just appearing all at once
- Some cases svg icons might be wanted, ask if there should be svg icons included and if they are left or right aligned
- Icons that sit next to text (menu items, list rows, buttons) rest in a muted, softer shade than the label, so they look slightly faded and secondary instead of as bold as the text. On hover or keyboard focus they shift to the site's theme/accent color with a smooth color transition. Use a lighter accent variant in dark mode. Colors come from the site palette, never one-off colors.
- Icons are outline-style SVGs from one icon set, with one consistent size and stroke weight, so they all look like the same family. Icons are decorative when a text label is next to them, so hide them from screen readers.
- Styled nicely so it's not default drop down style
- For longer lists of options (e.g. people or large sets), include a search bar pinned at the top of the dropdown; for short fixed lists (e.g. 2–3 choices), omit the search bar.
- Sort non-ordered option lists (like people or names) alphabetically by default.
- If a dropdown or popover opens above its trigger due to limited space below, animate it expanding upward from the field (and collapsing back down into it), never top-to-bottom.
- Keep inner items stationary during the expand/collapse animation (no content dropping or jumping), and disable accidental text selection on triggers and options.

## Form Inputs & Date Pickers
- Focus indicators on text inputs and textareas should highlight the box's actual border rather than floating outside the field as a separate offset outline.
- Date pickers should use a custom calendar design (never the browser-default date input), with hover feedback on the trigger and day cells, disabled styling for restricted dates, no accidental text selection on calendar numbers, and directional expand/collapse animations from the field (downward when below, upward when above).
- Lead forms with the primary/required field at the top, and pair short half-width fields (e.g. Owner and Due date) side-by-side on the same row instead of leaving orphaned half-width fields with empty space beside them.
- Avoid wrapping a form in a collapsible section header when there is only a single group of fields.

## Modals
- An open and close animation
- For mobile screens it should open in a full screen
- For tablets and desktops, it should open in the center of the screen
- Main action buttons for modals should be at the bottom of the modal, not just sitting under the most bottom element
- Main modal action buttons should not be stacked vertically but rather on 1 row assuming there are 2 actions in this modal. For example, back, continue or cancel, create
- For mobile these main bottom action buttons should be the same size regardless of text intake
- If a modal is dedicated to a list of data, there should be a search bar at the top, and if there are action buttons at the bottom, they should always remain visible sort of in a footer type of bar, this should still allow me to scroll down to where the last item in the list is above this footer
- On desktop if I click off the modal, it should still close if modal data isn't important, but maybe I open a modal and it has multiple pages and fields to fill it, it may need to confirm popup close, this is likely conditional to how much data if any is being used in a modal
- On desktop assuing there is only 2 action buttons those should be one left aligned and one right aligned
- Lock scrolling on the page behind the modal while the modal is open.
- Unsaved-change confirmations (e.g. "Discard your changes?") should appear as a popup overlay rather than inline inside the modal, so the modal never resizes or shifts its fields.
- Validation and short error messages inside modals should appear as a floating toast inside the modal rather than inline, so the modal never resizes or shifts its fields.
- For multi-section forms, use a step-by-step flow with sleek horizontal progress lines and a clean current-step text header (`Step X of Y`) rather than stacked collapsible accordions or pill badges.

## Segmented Switches & Tabs
- Segmented toggle switches and tab switchers should smoothly slide their active highlight pill between options rather than snapping statically.

## Data Tables
- Each column should have equal spacing apart from each other
- If there is 1 main action, it should be right aligned in the row
- If there is more than 1 action, there should be a 3 vertical dot action button that when clicked a popup will appear, I typically should not have the scroll all the way to the right to see this incase the table is big.
- Omit low-value record count footers (e.g. `"5 records"`) unless specifically needed.
- For ordered or numbered lists, show the number neatly on the left of each row rather than adding a separate `"Order"` column.
- Keep sortable column headers concise and single-line (`white-space: nowrap`) so clicking a header to sort never causes it to wrap onto a second line.
- For search inputs with an icon, style the outer wrapper as the rounded input box (with focus highlighting the wrapper's border) rather than letting focus outline only the inner text field.
- Provide relevant multi-column custom filter dropdowns (with a quick `Clear` action when active) rather than a single generic filter or browser-default `<select>`.
- For secondary toolbar filters like Archived records, use a compact icon toggle button with an obvious active state (e.g. solid accent fill and high-contrast icon) that filters in place rather than a large text button, paired with a dedicated Archived page in navigation for cross-workspace browsing.

## Status Breakdowns & Charts
- For status/health breakdowns, offer a clean `Donut` / `Bar` toggle (using a smoothly sliding segmented switch) with `Donut` on the left as the default view, and reuse the same status summary panel consistently across list/register pages that track item statuses.
- In the **Donut** view, pair a generous donut chart (with the total centered inside) on the left with a vertical breakdown list on the right where each row has its color dot + status label on the left, right-aligned count on the right, and subtle row dividers.
- In the **Bar** view, place each status count directly to the right of its status label.
### For Mobile/Smaller screens
- Data table should be able to be scrolled horiztonally for when whole table can not fit on screen
- For phones, data tables should stretch to the left and right edges so there is zero white space 

## 3 Vertical Dot Action Menus
- These should appear usually on data tables with more than 1 action or also on elements that would call for this
- This menu has the idea to replace common slop design where "edit, delete" is displayed on every single item in a list or data table or something similar
- This should have an open and close animation
- This should close when clicked off from
- Buttons in this popup should not look awkward as if they are another button with its own fill and border color, what it should look like is just a text button that when hovered over does a slight highlight on the range of the button

## Settings Pages or Similar Pages

### If it is a general settings page where the route may look like /settings
- All pages should be cards
- Each card should have a nicely made SVG icon on the left of the card, this icon should be apart of the card NOT in its own container/box
- Each card should just say the text of the page that will open after clicking it, no sub text is needed unless specifically requested

### If it is a page like /settings/display or whatever setting is being used
- Each setting should be a list of cards that are connected not spaced out
- Each card should have the setting text left aligned
- The options for the settings should NOT be out, this looks bad UNLESS it is a toggle switch, this is the only exception
- Each card should have the current applied setting labeled right aligned on the settings card
- Each setting card should be clickable and when clicked should open a modal with the list of options for that setting
- To travel back a page. there should be a back arrow button to nav back
- When navigating through settings pages, use a directional swipe transition across all screen sizes (swiping in from the right when entering a category, and swiping in from the left when going back).

## Nav bars 
- Buttons with icons should have an animation for hovering and when I stop hovering with a cursor
- Every navigation item should have its own distinct icon from the same icon set; never reuse the same icon for two different pages.

### Nav bars that are on the left or right side, most likely a type of nav bar when logged in to the SAAS
- It should be collapsible and expandable
- A smooth animation for expanding and collapsing
- Collapsed should still show the nav page icons
- When collapsed and a cursor is hovering over a nav item, a text bubble pointing to the nav item should appear saying the nav item name
- for mobile devices this nav bar should be accisble from a burger menu instead of being visible messing up good mobile ui. If the application uses profile pictures this should display to be pressed for the burger menu otherwise just the 3 line burger menu icon. This burger menu should be in the top right of a mobile screen

## Video Players
- Video player buttons should be at the bottom of the video. Not in its own container outside the playting video
- Icons should be white with some dark opacity layer behind it just as youtube
- Video timeline slider will sit just above the buttons and have some padding from left and right edges
- Video action area should not have its own border or LOOK like its sitting in its own container
- When buttons are hovered over, it should have an on hover effect where there is some slight bright that appears but there is some slight space between the brighter opacity and the still dark opacity so even in dark environments it's better feedback with these buttons

### Left side
- should have play/pause button, volume controls(when hoevered over volume slider will expand nicely to the right moving current time/duration element,) time/duration element.
- each button should have its own slight opacity circle/rounded rectangle around it to help see it

### Right Side
- Settings button(if one needs to exist), then full screen button
- unlike left side. all buttons will sit in the same rounded rectangle with some opacity to help see the white icons
