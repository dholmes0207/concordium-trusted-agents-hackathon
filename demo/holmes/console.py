"""Agent console bridge: HolmesGPT's own engine behind a small local chat API for the MandateGate dashboard.

The agent is unchanged: same HolmesGPT library (0.49.0), same config (only the mandate-gate MCP tools, all
built-in Kubernetes/bash/docker/internet toolsets off), same role instructions as `holmes ask`. This file only
replaces the terminal UI with an HTTP + server-sent events API that the dashboard (served by the gateway,
which proxies /agent/* here) turns into a chat panel.

Run it with HolmesGPT's own Python:  sh demo/holmes/holmes.sh --console
  GET  /health   -> {"ok": true, "model": ...}
  GET  /history  -> the conversation so far (user, assistant and tool items)
  POST /chat     {"message": "..."} -> text/event-stream of tool_start, tool_result, ai_message, answer, error, done
  POST /reset    -> start a new conversation
Listens on 127.0.0.1 only.
"""
import argparse
import json
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from holmes.config import Config
from holmes.core.prompt import build_initial_ask_messages
from holmes.core.tools import ToolsetTag
from holmes.utils.stream import StreamEvents

ap = argparse.ArgumentParser()
ap.add_argument("--config", required=True)
ap.add_argument("--model", default="gpt-5.4-mini")
ap.add_argument("--instructions", required=True)
ap.add_argument("--port", type=int, default=7410)
args = ap.parse_args()

config = Config.load_from_file(Path(args.config), model=args.model)
ai = config.create_toolcalling_llm(toolset_tag_filter=[ToolsetTag.CORE, ToolsetTag.CLI], enable_all_toolsets_possible=True, model=args.model)
instructions = Path(args.instructions).read_text()
tools = sorted(ai.tool_executor.tools_by_name.keys())  # what the LLM can actually call (enabled toolsets only)

lock = threading.Lock()          # one turn at a time
messages: list = []              # the LLM conversation (system, user, assistant, tool)
transcript: list = []            # what the dashboard shows


def short(s, n=1500):
    s = s if isinstance(s, str) else json.dumps(s)
    return s if len(s) <= n else s[:n] + "…"


def run_turn(text, emit):
    """Runs one user turn through HolmesGPT and emits simplified events."""
    global messages
    if not messages:
        messages = build_initial_ask_messages(text, None, ai.tool_executor, config.get_skill_catalog(), instructions)
    else:
        messages.append({"role": "user", "content": text})
    transcript.append({"role": "user", "content": text})
    for ev in ai.call_stream(msgs=messages):
        d = ev.data or {}
        if ev.event == StreamEvents.START_TOOL:
            item = {"role": "tool", "id": d.get("id"), "name": d.get("tool_name"), "status": "running"}
            transcript.append(item)
            emit("tool_start", item)
        elif ev.event == StreamEvents.TOOL_RESULT:
            res = d.get("result") or {}
            item = next((x for x in transcript if x.get("role") == "tool" and x.get("id") == d.get("tool_call_id")), None)
            out = {"role": "tool", "id": d.get("tool_call_id"), "name": d.get("tool_name"), "status": str(res.get("status", "")).split(".")[-1].lower(),
                   "params": res.get("params") or {}, "data": short(res.get("data") or ""), "error": res.get("error")}
            if item is not None:
                item.update(out)
            else:
                transcript.append(out)
            emit("tool_result", out)
        elif ev.event == StreamEvents.AI_MESSAGE:
            if d.get("content"):
                transcript.append({"role": "assistant", "content": d["content"], "interim": True})
                emit("ai_message", {"content": d["content"]})
        elif ev.event == StreamEvents.ANSWER_END:
            messages = d.get("messages") or messages
            transcript.append({"role": "assistant", "content": d.get("content") or ""})
            emit("answer", {"content": d.get("content") or ""})
        elif ev.event == StreamEvents.ERROR:
            emit("error", {"message": short(d.get("message") or d.get("description") or json.dumps(d), 400)})


class Handler(BaseHTTPRequestHandler):
    def log_message(self, *a):
        pass

    def _json(self, code, body):
        raw = json.dumps(body).encode()
        self.send_response(code)
        self.send_header("content-type", "application/json")
        self.send_header("content-length", str(len(raw)))
        self.end_headers()
        self.wfile.write(raw)

    def do_GET(self):
        if self.path == "/health":
            return self._json(200, {"ok": True, "model": args.model, "agent": "HolmesGPT", "tools": tools})
        if self.path == "/history":
            return self._json(200, {"items": transcript, "busy": lock.locked()})
        self._json(404, {"error": "not found"})

    def do_POST(self):
        size = int(self.headers.get("content-length") or 0)
        if size > 8192:
            return self._json(413, {"error": "too large"})
        body = json.loads(self.rfile.read(size) or b"{}")
        if self.path == "/reset":
            if lock.locked():
                return self._json(409, {"error": "busy"})
            messages.clear(); transcript.clear()
            return self._json(200, {"ok": True})
        if self.path != "/chat":
            return self._json(404, {"error": "not found"})
        text = str(body.get("message") or "").strip()[:2000]
        if not text:
            return self._json(400, {"error": "empty message"})
        if not lock.acquire(blocking=False):
            return self._json(409, {"error": "HolmesGPT is still working on the previous message"})
        try:
            self.send_response(200)
            self.send_header("content-type", "text/event-stream")
            self.send_header("cache-control", "no-store")
            self.end_headers()

            def emit(kind, data):
                self.wfile.write(f"event: {kind}\ndata: {json.dumps(data)}\n\n".encode())
                self.wfile.flush()

            try:
                run_turn(text, emit)
            except Exception as e:  # report, keep the bridge alive
                emit("error", {"message": short(str(e), 400)})
            emit("done", {})
        except (BrokenPipeError, ConnectionResetError):
            pass
        finally:
            lock.release()


print(f"HolmesGPT agent console bridge on http://127.0.0.1:{args.port} (model {args.model}; tools: {', '.join(tools) or 'mandate-gate'})", flush=True)
ThreadingHTTPServer(("127.0.0.1", args.port), Handler).serve_forever()
