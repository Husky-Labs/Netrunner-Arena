/**
 * Phones are portrait only (issue #14): a phone held sideways sees
 * `RotateToPortrait` instead of the app. A touch screen in landscape no taller
 * than a phone's; iPads in landscape (768px and up) and short desktop windows
 * (a fine pointer) don't match. globals.css shows and hides the overlay with
 * this same query, which the test beside this file holds it to.
 */
export const PORTRAIT_ONLY_QUERY = "(orientation: landscape) and (max-height: 500px) and (pointer: coarse)";
