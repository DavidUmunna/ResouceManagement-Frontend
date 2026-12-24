import { render, screen } from "@testing-library/react";
import FileName, { splitFileName } from "../../components/FileName";

describe("splitFileName", () => {
  it("separates the extension so it stays visible when the name is cut short", () => {
    expect(splitFileName("Quotation-from-supplier.pdf")).toEqual(["Quotation-from-supplier", ".pdf"]);
    expect(splitFileName("photo.final.jpeg")).toEqual(["photo.final", ".jpeg"]);
  });

  it("keeps the whole name together when there is no real extension", () => {
    expect(splitFileName("README")).toEqual(["README", ""]);
    expect(splitFileName(".env")).toEqual([".env", ""]);
    expect(splitFileName("Report v2.final-version-from-finance")).toEqual(["Report v2.final-version-from-finance", ""]);
  });

  it("copes with a missing name", () => {
    expect(splitFileName(undefined)).toEqual(["", ""]);
    expect(splitFileName(null)).toEqual(["", ""]);
  });
});

describe("FileName", () => {
  it("shows the full name as a tooltip and the parts on one line", () => {
    const long = "Generator-servicing-quotation-from-supplier-december-2026.pdf";
    render(<FileName name={long} />);

    const wrapper = screen.getByTitle(long);
    expect(wrapper).toHaveTextContent(long);
    expect(screen.getByText("Generator-servicing-quotation-from-supplier-december-2026")).toHaveClass("truncate");
    expect(screen.getByText(".pdf")).toHaveClass("flex-shrink-0");
  });
});
