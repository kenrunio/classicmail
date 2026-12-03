import { describe, expect, it } from "vitest";
import { appendNotesLine, editorToNotes, hasFormatting, notesToEditorHtml, notesValue, toGoogleHtml, withCallLinkHtml } from "./notesHtml";

describe("calendar notes formatting", () => {
  it("keeps only what Google Calendar shows", () => {
    const pasted =
      '<div style="font-family:Arial;color:red"><p><strong>Agenda</strong> for <span style="font-style:italic">Tuesday</span></p>' +
      '<ul><li>Q3 <u>results</u></li><li>See <a href="https://ex.com/d" target="_blank" style="x">deck</a></li></ul>' +
      '<p><img src="x.png">Bye<script>alert(1)</script></p><h1>Title</h1></div>';
    expect(toGoogleHtml(pasted)).toBe('<b>Agenda</b> for <i>Tuesday</i><ul><li>Q3 <u>results</u></li><li>See <a href="https://ex.com/d">deck</a></li></ul>Bye<br>Title');
  });

  it("drops unsafe links and keeps their words", () => {
    expect(toGoogleHtml('<a href="javascript:alert(1)">click</a>')).toBe("click");
  });

  it("stays plain text when there is no formatting", () => {
    expect(editorToNotes("<p>Line one</p><p></p><p>see https://zoom.us/j/1</p>")).toBe("Line one\n\nsee https://zoom.us/j/1");
    expect(editorToNotes('<p><a href="https://zoom.us/j/1">https://zoom.us/j/1</a></p>')).toBe("https://zoom.us/j/1");
    expect(editorToNotes("<p>a &lt; b &amp; c</p>")).toBe("a < b & c");
    expect(hasFormatting('<a href="https://x.com">the deck</a>')).toBe(true);
  });

  it("formatted notes round-trip through the editor unchanged", () => {
    const v = "<b>Agenda</b><br><br>Intro<ul><li>one</li><li><i>two</i></li></ul>Thanks";
    expect(editorToNotes(notesToEditorHtml(v))).toBe(v);
    expect(notesToEditorHtml("a\nb")).toBe("<p>a</p><p>b</p>");
  });

  it("reads Google's and Outlook's HTML descriptions", () => {
    expect(notesValue("<p>Meeting ID: 1<br>Passcode: 2</p>")).toBe("Meeting ID: 1\nPasscode: 2");
    expect(notesValue("Please <b>bring</b> the contract")).toBe("Please <b>bring</b> the contract");
    expect(notesValue("plain\ntext")).toBe("plain\ntext");
  });

  it("adds lines and call links to formatted notes", () => {
    expect(appendNotesLine("<b>x</b>", "3 Dec 10:00")).toBe("<b>x</b><br>3 Dec 10:00");
    expect(appendNotesLine("x", "y")).toBe("x\ny");
    expect(withCallLinkHtml("<b>x</b>", "https://zoom.us/j/2", ["https://zoom.us/j/1"])).toBe('<a href="https://zoom.us/j/2">https://zoom.us/j/2</a><br><br><b>x</b>');
    expect(withCallLinkHtml('<b>x</b><br><a href="https://zoom.us/j/1">https://zoom.us/j/1</a>', "https://zoom.us/j/2", ["https://zoom.us/j/1"])).toBe(
      '<b>x</b><br><a href="https://zoom.us/j/2">https://zoom.us/j/2</a>',
    );
  });
});
