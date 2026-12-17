import { describe, expect, test } from "bun:test";
import { buildDriversWhere } from "../../src/modules/drivers/driver.service";

describe("Driver tenant isolation", () => {
  test("Alpha admin can only query Alpha drivers", () => {
    expect(buildDriversWhere("company-alpha", {})).toEqual({
      companyId: "company-alpha",
    });
  });

  test("Beta admin can only query Beta drivers", () => {
    expect(buildDriversWhere("company-beta", {})).toEqual({
      companyId: "company-beta",
    });
  });

  test("Driver search does not remove tenant restrictions", () => {
    expect(
      buildDriversWhere("company-alpha", { search: "commercial" }),
    ).toEqual({
      companyId: "company-alpha",
      OR: [
        { licenseNo: { contains: "commercial", mode: "insensitive" } },
        { licenseType: { contains: "commercial", mode: "insensitive" } },
      ],
    });
  });

  test("Availability filter preserves tenant restrictions", () => {
    expect(
      buildDriversWhere("company-alpha", { isAvailable: false }),
    ).toEqual({
      companyId: "company-alpha",
      isAvailable: false,
    });
  });
});
