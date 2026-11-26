/* Приём заявок с сайта ZHUR → сообщение в Telegram.
   Netlify: Site settings → Environment variables:
     TG_BOT_TOKEN   — токен бота от @BotFather
     TG_CHAT_ID     — ваш chat_id (число; можно узнать у @userinfobot)
     ALLOWED_ORIGIN — (необязательно) адрес сайта, например https://mysite.netlify.app
   На сайте в site.js: CONTACT.endpoint = "/.netlify/functions/lead" */

const esc = (s) => String(s == null ? "" : s).replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c]));
const clip = (s, n) => String(s == null ? "" : s).trim().slice(0, n);

exports.handler = async (event) => {
  const origin = process.env.ALLOWED_ORIGIN || "*";
  const cors = {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Allow-Methods": "POST, OPTIONS"
  };
  const reply = (code, body) => ({ statusCode: code, headers: { ...cors, "Content-Type": "application/json" }, body: JSON.stringify(body) });

  if (event.httpMethod === "OPTIONS") return { statusCode: 204, headers: cors, body: "" };
  if (event.httpMethod !== "POST") return reply(405, { ok: false, error: "method" });

  let d;
  try { d = JSON.parse(event.body || "{}"); } catch (_) { return reply(400, { ok: false, error: "json" }); }

  if (d.website) return reply(200, { ok: true });                      // ловушка для спам-ботов
  const name = clip(d.name, 120), contact = clip(d.contact, 160);
  if (!name || !contact) return reply(400, { ok: false, error: "fields" });
  if (d.consent !== true) return reply(400, { ok: false, error: "consent" });

  const token = process.env.TG_BOT_TOKEN, chat = process.env.TG_CHAT_ID;
  if (!token || !chat) return reply(500, { ok: false, error: "not_configured" });

  const text = [
    "<b>Новая заявка с сайта ZHUR</b>",
    "Имя: " + esc(name),
    "Компания: " + esc(clip(d.company, 160) || "—"),
    "Контакт: " + esc(contact),
    "Сотрудников: " + esc(clip(d.people, 12) || "—"),
    "Задача: " + esc(clip(d.task, 1500) || "—"),
    "Согласие на обработку ПД: да, " + esc(clip(d.consent_at, 40))
  ].join("\n");

  try {
    const res = await fetch("https://api.telegram.org/bot" + token + "/sendMessage", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chat_id: chat, text, parse_mode: "HTML", disable_web_page_preview: true })
    });
    if (!res.ok) return reply(502, { ok: false, error: "telegram" });
    return reply(200, { ok: true });
  } catch (_) {
    return reply(502, { ok: false, error: "network" });
  }
};
