// @vitest-environment jsdom
import React from "react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import { StartupProject } from "@/types/startup";
import { Task } from "@/types/task";

const mockUseStartup = vi.fn();

vi.mock("@/context/StartupContext", () => ({
  useStartup: () => mockUseStartup(),
}));

vi.mock("next/link", () => ({
  default: ({
    href,
    children,
    ...props
  }: {
    href: string;
    children: React.ReactNode;
    [key: string]: unknown;
  }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));

import { ProgressCard } from "@/components/dashboard/ProgressCard";
import { TaskList } from "@/components/dashboard/TaskList";

function makeProject(overrides?: Partial<StartupProject>): StartupProject {
  return {
    id: "sp-test",
    name: "Acme Copilot",
    tagline: "Automate customer onboarding workflows",
    targetMarket: "B2B SaaS teams",
    stage: "validation",
    progressPercent: 50,
    readinessScore: 72,
    currentWeeklyGoal: "Complete 10 discovery interviews",
    createdAt: "2026-10-01",
    updatedAt: "2026-10-15",
    founder: {
      name: "Taylor Reed",
      role: "Founder",
    },
    metrics: {
      interviewsCompleted: 6,
      waitlistCount: 120,
      mvpProgress: 55,
      tasksRemainingThisWeek: 2,
    },
    blockers: [
      {
        id: "b-1",
        title: "Low cold reply rate",
        severity: "high",
        suggestedAction: "Switch to warm founder referrals.",
        resolved: false,
      },
      {
        id: "b-2",
        title: "Stripe test webhook missing",
        severity: "low",
        suggestedAction: "Configure webhook secret in .env.local.",
        resolved: true,
      },
    ],
    ...overrides,
  };
}

function makeTasks(): Task[] {
  return [
    {
      id: "t-1",
      milestoneId: "m-1",
      title: "Run 3 discovery calls with FinTech PMs",
      status: "todo",
      priority: "urgent",
      category: "validation",
      dueDate: "Today",
      aiCoFounderTip: "Ask about current spreadsheet workarounds.",
    },
    {
      id: "t-2",
      milestoneId: "m-2",
      title: "Ship single-loop onboarding screen",
      status: "completed",
      priority: "high",
      category: "product",
      dueDate: "Tomorrow",
    },
    {
      id: "t-3",
      milestoneId: "m-2",
      title: "Draft cold LinkedIn outreach sequence",
      status: "in_progress",
      priority: "medium",
      category: "marketing",
      dueDate: "Friday",
    },
  ];
}

describe("ProgressCard", () => {
  const updateProject = vi.fn();
  const addBlocker = vi.fn();
  const toggleBlockerResolved = vi.fn();
  const deleteBlocker = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    mockUseStartup.mockReturnValue({
      updateProject,
      addBlocker,
      toggleBlockerResolved,
      deleteBlocker,
    });
  });

  afterEach(() => {
    cleanup();
  });

  it("renders startup details, key metrics, and blockers", () => {
    const project = makeProject();
    render(<ProgressCard project={project} />);

    expect(screen.getByText("Acme Copilot")).toBeInTheDocument();
    expect(screen.getByText("50%")).toBeInTheDocument();
    expect(screen.getByText("72/100")).toBeInTheDocument();
    expect(screen.getByText("6")).toBeInTheDocument();
    expect(screen.getByText("120")).toBeInTheDocument();
    expect(screen.getByText("Low cold reply rate")).toBeInTheDocument();
    expect(screen.getByText("Stripe test webhook missing")).toBeInTheDocument();
    expect(screen.getByText("Resolved")).toBeInTheDocument();
  });

  it("increments interviews and waitlist metrics via interactive controls", () => {
    const project = makeProject();
    render(<ProgressCard project={project} />);

    fireEvent.click(screen.getByRole("button", { name: /increment customer interviews by 1/i }));
    expect(updateProject).toHaveBeenCalledWith({
      metrics: {
        ...project.metrics,
        interviewsCompleted: 7,
      },
    });

    fireEvent.click(screen.getByRole("button", { name: /increment qualified waitlist by 10/i }));
    expect(updateProject).toHaveBeenCalledWith({
      metrics: {
        ...project.metrics,
        waitlistCount: 130,
      },
    });
  });

  it("supports inline numeric editing for interviews", () => {
    const project = makeProject();
    render(<ProgressCard project={project} />);

    fireEvent.click(screen.getByRole("button", { name: /edit customer interviews count/i }));
    const input = screen.getByLabelText(/edit completed interviews count/i);
    fireEvent.change(input, { target: { value: "12" } });
    fireEvent.click(screen.getByRole("button", { name: /save completed interviews count/i }));

    expect(updateProject).toHaveBeenCalledWith({
      metrics: {
        ...project.metrics,
        interviewsCompleted: 12,
      },
    });
  });

  it("validates and submits a new blocker from the inline Add Blocker form", () => {
    const project = makeProject();
    render(<ProgressCard project={project} />);

    fireEvent.click(screen.getByRole("button", { name: /add blocker/i }));
    fireEvent.click(screen.getByRole("button", { name: /save blocker/i }));
    expect(screen.getByRole("alert")).toHaveTextContent(/enter a blocker title/i);
    expect(addBlocker).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText(/blocker title/i), {
      target: { value: "  Onboarding drop-off at step 2  " },
    });
    fireEvent.change(screen.getByLabelText(/blocker severity/i), {
      target: { value: "high" },
    });
    fireEvent.change(screen.getByLabelText(/suggested countermeasure/i), {
      target: { value: "  Pre-fill default stages  " },
    });
    fireEvent.click(screen.getByRole("button", { name: /save blocker/i }));

    expect(addBlocker).toHaveBeenCalledWith(
      "Onboarding drop-off at step 2",
      "high",
      "Pre-fill default stages"
    );
  });

  it("toggles blocker resolved/reopen state and deletes blockers", () => {
    const project = makeProject();
    render(<ProgressCard project={project} />);

    fireEvent.click(
      screen.getByRole("button", { name: /resolve blocker: low cold reply rate/i })
    );
    expect(toggleBlockerResolved).toHaveBeenCalledWith("b-1");

    fireEvent.click(
      screen.getByRole("button", { name: /reopen blocker: stripe test webhook missing/i })
    );
    expect(toggleBlockerResolved).toHaveBeenCalledWith("b-2");

    fireEvent.click(
      screen.getByRole("button", { name: /delete blocker: low cold reply rate/i })
    );
    expect(deleteBlocker).toHaveBeenCalledWith("b-1");
  });
});

