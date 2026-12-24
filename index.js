import { DurableObject } from "cloudflare:workers";
import page from "./page.html";

const DAY = 86400000;
const BAD = /\b(fuck|bitch|dick|pussy|nude|porn|sex)\w*|চুদ|মাগী|খানকি|বাল\s?ছাল/i;
const LINK = /(https?:\/\/|www\.|\b[\w-]+\.(com|net|org|bd|io|me|xyz)\b)/i;
const PHONE = /([0-9০-৯][\s-]?){8,}/;

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (url.pathname === "/ws") {
      if (req.headers.get("Upgrade") !== "websocket") return new Response("Expected websocket", { status: 426 });
      if (req.headers.get("Origin") !== url.origin) return new Response("Forbidden", { status: 403 });
      return env.LOBBY.get(env.LOBBY.idFromName("main")).fetch(req);
    }
    if (url.pathname !== "/") return new Response("Not found", { status: 404 });
    return new Response(page, { headers: { "content-type": "text/html;charset=utf-8" } });
  }
};

const send = (ws, data) => { try { ws.send(JSON.stringify(data)); } catch {} };

export class Lobby extends DurableObject {
  async fetch(req) {
    const raw = new TextEncoder().encode(req.headers.get("CF-Connecting-IP") || "local");
    const hash = await crypto.subtle.digest("SHA-256", raw);
    const ip = [...new Uint8Array(hash)].slice(0, 12).map(b => b.toString(16).padStart(2, "0")).join("");
    const [client, server] = Object.values(new WebSocketPair());
    const id = crypto.randomUUID();
    this.ctx.acceptWebSocket(server, [id]);
    server.serializeAttachment({ id, ip, cid: id, state: "idle", peer: null, blocked: [], last: null, at: 0 });
    send(server, { t: "count", n: this.count() });
    return new Response(null, { status: 101, webSocket: client });
  }

  count() { return this.ctx.getWebSockets().filter(w => w.readyState === 1).length; }
  peer(me) { return me.peer ? this.ctx.getWebSockets(me.peer)[0] : null; }

  end(ws) {
    const me = ws.deserializeAttachment();
    const other = this.peer(me);
    if (other) {
      const o = other.deserializeAttachment();
      if (o.peer === me.id) {
        other.serializeAttachment({ ...o, state: "idle", peer: null });
        send(other, { t: "ended" });
      }
    }
    ws.serializeAttachment({ ...me, state: "idle", peer: null });
  }

  find(ws) {
    this.end(ws);
    const me = ws.deserializeAttachment();
    for (const other of this.ctx.getWebSockets()) {
      if (other === ws || other.readyState !== 1) continue;
      const o = other.deserializeAttachment();
      if (o.state !== "waiting" || o.cid === me.cid || o.cid === me.last) continue;
      if (me.blocked.includes(o.cid) || o.blocked.includes(me.cid)) continue;
      ws.serializeAttachment({ ...me, state: "chat", peer: o.id, last: o.cid });
      other.serializeAttachment({ ...o, state: "chat", peer: me.id, last: me.cid });
      send(ws, { t: "matched" });
      send(other, { t: "matched" });
      return;
    }
    ws.serializeAttachment({ ...me, state: "waiting" });
    send(ws, { t: "waiting" });
  }

  async webSocketMessage(ws, text) {
    if (typeof text !== "string" || text.length > 4000) return;
    let m;
    try { m = JSON.parse(text); } catch { return; }
    if (!m) return;
    let me = ws.deserializeAttachment();
    if (m.t === "count") return send(ws, { t: "count", n: this.count() });
    if (m.t === "find") {
      const until = await this.ctx.storage.get("ban:" + me.ip);
      if (until > Date.now()) return send(ws, { t: "banned" });
      me = ws.deserializeAttachment();
      me.cid = String(m.cid || me.id).slice(0, 40);
      me.blocked = Array.isArray(m.blocked) ? m.blocked.slice(-30).map(String) : [];
      ws.serializeAttachment(me);
      return this.find(ws);
    }
    if (m.t === "end") { this.end(ws); return send(ws, { t: "stopped" }); }
    const other = this.peer(me);
    if (!other || me.state !== "chat") return;
    const o = other.deserializeAttachment();
    if (m.t === "typing") return send(other, { t: "typing" });
    if (m.t === "msg") {
      const body = String(m.body || "").trim().slice(0, 500);
      if (!body) return;
      if (Date.now() - me.at < 500) return send(ws, { t: "note", body: "Slow down a little." });
      if (BAD.test(body) || LINK.test(body) || PHONE.test(body))
        return send(ws, { t: "note", body: "Not sent: links, phone numbers and abusive words are blocked." });
      ws.serializeAttachment({ ...me, at: Date.now() });
      send(ws, { t: "mine", body });
      return send(other, { t: "msg", body });
    }
    if (m.t === "block" || m.t === "report") {
      me.blocked = [...me.blocked, o.cid].slice(-30);
      ws.serializeAttachment(me);
      send(ws, { t: "blocked", cid: o.cid });
      this.end(ws);
      if (m.t === "report") {
        const key = "rep:" + o.ip;
        const list = ((await this.ctx.storage.get(key)) || []).filter(r => Date.now() - r.at < DAY && r.by !== me.ip);
        list.push({ by: me.ip, at: Date.now() });
        await this.ctx.storage.put(key, list);
        if (list.length >= 3) await this.ctx.storage.put("ban:" + o.ip, Date.now() + DAY);
      }
    }
  }

  webSocketClose(ws) { this.end(ws); try { ws.close(1000); } catch {} }
  webSocketError(ws) { this.end(ws); }
}
