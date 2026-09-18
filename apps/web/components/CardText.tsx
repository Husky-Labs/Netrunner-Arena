/**
 * Renders raw card text (spec §4: `[click]`, `[credit]`, `[trash]`,
 * `[recurring-credit]`, `[subroutine]`, `[link]`, `[mu]`, `[interrupt]`
 * tokens plus newlines) as inline glyphs. Glyphs are drawn with a visible
 * abbreviation, not color/icon alone (spec §10.5: never encode information
 * in color alone), so the text stays legible with a screen reader too.
 * Credits read the way the rest of the app writes them: "9[credit]" becomes
 * "9c", and a lone "[credit]" the word.
 */
const TOKEN_GLYPHS: Record<string, string> = {
  click: "[click]",
  trash: "[trash]",
  "recurring-credit": "[rec]",
  subroutine: "→",
  link: "[link]",
  mu: "[mu]",
  interrupt: "[!]",
};

const TOKEN_PATTERN = /\[(click|credit|trash|recurring-credit|subroutine|link|mu|interrupt)\]/g;

function renderLine(line: string, lineKey: string): React.ReactNode[] {
  const parts: React.ReactNode[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  TOKEN_PATTERN.lastIndex = 0;
  let i = 0;
  while ((match = TOKEN_PATTERN.exec(line)) !== null) {
    if (match.index > lastIndex) parts.push(line.slice(lastIndex, match.index));
    const token = match[1]!;
    if (token === "credit") {
      const afterNumber = /\d$/.test(line.slice(0, match.index));
      parts.push(
        <span key={`${lineKey}-${i++}`} aria-label="credits">
          {afterNumber ? "c" : "credit"}
        </span>
      );
    } else {
      parts.push(
        <span
          key={`${lineKey}-${i++}`}
          className="mx-0.5 inline-block rounded border border-line px-1 text-[0.85em] font-semibold text-accent"
          aria-label={token}
        >
          {TOKEN_GLYPHS[token]}
        </span>
      );
    }
    lastIndex = TOKEN_PATTERN.lastIndex;
  }
  if (lastIndex < line.length) parts.push(line.slice(lastIndex));
  return parts;
}

/** NRDB card text occasionally carries HTML markup (e.g. `<strong>...</strong>` around errata/reminder text) — strip the tags, keep the wording. */
function stripHtmlTags(text: string): string {
  return text.replace(/<\/?[a-zA-Z][^>]*>/g, "");
}

/** `inline`: flows on from the text before it (a span, not a paragraph), for one-line text. */
export function CardText({ text, className, inline = false }: { text: string; className?: string; inline?: boolean }) {
  const lines = stripHtmlTags(text).split("\n");
  const Wrapper = inline ? "span" : "p";
  return (
    <Wrapper className={className}>
      {lines.map((line, idx) => (
        <span key={idx} className={inline ? undefined : "block"}>
          {renderLine(line, String(idx))}
        </span>
      ))}
    </Wrapper>
  );
}