describe("TaskList", () => {
  const toggleTaskStatus = vi.fn();
  const addTask = vi.fn();
  const deleteTask = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    mockUseStartup.mockReturnValue({
      tasks: makeTasks(),
      toggleTaskStatus,
      addTask,
      deleteTask,
    });
  });

  afterEach(() => {
    cleanup();
  });

  it("renders tasks and filters by category", () => {
    render(<TaskList />);

    expect(screen.getByText("1/3 Done")).toBeInTheDocument();
    expect(screen.getByText("Run 3 discovery calls with FinTech PMs")).toBeInTheDocument();
    expect(screen.getByText("Ship single-loop onboarding screen")).toBeInTheDocument();

    const filter = screen.getByLabelText(/filter tasks by category/i);
    fireEvent.change(filter, { target: { value: "validation" } });

    expect(screen.getByText("Run 3 discovery calls with FinTech PMs")).toBeInTheDocument();
    expect(screen.queryByText("Ship single-loop onboarding screen")).not.toBeInTheDocument();

    fireEvent.change(filter, { target: { value: "fundraising" } });
    expect(screen.getByText(/no tasks found in this category/i)).toBeInTheDocument();
  });

  it("adds a new task via the quick-add form", () => {
    render(<TaskList />);

    fireEvent.click(screen.getByRole("button", { name: /add task/i }));
    fireEvent.change(screen.getByLabelText(/new task title/i), {
      target: { value: "  Schedule 5 pricing calls  " },
    });
    fireEvent.change(screen.getByLabelText(/new task category/i), {
      target: { value: "validation" },
    });
    fireEvent.click(screen.getByRole("button", { name: /^save$/i }));

    expect(addTask).toHaveBeenCalledWith(
      expect.objectContaining({
        title: "Schedule 5 pricing calls",
        status: "todo",
        category: "validation",
      })
    );
  });

  it("toggles task completion and deletes a task", () => {
    render(<TaskList />);

    const completeButtons = screen.getAllByRole("button", {
      name: /mark task as complete/i,
    });
    fireEvent.click(completeButtons[0]);
    expect(toggleTaskStatus).toHaveBeenCalledWith("t-1");

    fireEvent.click(
      screen.getByRole("button", {
        name: /mark task as incomplete/i,
      })
    );
    expect(toggleTaskStatus).toHaveBeenCalledWith("t-2");

    fireEvent.click(
      screen.getByRole("button", {
        name: /delete task: ship single-loop onboarding screen/i,
      })
    );
    expect(deleteTask).toHaveBeenCalledWith("t-2");
  });
});
