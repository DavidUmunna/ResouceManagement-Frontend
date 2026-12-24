// Shows a file name on one line that never spills out of its container.
// A long name is cut short with "…" but keeps its extension, so
// "Quotation-from-supplier-for-generator.pdf" becomes "Quotation-from-sup….pdf"
// and still says what kind of file it is. The full name is in the tooltip.
// The parent must let it shrink: give a flex parent `min-w-0` or `max-w-full`.

const MAX_EXTENSION_LENGTH = 8; // ".xlsx", ".jpeg" etc., including the dot

export function splitFileName(name) {
  const text = name == null ? "" : String(name);
  const dot = text.lastIndexOf(".");
  // No dot, a hidden file like ".env", or a "dot" that is part of the name.
  if (dot <= 0 || text.length - dot > MAX_EXTENSION_LENGTH) return [text, ""];
  return [text.slice(0, dot), text.slice(dot)];
}

export default function FileName({ name, className = "" }) {
  const [base, extension] = splitFileName(name);
  return (
    <span className={`flex min-w-0 ${className}`} title={name}>
      <span className="truncate">{base}</span>
      {extension && <span className="flex-shrink-0">{extension}</span>}
    </span>
  );
}
