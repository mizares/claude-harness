#!/usr/bin/env node

/**
 * Stop / Notification Hook — notification-hook
 *
 * Sends a macOS desktop notification when:
 *  - Claude finishes a response (Stop event)
 *  - Claude needs user attention (Notification event)
 *
 * Always exits 0 — informational only, never blocks.
 */

const { execSync } = require("child_process");

const MESSAGES = {
  stop: {
    title: "Claude Code",
    subtitle: "Respuesta lista",
    body: "Claude terminó de responder.",
    sound: "Glass",
  },
  notification: {
    title: "Claude Code",
    subtitle: "Necesita tu atención",
    body: "Claude está esperando tu input.",
    sound: "Ping",
  },
};

async function readStdin() {
  const chunks = [];
  for await (const chunk of process.stdin) chunks.push(chunk);
  return JSON.parse(Buffer.concat(chunks).toString());
}

function notify({ title, subtitle, body, sound }) {
  const escape = (s) => s.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
  const script = [
    `display notification "${escape(body)}"`,
    `with title "${escape(title)}"`,
    `subtitle "${escape(subtitle)}"`,
    `sound name "${escape(sound)}"`,
  ].join(" ");

  execSync(`osascript -e '${script}'`, { stdio: "ignore" });
}

async function main() {
  let input;
  try {
    input = await readStdin();
  } catch {
    process.exit(0);
  }

  const hookType = (input.hook_event_name || "").toLowerCase();

  try {
    if (hookType === "stop") {
      notify(MESSAGES.stop);
    } else if (hookType === "notification") {
      const customBody = input.message || MESSAGES.notification.body;
      notify({ ...MESSAGES.notification, body: customBody });
    }
  } catch {
    // osascript not available or failed — fail silently
  }

  process.exit(0);
}

main().catch(() => process.exit(0));
