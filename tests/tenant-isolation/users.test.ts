import { describe, expect, test } from "bun:test";
import { buildUsersWhere } from "../../src/modules/users/user.service";

describe("User tenant isolation", () => {
  const alphaAdmin = {
    userId: "alpha-admin-id",
    role: "COMPANY_ADMIN",
    companyId: "company-alpha",
  };

  const betaAdmin = {
    userId: "beta-admin-id",
    role: "COMPANY_ADMIN",
    companyId: "company-beta",
  };

  test("Alpha admin can only query Alpha users", () => {
    expect(buildUsersWhere(alphaAdmin)).toEqual({
      companyId: "company-alpha",
    });
  });

  test("Beta admin can only query Beta users", () => {
    expect(buildUsersWhere(betaAdmin)).toEqual({
      companyId: "company-beta",
    });
  });

  test("Search filters do not remove tenant restrictions", () => {
    expect(buildUsersWhere(alphaAdmin, "john")).toEqual({
      companyId: "company-alpha",
      OR: [
        { name: { contains: "john", mode: "insensitive" } },
        { email: { contains: "john", mode: "insensitive" } },
      ],
    });
  });

  test("Company admin without a company receives an error", () => {
    const unassignedAdmin = {
      userId: "unassigned-admin-id",
      role: "COMPANY_ADMIN",
      companyId: null,
    };

    expect(() => buildUsersWhere(unassignedAdmin)).toThrow(
      "Company administrator is not assigned to a company",
    );
  });

  test("Super admin can query users across all companies", () => {
    const superAdmin = {
      userId: "super-admin-id",
      role: "SUPER_ADMIN",
      companyId: null,
    };

    expect(buildUsersWhere(superAdmin)).toEqual({});
  });
});
