import dayjs from "dayjs";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi, beforeEach } from "vitest";
import { renderWithProviders } from "../../test/testUtilities";
import MoodHistoryPage from "../../components/history/MoodHistory";
import { MoodApi } from "@/api/MoodApi";
import type { MoodType } from "@/features/mood/models/schema";

const pathwayActivities = vi.hoisted(() => ({ getMine: vi.fn() }));
vi.mock("@/features/pathways/pathwayActivityApi", () => ({ PathwayActivityApi: { getMine: pathwayActivities.getMine, update: vi.fn(), remove: vi.fn() } }));

vi.mock("@/store/auraApi", () => ({
  auraApi: { reducerPath: "auraApi", reducer: (state = {}) => state, middleware: () => (next: (action: unknown) => unknown) => next },
  useGetAuraSeasonsQuery: () => ({ data: { current: null, history: [] }, isLoading: false, isError: false, refetch: vi.fn() }),
}));

vi.mock("@/api/MoodApi", () => ({
  MoodApi: {
    getAllMoods: vi.fn(),
    deleteMood: vi.fn(),
  },
}));

vi.mock("../../hooks/useToast", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../hooks/useToast")>();

  return {
    ...actual,
    useToast: () => ({
      showToast: vi.fn(),
    }),
  };
});

vi.mock("@mui/x-date-pickers", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@mui/x-date-pickers")>();

  return {
    ...actual,
    DatePicker: ({ label }: { label: string }) => (
      <input aria-label={label} readOnly />
    ),
  };
});

vi.mock("../../components/history/MoodCard", () => ({
  MoodCard: ({ entry }: { entry: { comment?: string | null } }) => (
    <div data-testid="mood-card">{entry.comment ?? "Mood entry"}</div>
  ),
}));

vi.mock("../../components/MoodUpdateModal", () => ({
  default: () => <div data-testid="mood-update-modal">Mood Update Modal</div>,
}));

vi.mock("../../components/DeleteConfirmDialog", () => ({
  default: () => (
    <div data-testid="delete-confirm-dialog">Delete Confirm Dialog</div>
  ),
}));

const mockedMoodApi = vi.mocked(MoodApi);

const testData = {
  moodEntries: [
    {
      id: 1,
      userId: 1,
      date: dayjs().format("YYYY-MM-DD"),
      moods: ["Harmonious", "Centered"] as MoodType[],
      comment: "Feeling grounded.",
      createdAt: "2025-06-18T14:38:13Z",
    },
  ],
};

describe("MoodHistoryPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockedMoodApi.getAllMoods.mockResolvedValue(testData.moodEntries);
    pathwayActivities.getMine.mockResolvedValue([]);
  });

  /**
   * Smoke test for the Mood History page.
   *
   * This test checks that the page can load without crashing, shows the main
   * Reflections heading, displays the date filter controls, and renders at
   * least one mood card after the mocked mood history API call finishes.
   *
   * The real MoodCard, delete dialog, and update modal
   * are not tested here. Those pieces are mocked so this test can stay focused
   * on whether the MoodHistoryPage itself shows up correctly.
   */
  it("should render the mood history page", async () => {
    renderWithProviders(<MoodHistoryPage />);

    expect(
      screen.getByRole("heading", { level: 1, name: /reflections/i })
    ).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByTestId("mood-card")).toBeInTheDocument();
    });

    expect(screen.getByText(/feeling grounded/i)).toBeInTheDocument();
    // Month arrows replace the date-range form, so the page loads every entry once.
    expect(mockedMoodApi.getAllMoods).toHaveBeenCalledWith();
    // The latest reflection day opens by default and its entries show in the journal column.
    expect(screen.getByRole("button", { name: /export 1 journal entries/i })).toBeInTheDocument();
  });

  it("loads pathway reflections into the selected day timeline and filters both sources", async () => {
    pathwayActivities.getMine.mockResolvedValue([{
      id: 12, userId: 1, pathway: "faith", moduleKey: "sacred-texts", activityType: "pathway-reflection",
      occurredOn: testData.moodEntries[0].date, createdAt: "2026-11-15T13:00:00Z", updatedAt: "2026-11-15T13:00:00Z",
      content: { insightType: "reader-reflection", prompt: "What stood out?", responseText: "A quiet answer.", reference: "Proverbs 3", segment: "Proverbs 3:5" },
    }]);
    renderWithProviders(<MoodHistoryPage />);

    expect(await screen.findByText("A quiet answer.")).toBeInTheDocument();
    expect(screen.getByText("Faith & Religion · Sacred texts")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Open Proverbs 3:5" })).toHaveAttribute("href", expect.stringContaining("segment=Proverbs"));
    expect(screen.getByText("1 check-in · 1 pathway reflection")).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Check-ins" }));
    expect(screen.getByTestId("mood-card")).toBeInTheDocument();
    expect(screen.queryByText("A quiet answer.")).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Pathway reflections" }));
    expect(screen.queryByTestId("mood-card")).not.toBeInTheDocument();
    expect(screen.getByText("A quiet answer.")).toBeInTheDocument();
  });
});

