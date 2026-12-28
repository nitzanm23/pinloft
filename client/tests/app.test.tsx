/**
 * PinLoft: interface tests.
 *
 * The whole app rendered in a simulated browser, with fetch answering like the server: connecting,
 * writing and sending, streaming, the composer's keys, safe Markdown, conversations, settings, and
 * the wall.
 */

import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import App from "../src/App.tsx";
import { useConversations } from "../src/state/conversations.ts";
import { useSettings } from "../src/state/settings.ts";
import { config, replyOf } from "./helpers.ts";

// --- Fake server ---
const chatReplies: Response[] = [];
const fetchMock = vi.fn(
  async (input: RequestInfo | URL, _init?: RequestInit) => {
    const url = String(input);
    if (url.endsWith("/health")) return Response.json({ status: "ok" });
    if (url.endsWith("/config")) return Response.json(config);
    if (url.endsWith("/chat"))
      return chatReplies.shift() ?? replyOf("Default reply");
    return new Response(null, { status: 404 });
  },
);

beforeEach(() => {
  chatReplies.length = 0;
  fetchMock.mockClear();
  vi.stubGlobal("fetch", fetchMock);
  window.location.hash = "#/";
});

async function openApp() {
  const user = userEvent.setup();
  render(<App />);
  await screen.findByText("Answers by Cloudflare Workers AI");
  return user;
}

const messageBox = () => screen.getByRole("textbox", { name: "Message" });

// --- Starting ---
describe("starting a conversation", () => {
  it("connects to the server and offers its models", async () => {
    await openApp();
    const model = screen.getByRole("combobox", { name: "Chat model" });
    expect(
      within(model)
        .getAllByRole("option")
        .map((option) => option.textContent),
    ).toEqual(["Gemma 4 26B", "Llama 3.3 70B"]);
  });

  it("fills the message box from a starter without sending it", async () => {
    const user = await openApp();
    await user.click(screen.getByRole("button", { name: /Sketch a scene/ }));

    expect(screen.getByRole("radio", { name: "Image" })).toBeChecked();
    const prompt = screen.getByRole<HTMLTextAreaElement>("textbox", {
      name: "Describe the image",
    });
    expect(prompt.value).toContain("artist's loft");
    expect(
      fetchMock.mock.calls.some(([url]) => String(url).includes("/images")),
    ).toBe(false);
  });

  it("sends with Enter, keeps Shift+Enter for new lines, and shows the reply", async () => {
    chatReplies.push(replyOf("**Bold** answer"));
    const user = await openApp();
    await user.type(
      messageBox(),
      "First line{Shift>}{Enter}{/Shift}second line",
    );
    expect(messageBox()).toHaveValue("First line\nsecond line");

    await user.keyboard("{Enter}");

    expect(
      await screen.findByText("Bold", { selector: "strong" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { level: 1, name: "First line" }),
    ).toBeInTheDocument();
    expect(window.location.hash).toMatch(/^#\/c\/[\w-]+$/);
    expect(messageBox()).toHaveValue("");
  });
});

// --- Safety ---
describe("reply rendering", () => {
  it("shows HTML in a reply as text and removes unsafe links", async () => {
    chatReplies.push(
      replyOf(
        '<img src=x onerror="alert(1)"> and [click](javascript:alert(1)) and [docs](https://example.com)',
      ),
    );
    const user = await openApp();
    await user.type(messageBox(), "Show me HTML{Enter}");

    const reply = await screen.findByRole("article", { name: "Reply" });
    await waitFor(() => expect(reply.textContent).toContain("and docs"));
    expect(reply.querySelector("img")).toBeNull();
    expect(within(reply).getByRole("link", { name: "docs" })).toHaveAttribute(
      "rel",
      "noopener noreferrer",
    );
    const unsafe = within(reply).getByText("click");
    expect(unsafe.getAttribute("href") ?? "").not.toContain("javascript");
  });
});

// --- Conversations ---
describe("conversations", () => {
  it("lists conversations, finds them by search, and deletes one after confirming", async () => {
    chatReplies.push(replyOf("Paris is lovely"), replyOf("Tokyo is huge"));
    const user = await openApp();
    await user.type(messageBox(), "Tell me about Paris{Enter}");
    await screen.findByText("Paris is lovely");
    await user.click(
      screen.getAllByRole("button", { name: "New conversation" })[0]!,
    );
    await user.type(messageBox(), "Tell me about Tokyo{Enter}");
    await screen.findByText("Tokyo is huge");

    const nav = screen.getAllByRole("navigation", {
      name: "Conversations",
    })[0]!;
    await user.type(within(nav).getByRole("searchbox"), "paris");
    expect(
      within(nav)
        .getAllByRole("link")
        .map((link) => link.getAttribute("aria-label") ?? link.textContent),
    ).toEqual(["PinLoft", "Tell me about Paris"]);

    await user.click(
      screen.getByRole("button", { name: "Delete conversation" }),
    );
    const confirm = await screen.findByRole("dialog", {
      name: "Delete this conversation?",
    });
    await user.click(
      within(confirm).getByRole("button", { name: "Delete conversation" }),
    );
    await waitFor(() =>
      expect(useConversations.getState().conversations).toHaveLength(1),
    );
    expect(useConversations.getState().conversations[0]!.title).toBe(
      "Tell me about Paris",
    );
  });

  it("renames a conversation in place", async () => {
    chatReplies.push(replyOf("Ok"));
    const user = await openApp();
    await user.type(messageBox(), "Draft an email{Enter}");
    await screen.findByText("Ok");

    await user.click(screen.getByRole("button", { name: "Rename" }));
    const title = screen.getByRole("textbox", { name: "Conversation title" });
    await user.clear(title);
    await user.type(title, "Email to the team{Enter}");

    expect(
      screen.getByRole("heading", { level: 1, name: "Email to the team" }),
    ).toBeInTheDocument();
  });

  it("explains why a new conversation cannot send while another reply is written, and stops it", async () => {
    const held = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(
          new TextEncoder().encode('data: {"type":"start","model":"m"}\n\n'),
        );
      },
    });
    chatReplies.push(
      new Response(held, { headers: { "Content-Type": "text/event-stream" } }),
    );
    const user = await openApp();
    await user.type(messageBox(), "A long question{Enter}");
    await user.click(
      screen.getAllByRole("button", { name: "New conversation" })[0]!,
    );

    expect(
      await screen.findByText(
        "A reply is still being written in another conversation.",
      ),
    ).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Stop it" }));
    expect(
      screen.queryByText(
        "A reply is still being written in another conversation.",
      ),
    ).not.toBeInTheDocument();
  });

  it("returns to a new conversation for an address that does not exist", async () => {
    window.location.hash = "#/c/missing";
    await openApp();
    expect(
      screen.getByRole("heading", { level: 1, name: "New conversation" }),
    ).toBeInTheDocument();
  });
});

