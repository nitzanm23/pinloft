/**
 * PinLoft: Markdown export.
 *
 * Turns a conversation into a Markdown file the user can keep or share. Pictures are listed by
 * their prompt. They are downloaded separately from the conversation.
 */

import type { Conversation } from "../state/model.ts";

/**
 * Writes a conversation as Markdown.
 */
export function toMarkdown(
  conversation: Conversation,
  personaName: string,
): string {
  const date = new Date(conversation.createdAt).toLocaleDateString("en-US", {
    dateStyle: "long",
  });
  const lines = [
    `# ${conversation.title}`,
    "",
    `_Exported from PinLoft · ${date} · Persona: ${personaName}_`,
  ];

  conversation.messages.forEach((message, index) => {
    const previous = conversation.messages[index - 1];
    if (message.role === "user") {
      lines.push(
        "",
        message.mode === "image" ? "## You (image prompt)" : "## You",
        "",
        message.content,
      );
    } else if (message.image) {
      lines.push(
        "",
        "## PinLoft",
        "",
        `_[Image generated from: "${previous?.content ?? ""}"]_`,
      );
    } else {
      lines.push("", "## PinLoft", "", message.content);
      if (message.ending === "stopped")
        lines.push("", "_(Stopped before the end.)_");
    }
  });
  return `${lines.join("\n")}\n`;
}

/**
 * Downloads text as a file.
 */
export function downloadText(text: string, fileName: string): void {
  const url = URL.createObjectURL(
    new Blob([text], { type: "text/markdown;charset=utf-8" }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