/**
 * Below 900px the calendar opens on one week. In the first days of a month that week can start in the previous
 * month, which used to hide today's entries (#612). Only Date is faked, so queries and timers run normally.
 */
describe("MoodHistoryPage when the week crosses a month end", () => {
  const entry = (id: number, date: string, mood: MoodType, comment: string) => ({
    id, userId: 1, date, moods: [mood], comment, createdAt: `${date}T12:00:00Z`,
  });
  const openOn = (today: string, entries: ReturnType<typeof entry>[]) => {
    vi.setSystemTime(new Date(`${today}T12:00:00`));
    mockedMoodApi.getAllMoods.mockResolvedValue(entries);
    renderWithProviders(<MoodHistoryPage />);
  };

  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers({ toFake: ["Date"] });
    localStorage.clear();
    pathwayActivities.getMine.mockResolvedValue([]);
  });
  afterEach(() => { vi.useRealTimers(); });

  it.each([["2027-01-02", "January"], ["2027-02-03", "February"], ["2027-01-15", "January"]])(
    "opens today's entry and this month's stats on %s",
    async (today, month) => {
      openOn(today, [entry(1, "2026-12-30", "Grounded", "An older note."), entry(2, today, "Centered", "Written today.")]);

      expect(await screen.findByText("Written today.")).toBeInTheDocument();
      expect(screen.queryByText("An older note.")).not.toBeInTheDocument();
      expect(screen.getByText(`Top mood · ${month}`)).toBeInTheDocument();
      expect(screen.getByText("1 of 1 days")).toBeInTheDocument();
    },
  );

  it("opens the week's latest earlier day when the new month has no entry yet", async () => {
    openOn("2027-01-02", [entry(1, "2026-12-10", "Grounded", "Before this week."), entry(2, "2026-12-31", "Centered", "Last day of the year.")]);

    expect(await screen.findByText("Last day of the year.")).toBeInTheDocument();
    expect(screen.getByText("Top mood · January")).toBeInTheDocument();
    expect(screen.getByText("No check-ins this month")).toBeInTheDocument();
  });

  it("switches from that week to today's month", async () => {
    openOn("2027-01-02", [entry(1, "2027-01-02", "Centered", "Written today.")]);

    await userEvent.click(await screen.findByRole("button", { name: "Month" }));
    expect(screen.getByRole("heading", { level: 3, name: "January 2027" })).toBeInTheDocument();
  });

  it("keeps a past week in the month it starts in", async () => {
    openOn("2027-01-15", [entry(1, "2026-12-30", "Grounded", "An older note."), entry(2, "2027-01-15", "Centered", "Written today.")]);

    await screen.findByText("Written today.");
    await userEvent.click(screen.getByRole("button", { name: "Previous week" }));
    await userEvent.click(screen.getByRole("button", { name: "Previous week" }));
    expect(screen.getByText("Top mood · December")).toBeInTheDocument();
    expect(screen.getByText("An older note.")).toBeInTheDocument();
  });
});
