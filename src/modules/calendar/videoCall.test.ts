import { describe, expect, it } from "vitest";
import { withCallLink } from "./videoCall";

const MAIN = "https://zoom.us/j/111";
const BACKUP = "https://zoom.us/j/222";
const known = [MAIN, BACKUP];

describe("withCallLink", () => {
  it("fills an empty location and notes", () => {
    expect(withCallLink("", "", MAIN, known)).toEqual({ location: MAIN, notes: MAIN });
  });
  it("puts the link above existing notes and after a room", () => {
    expect(withCallLink("Room 4", "Agenda:\n- Q3", MAIN, known)).toEqual({ location: `Room 4; ${MAIN}`, notes: `${MAIN}\n\nAgenda:\n- Q3` });
  });
  it("swaps the other link from an earlier press instead of adding a second", () => {
    const first = withCallLink("", "Agenda", MAIN, known);
    expect(withCallLink(first.location, first.notes, BACKUP, known)).toEqual({ location: BACKUP, notes: `${BACKUP}\n\nAgenda` });
  });
  it("does nothing when the link is already there", () => {
    expect(withCallLink(MAIN, `${MAIN}\n\nx`, MAIN, known)).toEqual({ location: MAIN, notes: `${MAIN}\n\nx` });
  });
  it("swaps inside a location with a room too", () => {
    expect(withCallLink(`Room 4; ${MAIN}`, "", BACKUP, known).location).toBe(`Room 4; ${BACKUP}`);
  });
});