// --- Settings ---
describe("settings", () => {
  it("validates a new persona and offers it next to the message box", async () => {
    const user = await openApp();
    await user.click(screen.getAllByRole("button", { name: "Settings" })[0]!);
    await user.click(
      await screen.findByRole("button", { name: "New persona" }),
    );
    await user.type(screen.getByRole("textbox", { name: "Name" }), "P");
    await user.click(screen.getByRole("button", { name: "Save persona" }));
    expect(screen.getByText("Use at least 2 characters")).toBeInTheDocument();

    await user.type(
      screen.getByRole("textbox", { name: "Name" }),
      "roduct manager",
    );
    await user.type(
      screen.getByRole("textbox", { name: "Instruction" }),
      "Write user stories with acceptance criteria.",
    );
    await user.click(screen.getByRole("button", { name: "Save persona" }));

    expect(useSettings.getState().customPersonas[0]?.name).toBe(
      "Product manager",
    );
    await user.click(screen.getByRole("button", { name: "Close" }));
    const persona = screen.getByRole("combobox", { name: "Persona" });
    expect(
      within(persona).getByRole("option", { name: "Product manager" }),
    ).toBeInTheDocument();
  });

  it("switches the theme", async () => {
    const user = await openApp();
    await user.click(screen.getAllByRole("button", { name: "Settings" })[0]!);
    await user.click(await screen.findByRole("radio", { name: "Dark" }));
    expect(document.documentElement.dataset.theme).toBe("dark");
  });
});

// --- The wall ---
describe("the wall", () => {
  async function conversationWithReply() {
    chatReplies.push(replyOf("Keep the API small and versioned."));
    const user = await openApp();
    await user.type(messageBox(), "How should I design the API?{Enter}");
    await screen.findByText("Keep the API small and versioned.");
    return user;
  }

  it("pins a reply, shows it on the wall, and goes back to it", async () => {
    const user = await conversationWithReply();
    const pin = screen.getByRole("button", { name: "Pin to wall" });
    await user.click(pin);
    expect(pin).toHaveAttribute("aria-pressed", "true");

    // The test window is narrower than the xl breakpoint, so the wall is a tab.
    await user.click(screen.getByRole("tab", { name: /Wall/ }));
    const wall = screen.getByRole("tabpanel", { name: /Wall/ });
    expect(within(wall).getByText("1 pinned")).toBeInTheDocument();

    await user.click(
      within(wall).getByRole("button", {
        name: /Show in the conversation: Keep the API small/,
      }),
    );
    expect(screen.getByRole("tab", { name: "Conversation" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    expect(screen.getByText("Keep the API small and versioned.")).toBeVisible();
  });

  it("unpins from the wall and explains an empty one", async () => {
    const user = await conversationWithReply();
    await user.click(screen.getByRole("button", { name: "Pin to wall" }));
    await user.click(screen.getByRole("tab", { name: /Wall/ }));
    await user.click(screen.getByRole("button", { name: "Unpin" }));

    expect(screen.getByText("Nothing pinned yet")).toBeInTheDocument();
    await user.click(screen.getByRole("tab", { name: "Conversation" }));
    expect(screen.getByRole("button", { name: "Pin to wall" })).toHaveAttribute(
      "aria-pressed",
      "false",
    );
  });

  it("moves between the tabs with the arrow keys", async () => {
    const user = await conversationWithReply();
    const conversationTab = screen.getByRole("tab", { name: "Conversation" });
    conversationTab.focus();

    await user.keyboard("{ArrowRight}");
    const wallTab = screen.getByRole("tab", { name: /Wall/ });
    expect(wallTab).toHaveFocus();
    expect(wallTab).toHaveAttribute("aria-selected", "true");
    expect(conversationTab).toHaveAttribute("tabindex", "-1");

    await user.keyboard("{Home}");
    expect(conversationTab).toHaveFocus();
    expect(screen.getByRole("textbox", { name: "Message" })).toBeVisible();
  });
});
