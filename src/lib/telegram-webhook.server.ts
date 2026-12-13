import { Pool } from "@neondatabase/serverless";

const NEW_CONVERSATION_WINDOW_MS = 24 * 60 * 60 * 1000;
export const TELEGRAM_WEBHOOK_PATH = "/api/telegram/webhook";

const WELCOME_TEXT = `
💣💣💣💣💣💣💣💣💣💣💣💣
📌 COME VERIFICARSI 📌

1️⃣ SCREEN DEL VOSTRO PROFILO INSTAGRAM REALE, NO FAKE! 📸
(NECESSARIO SEGUIRE IL NOSTRO PROFILO SOCIAL ✅)

2️⃣ SELFIE LIVE CON DITA COSÌ 🤞
`;

const WELCOME_KEYBOARD = {
  inline_keyboard: [
    [{ text: "🛒 VETRINA", url: "https://hsh.hazebmb22.workers.dev/" }],
    [{ text: "📩 CONTATTAMI", url: "https://t.me/zio_biod001" }],
    [{ text: "👥 GRUPPO TELEGRAM", url: "https://t.me/+uKGY2NmftZY4YzVk" }],
    [{ text: "📸 SOCIAL MEDIA", url: "https://www.instagram.com/h4sh_bomb0.1/" }],
  ],
};

type WorkerEnvironment = {
  BOT_TOKEN?: string;
  DATABASE_URL?: string;
  TELEGRAM_WEBHOOK_SECRET?: string;
};

type IncomingMessage = {
  chatId: number;
  chatType: string;
  userId: number;
  isBot: boolean;
  businessConnectionId?: string;
};

type LastMessageRow = {
  last_message_at: Date | string;
};

let schemaReady: Promise<void> | undefined;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function getWorkerEnvironment(value: unknown): WorkerEnvironment | undefined {
  if (!isRecord(value)) return undefined;

  return {
    BOT_TOKEN: typeof value.BOT_TOKEN === "string" ? value.BOT_TOKEN : undefined,
    DATABASE_URL: typeof value.DATABASE_URL === "string" ? value.DATABASE_URL : undefined,
    TELEGRAM_WEBHOOK_SECRET:
      typeof value.TELEGRAM_WEBHOOK_SECRET === "string"
        ? value.TELEGRAM_WEBHOOK_SECRET
        : undefined,
  };
}

function parseIncomingMessage(value: unknown): IncomingMessage | undefined {
  if (!isRecord(value) || !isRecord(value.chat) || !isRecord(value.from)) return undefined;

  const { chat, from } = value;
  if (
    typeof chat.id !== "number" ||
    !Number.isSafeInteger(chat.id) ||
    typeof chat.type !== "string" ||
    typeof from.id !== "number" ||
    !Number.isSafeInteger(from.id)
  ) {
    return undefined;
  }

  return {
    chatId: chat.id,
    chatType: chat.type,
    userId: from.id,
    isBot: from.is_bot === true,
    businessConnectionId:
      typeof value.business_connection_id === "string"
        ? value.business_connection_id
        : undefined,
  };
}

function isNewConversation(lastMessageAt: Date | string, now: Date): boolean {
  const lastMessageTime =
    lastMessageAt instanceof Date ? lastMessageAt.getTime() : Date.parse(lastMessageAt);

  if (!Number.isFinite(lastMessageTime)) {
    throw new Error("Invalid last_message_at timestamp in Neon.");
  }

  return now.getTime() - lastMessageTime >= NEW_CONVERSATION_WINDOW_MS;
}

async function ensureDatabaseSchema(pool: Pool): Promise<void> {
  if (!schemaReady) {
    schemaReady = (async () => {
      await pool.query(`
        CREATE TABLE IF NOT EXISTS utenti_avvisati (
          user_id BIGINT PRIMARY KEY,
          data_avviso TIMESTAMPTZ NOT NULL,
          last_message_at TIMESTAMPTZ
        )
      `);
      await pool.query(
        "ALTER TABLE utenti_avvisati ADD COLUMN IF NOT EXISTS last_message_at TIMESTAMPTZ",
      );
      await pool.query(`
        UPDATE utenti_avvisati
        SET last_message_at = COALESCE(data_avviso, clock_timestamp())
        WHERE last_message_at IS NULL
      `);
      await pool.query(
        "ALTER TABLE utenti_avvisati ALTER COLUMN last_message_at SET NOT NULL",
      );
    })().catch((error: unknown) => {
      schemaReady = undefined;
      throw error;
    });
  }

  await schemaReady;
}

async function callTelegram(
  token: string,
  method: "sendPhoto" | "sendMessage",
  payload: Record<string, unknown>,
): Promise<void> {
  let response: Response;
  try {
    response = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(payload),
    });
  } catch {
    throw new Error(`Telegram ${method} request failed.`);
  }

  let result: unknown;
  try {
    result = await response.json();
  } catch {
    throw new Error(`Telegram ${method} returned an invalid response.`);
  }

  if (!response.ok || !isRecord(result) || result.ok !== true) {
    const description =
      isRecord(result) && typeof result.description === "string"
        ? result.description
        : `HTTP ${response.status}`;
    throw new Error(`Telegram ${method} failed: ${description}`);
  }
}

