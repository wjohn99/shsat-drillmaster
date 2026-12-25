import { describe, expect, it } from "vitest";
import {
  WORKSHEET_SELF_SCOPE_ID,
} from "@/lib/worksheetProgressStorage";
import {
  assignToStudentNavState,
  openCurrentWorksheetNavState,
  parseWorksheetAttemptParam,
  studentPracticeNavState,
  worksheetAttemptSearch,
} from "@/types/worksheetsNavigation";
import type { WorksheetAssignment } from "@/types/assignment";

describe("worksheet attempt URL", () => {
  it("round-trips an assignment id and custom practice scope", () => {
    expect(parseWorksheetAttemptParam(worksheetAttemptSearch("assign-9"))).toBe("assign-9");
    expect(parseWorksheetAttemptParam(worksheetAttemptSearch(WORKSHEET_SELF_SCOPE_ID))).toBe(
      WORKSHEET_SELF_SCOPE_ID,
    );
  });

  it("opens the current worksheet and returns to the dashboard", () => {
    const assignment = { id: "assign-9", title: "Algebra set" } as WorksheetAssignment;
    expect(openCurrentWorksheetNavState(assignment, { returnTo: "/dashboard" })).toEqual({
      openAssignment: assignment,
      returnTo: "/dashboard",
    });
  });

  it("opens tutor and student builders with suggested diagnostic skills", () => {
    expect(
      assignToStudentNavState("student-1", {
        returnTo: "/practice/diagnostic",
        suggestedTagCodes: ["RE-PRO", "ALG-LIN"],
      }),
    ).toEqual({
      openTutorBuild: true,
      assignToStudentUid: "student-1",
      returnTo: "/practice/diagnostic",
      suggestedTagCodes: ["RE-PRO", "ALG-LIN"],
    });
    expect(
      studentPracticeNavState({
        returnTo: "/practice/diagnostic",
        suggestedTagCodes: ["RE-PRO", "ALG-LIN"],
      }),
    ).toEqual({
      openStudentBuild: true,
      returnTo: "/practice/diagnostic",
      suggestedTagCodes: ["RE-PRO", "ALG-LIN"],
    });
  });

  it("reads the attempt from a full worksheets URL search string", () => {
    expect(parseWorksheetAttemptParam("?attempt=assign-9&x=1")).toBe("assign-9");
    expect(parseWorksheetAttemptParam("")).toBeNull();
    expect(parseWorksheetAttemptParam("?foo=bar")).toBeNull();
  });
});