async function sendWelcome(
  request: Request,
  token: string,
  databaseUrl: string,
  message: IncomingMessage,
  userId: number,
): Promise<void> {
  const pool = new Pool({ connectionString: databaseUrl, max: 1 });

  try {
    await ensureDatabaseSchema(pool);
    const client = await pool.connect();
    let transactionOpen = false;

    try {
      await client.query("BEGIN");
      transactionOpen = true;
      await client.query("SELECT pg_advisory_xact_lock($1::bigint)", [userId]);

      const { rows } = await client.query<LastMessageRow>(
        "SELECT last_message_at FROM utenti_avvisati WHERE user_id = $1",
        [userId],
      );
      const now = new Date();
      const previousMessage = rows[0];

      if (previousMessage && !isNewConversation(previousMessage.last_message_at, now)) {
        await client.query(
          "UPDATE utenti_avvisati SET last_message_at = $2 WHERE user_id = $1",
          [userId, now],
        );
        await client.query("COMMIT");
        transactionOpen = false;
        return;
      }

      const businessFields = message.businessConnectionId
        ? { business_connection_id: message.businessConnectionId }
        : {};

      await callTelegram(token, "sendPhoto", {
        chat_id: message.chatId,
        photo: new URL("/logo.jpg", request.url).toString(),
        caption: "<b>Benvenuto! Scegli un'opzione qui sotto:</b>",
        parse_mode: "HTML",
        reply_markup: WELCOME_KEYBOARD,
        ...businessFields,
      });
      await callTelegram(token, "sendMessage", {
        chat_id: message.chatId,
        text: WELCOME_TEXT,
        parse_mode: "HTML",
        ...businessFields,
      });

      if (previousMessage) {
        await client.query(
          `UPDATE utenti_avvisati
           SET data_avviso = clock_timestamp(), last_message_at = $2
           WHERE user_id = $1`,
          [userId, now],
        );
      } else {
        await client.query(
          `INSERT INTO utenti_avvisati (user_id, data_avviso, last_message_at)
           VALUES ($1, clock_timestamp(), $2)`,
          [userId, now],
        );
      }

      await client.query("COMMIT");
      transactionOpen = false;
    } catch (error) {
      if (transactionOpen) {
        try {
          await client.query("ROLLBACK");
        } catch {
          console.error("Failed to roll back Telegram welcome transaction.");
        }
      }
      throw error;
    } finally {
      client.release();
    }
  } finally {
    await pool.end();
  }
}

function errorText(error: unknown, secrets: string[]): string {
  let message = error instanceof Error ? `${error.name}: ${error.message}` : "Unknown error";
  for (const secret of secrets) {
    if (secret) message = message.split(secret).join("[redacted]");
  }
  return message;
}

export async function handleTelegramWebhook(
  request: Request,
  environment: unknown,
): Promise<Response> {
  if (request.method !== "POST") {
    return new Response("Method not allowed", {
      status: 405,
      headers: { allow: "POST" },
    });
  }

  const env = getWorkerEnvironment(environment);
  if (!env?.BOT_TOKEN || !env.DATABASE_URL || !env.TELEGRAM_WEBHOOK_SECRET) {
    console.error("Telegram webhook is missing one or more required Worker secrets.");
    return new Response("Webhook is not configured", { status: 500 });
  }

  if (
    request.headers.get("x-telegram-bot-api-secret-token") !== env.TELEGRAM_WEBHOOK_SECRET
  ) {
    return new Response("Unauthorized", { status: 401 });
  }

  let update: unknown;
  try {
    update = await request.json();
  } catch {
    return new Response("Invalid JSON", { status: 400 });
  }

  if (!isRecord(update)) {
    return new Response("OK");
  }

  if (isRecord(update.business_connection)) {
    console.info("Telegram Business connection updated.", {
      enabled: update.business_connection.is_enabled === true,
      canReply: update.business_connection.can_reply === true,
    });
    return new Response("OK");
  }

  const isBusinessMessage = isRecord(update.business_message);
  const message = parseIncomingMessage(
    isBusinessMessage ? update.business_message : update.message,
  );
  if (!message || message.chatType !== "private" || message.isBot) {
    return new Response("OK");
  }

  if (isBusinessMessage && !message.businessConnectionId) {
    console.warn("Business message received without business_connection_id.");
    return new Response("OK");
  }

  const userId = isBusinessMessage ? message.userId : -message.userId;

  try {
    await sendWelcome(request, env.BOT_TOKEN, env.DATABASE_URL, message, userId);
    return new Response("OK");
  } catch (error) {
    console.error(
      "Telegram webhook processing failed:",
      errorText(error, [
        env.BOT_TOKEN,
        env.DATABASE_URL,
        env.TELEGRAM_WEBHOOK_SECRET,
      ]),
    );
    return new Response("Webhook processing failed", { status: 500 });
  }
}
