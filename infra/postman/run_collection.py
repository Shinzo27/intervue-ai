"""Executes the updated Postman collection's chain against the live backend.

Mirrors the collection order: health -> auth -> org -> pipeline -> stages ->
questions -> rubrics -> job publish -> invite -> interview runtime -> internal
capability surface. Verifies status codes and variable chaining, printing a
run report. Python stdlib only (urllib + cookiejar for Better Auth sessions).
"""

import json
import os
import time
import urllib.error
import urllib.request
import http.cookiejar
from datetime import datetime, timezone
from pathlib import Path

# Override when :3000 is taken, e.g. INTERVUE_API_URL=http://localhost:3010
BASE = os.environ.get("INTERVUE_API_URL", "http://localhost:3000").rstrip("/")
RUN_TAG = str(int(time.time()))

# Wait for the backend to be reachable before starting the chain.
for attempt in range(30):
    try:
        with urllib.request.urlopen(f"{BASE}/api/health", timeout=5) as r:
            if r.status == 200:
                print(f"backend ready (attempt {attempt + 1})")
                break
    except Exception:
        pass
    time.sleep(2)
else:
    raise SystemExit("backend did not become ready within 60s")

# Resolve the internal service secret, in order:
#   1. INTERNAL_SERVICE_SECRET env var (explicit override)
#   2. services/backend/.env, resolved relative to this repo (local dev)
#   3. the docker-compose default (full stack has no backend .env file)
INTERNAL_SERVICE_SECRET = os.environ.get("INTERNAL_SERVICE_SECRET")
if not INTERNAL_SERVICE_SECRET:
    backend_env = Path(__file__).resolve().parents[2] / "services" / "backend" / ".env"
    if backend_env.is_file():
        for line in backend_env.read_text(encoding="utf-8").splitlines():
            if line.startswith("INTERNAL_SERVICE_SECRET="):
                INTERNAL_SERVICE_SECRET = line.split("=", 1)[1].strip().strip('"')
                break
if not INTERNAL_SERVICE_SECRET:
    INTERNAL_SERVICE_SECRET = "dev-internal-service-secret"

jar = http.cookiejar.CookieJar()
opener = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(jar))

results = []


def call(name, method, path, body=None, headers=None, auth=False, expect=(200, 201)):
    url = f"{BASE}{path}"
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(url, data=data, method=method)
    req.add_header("Content-Type", "application/json")
    # Better Auth rejects auth-route POSTs without an Origin header
    # (MISSING_OR_NULL_ORIGIN). The Postman collection sends the same header.
    if path.startswith("/api/auth"):
        req.add_header("Origin", "http://localhost:3001")
    for k, v in (headers or {}).items():
        req.add_header(k, v)
    status, payload = None, None
    try:
        with opener.open(req, timeout=60) as resp:
            status = resp.status
            payload = json.loads(resp.read().decode() or "{}")
    except urllib.error.HTTPError as e:
        status = e.code
        try:
            payload = json.loads(e.read().decode() or "{}")
        except Exception:
            payload = {}
    ok = status in expect
    results.append((name, method, path, status, ok))
    print(f"{'PASS' if ok else 'FAIL'} {status} {method:6} {name}")
    if not ok:
        msg = ""
        if isinstance(payload, dict):
            msg = payload.get("message", "")
            if isinstance(msg, list):
                msg = ", ".join(msg)
        print(f"     -> {msg}")
    return payload


def require_id(value, label):
    if not value:
        raise SystemExit(f"ABORT: {label} was not set — cannot continue the chain")
    return value


def data_of(payload):
    """Public endpoints wrap in {success, data}; internal are raw."""
    if isinstance(payload, dict) and "data" in payload and "success" in payload:
        return payload["data"]
    return payload


# ---------------------------------------------------------------- 00 health

call("Health", "GET", "/api/health", expect=(200,))

# ------------------------------------------------------- 01 auth (fresh user)

email = f"runner-{RUN_TAG}@intervue.test"
call("Sign Up", "POST", "/api/auth/sign-up/email",
     body={"email": email, "password": "RunnerSecure!2026", "name": "Collection Runner"},
     expect=(200, 201))
call("Sign In", "POST", "/api/auth/sign-in/email",
     body={"email": email, "password": "RunnerSecure!2026"}, expect=(200,))

# ------------------------------------------------------- 02 organization

org = call("Create Organization", "POST", "/api/auth/organization/create",
           body={"name": "Runner Org", "slug": f"runner-org-{RUN_TAG}"})
org_id = require_id(data_of(org).get("id"), "organizationId")
call("Set Active Organization", "POST", "/api/auth/organization/set-active",
     body={"organizationId": org_id})
print(f"     organizationId = {org_id}")
print(f"     runner email = {email}  (dev credentials for dashboard sign-in)")

# ------------------------------------------------------------- 03 pipelines

pipe = data_of(call("Create Pipeline", "POST", "/api/pipelines", body={"name": "Backend Interview"}))
pipeline_id = require_id(pipe.get("id"), "pipelineId")
print(f"     pipelineId = {pipeline_id}")

# ---------------------------------------------------------- 04/05/06/07 stages

stage = data_of(call("Create Stage - Technical", "POST", f"/api/pipelines/{pipeline_id}/stages",
                     body={"name": "Technical", "order": 1}))
stage2 = data_of(call("Create Stage - Project", "POST", f"/api/pipelines/{pipeline_id}/stages",
                      body={"name": "Project Experience", "order": 2}))
stage_id = stage.get("id", "")

q1 = data_of(call("Create Question - SQL vs NoSQL", "POST", f"/api/stages/{stage_id}/questions",
                  body={"question": "Explain SQL vs NoSQL databases.", "type": "MULTI_LINE", "order": 1}))
q2 = data_of(call("Create Question - Rate Limiter", "POST", f"/api/stages/{stage_id}/questions",
                  body={"question": "How would you design a rate limiter?", "type": "MULTI_LINE", "order": 2}))
q3 = data_of(call("Create Question - Project (stage 2)", "POST", f"/api/stages/{stage2.get('id')}/questions",
                  body={"question": "Tell us about a challenging project you worked on.", "type": "MULTI_LINE", "order": 1}))

call("Create Rubric - Database Fundamentals", "POST", f"/api/stages/{stage_id}/questions/{q1.get('id')}/rubrics",
     body={"name": "Database fundamentals", "description": "SQL vs NoSQL trade-offs", "maxScore": 5})
call("Create Rubric - Clarity", "POST", f"/api/stages/{stage_id}/questions/{q1.get('id')}/rubrics",
     body={"name": "Clarity", "maxScore": 3})
call("Create Rubric - Production Experience", "POST", f"/api/stages/{stage2.get('id')}/questions/{q3.get('id')}/rubrics",
     body={"name": "Production experience", "maxScore": 5})

# ------------------------------------------------------------- 08 job publish

job = data_of(call("Create Job Posting - Draft", "POST", "/api/job-postings",
                   body={"title": "Backend Developer", "description": "Runner job", "pipelineId": pipeline_id}))
job_id = job.get("id", "")
call("Publish Job", "POST", f"/api/job-postings/{job_id}/publish", expect=(200, 201, 400))
call("Publish Again - Expected 409", "POST", f"/api/job-postings/{job_id}/publish", expect=(400, 409))

# --------------------------------------------- 09/10 invite + interview runtime

inv = call("Invite Candidate", "POST", "/api/applications/invite",
           body={"firstName": "Ada", "lastName": "Lovelace", "email": f"ada-{RUN_TAG}@intervue.test", "jobPostingId": job_id})
inv_data = data_of(inv)
token = inv_data.get("inviteToken") or (inv_data.get("application") or {}).get("inviteToken", "")
application_id = require_id(inv_data.get("id") or (inv_data.get("application") or {}).get("id", ""), "applicationId")
print(f"     token={token[:18]}... applicationId={application_id}")

iv = data_of(call("Create Interview", "POST", "/api/interviews", body={"applicationId": application_id}))
interview_id = require_id(iv.get("id"), "interviewId")
print(f"     interviewId = {interview_id}")

call("Start Interview", "POST", f"/api/interviews/{interview_id}/start")

cur = data_of(call("Get Current Interview", "GET", f"/api/interviews/{interview_id}/current"))
stage_questions = (cur.get("stage") or {}).get("questions") or []
answers_submitted = 0
interview_completed = False
first_answer_id = None
for q in stage_questions:
    ans = data_of(call("Submit Answer", "POST", f"/api/interviews/{interview_id}/answers",
                       body={"questionId": q.get("id"),
                             "content": ("SQL databases are relational, provide ACID guarantees and fit structured data "
                                         "with complex joins, while NoSQL trades some guarantees for horizontal scale, "
                                         "flexible schemas and high write throughput.") if answers_submitted == 0 else
                                        ("I built a distributed order-processing backend on Node.js and PostgreSQL with "
                                         "idempotent workers over BullMQ, outbox-pattern events and p95 under 120ms at 2k rps.")}))
    answers_submitted += 1
    if ans.get("answer", {}).get("id") and first_answer_id is None:
        first_answer_id = ans["answer"]["id"]
    interview_completed = bool(ans.get("interviewCompleted"))
    if ans.get("nextQuestion"):
        nxt = data_of(call("Get Current Interview", "GET", f"/api/interviews/{interview_id}/current"))
    if interview_completed:
        break
first_answer_id = require_id(first_answer_id, "answerId")
first_question_id = require_id(stage_questions[0].get("id"), "questionVersionId")
print(f"     answers submitted: {answers_submitted}, interviewCompleted: {interview_completed}, firstAnswerId={first_answer_id}")

# ------------------------------------------ 16 internal capability surface

IH = {"Authorization": f"Internal {INTERNAL_SERVICE_SECRET}"}


def icall(name, method, path, body=None, expect=(200, 201)):
    return data_of(call(name, method, f"/api/internal{path}", body=body, headers=IH, expect=expect))


state = icall("Internal: Interview State", "GET", f"/interviews/{interview_id}/state")
print(f"     state: stage={state.get('stage', {}).get('name') if state.get('stage') else None}, progress={state.get('progress')}")

icall("Internal: Transcript", "GET", f"/interviews/{interview_id}/transcript")
# A Conversation row must exist before messages can be appended (same as
# collection folder 13: create conversation, then append messages).
call("Create Conversation", "POST", f"/api/interviews/{interview_id}/conversation")
icall("Internal: Append Message", "POST", f"/interviews/{interview_id}/messages",
      body={"role": "ASSISTANT", "content": "Thank you for your answers.", "metadata": {"source": "runner"}})

# Evaluation lifecycle — two-model pattern: one PENDING evaluation per model.
ev_a = icall("Internal: Create Evaluation (model A)", "POST", "/evaluations",
             body={"interviewSessionId": interview_id, "answerId": first_answer_id,
                   "model": "openai/gpt-4o-mini"})
eval_a_id = require_id(ev_a.get("id"), "evaluationIdA")
icall("Internal: Complete Evaluation (model A)", "PATCH", f"/evaluations/{eval_a_id}/complete",
      body={"score": 7, "reasoning": "solid fundamentals", "result": {"criteria": []}})
icall("Internal: Double Complete - Expected 400", "PATCH", f"/evaluations/{eval_a_id}/complete",
      body={"score": 1}, expect=(400,))

ev_b = icall("Internal: Create Evaluation (model B)", "POST", "/evaluations",
             body={"interviewSessionId": interview_id, "answerId": first_answer_id,
                   "model": "groq/llama-3.3-70b"})
eval_b_id = require_id(ev_b.get("id"), "evaluationIdB")
icall("Internal: Fail Evaluation (model B)", "PATCH", f"/evaluations/{eval_b_id}/fail",
      body={"error": "runner-simulated llm timeout", "result": {"attempt": 1}})

# Score upsert — idempotent: the second call must return the same Score row.
sc1 = icall("Internal: Upsert Score", "POST", "/scores",
            body={"applicationId": application_id, "questionVersionId": first_question_id,
                  "overallScore": 7, "maxScore": 8, "reasoning": "runner two-model aggregate",
                  "criteria": []})
sc2 = icall("Internal: Upsert Score Again (same row)", "POST", "/scores",
            body={"applicationId": application_id, "questionVersionId": first_question_id,
                  "overallScore": 7, "maxScore": 8})
if sc1.get("id") and sc2.get("id"):
    print(f"     upsert idempotent: {sc1['id'] == sc2['id']}")

summary = icall("Internal: Score Summary", "GET", f"/applications/{application_id}/score-summary")
print(f"     summary: total={summary.get('totalScore')}, max={summary.get('maxScore')}, pct={summary.get('percentage')}")

icall("Internal: Complete Interview (idempotent)", "POST", f"/interviews/{interview_id}/complete")

# NOTE: no decision is created for application A here on purpose — the
# permission-checked Action MCP layer (create_decision) owns that path, so the
# e2e suite can prove it derives an outcome from real scores. The raw internal
# endpoint is still smoke-tested, against application C below.

icall("Internal: Create Audit Event", "POST", "/audit-events",
      body={"organizationId": org_id, "actorType": "AI", "actorId": "collection-runner",
            "action": "RUNNER_SMOKE_TEST", "entityType": "Runner", "entityId": interview_id,
            "metadata": {"tag": RUN_TAG}})
audit = icall("Internal: List Audit", "GET", f"/audit/{org_id}")
print(f"     audit events: {len(audit) if isinstance(audit, list) else 'n/a'}")

# --------------------------------- second interview left IN_PROGRESS (MCP target)

inv2 = call("Invite Candidate B", "POST", "/api/applications/invite",
            body={"firstName": "Grace", "lastName": "Hopper",
                  "email": f"grace-{RUN_TAG}@intervue.test", "jobPostingId": job_id})
inv2_data = data_of(inv2)
application_id2 = require_id(
    inv2_data.get("id") or (inv2_data.get("application") or {}).get("id", ""),
    "applicationIdB")
iv2 = data_of(call("Create Interview B", "POST", "/api/interviews",
                   body={"applicationId": application_id2}))
interview_id2 = require_id(iv2.get("id"), "interviewIdB")
call("Start Interview B", "POST", f"/api/interviews/{interview_id2}/start")
print(f"     secondInterviewId = {interview_id2} (in-progress, 0 answers)")
token2 = inv2_data.get("inviteToken") or (inv2_data.get("application") or {}).get("inviteToken", "")
print(f"     secondInviteToken = {token2}")

# ------------------------- application C: unscored, used for the decision guard

inv3_data = data_of(call("Invite Candidate C", "POST", "/api/applications/invite",
                          body={"firstName": "Alan", "lastName": "Turing",
                                "email": f"alan-{RUN_TAG}@intervue.test", "jobPostingId": job_id}))
application_id3 = require_id(
    inv3_data.get("id") or (inv3_data.get("application") or {}).get("id", ""),
    "applicationIdC")
print(f"     applicationIdC = {application_id3} (no interview, no scores)")

icall("Internal: Create Decision", "POST", f"/applications/{application_id3}/decision",
      body={"outcome": "PASS", "totalScore": 7, "maxScore": 8,
            "reasoning": "runner decision", "requestedBy": "collection-runner"})
icall("Internal: Create Decision (duplicate must fail)", "POST",
      f"/applications/{application_id3}/decision",
      body={"outcome": "FAIL", "totalScore": 1, "maxScore": 8, "requestedBy": "collection-runner"},
      expect=(400,))

# ------------------ 22-24: human override + audit (master-note §44, §66 23-24)

# The override endpoint resolves the decision through the interview, so C needs
# an interview session of its own.
iv3 = data_of(call("Create Interview C", "POST", "/api/interviews",
                   body={"applicationId": application_id3}))
interview_id3 = require_id(iv3.get("id"), "interviewIdC")
print(f"     interviewIdC = {interview_id3} (hosts the override test)")

ovr = data_of(call("Override Decision (human)", "POST",
                   f"/api/interviews/{interview_id3}/decision/override",
                   body={"newOutcome": "FAIL",
                         "reason": "Strong production experience not captured by rubric."}))
print(f"     override: previousOutcome={ovr.get('override', {}).get('previousOutcome')} "
      f"newOutcome={ovr.get('override', {}).get('newOutcome')}")

audit_after = icall("Internal: List Audit (post-override)", "GET", f"/audit/{org_id}")
override_events = [e for e in (audit_after if isinstance(audit_after, list) else [])
                   if e.get("action") == "DECISION_OVERRIDDEN"]
if override_events:
    ev = override_events[0]
    print(f"     audit: actorType={ev.get('actorType')} actorId={str(ev.get('actorId'))[:12]}...")
else:
    print("     FAIL no DECISION_OVERRIDDEN audit event was recorded")

call("Override Decision (same outcome must fail)", "POST",
     f"/api/interviews/{interview_id3}/decision/override",
     body={"newOutcome": "FAIL", "reason": "again"}, expect=(400,))

anon = urllib.request.build_opener()
anon_req = urllib.request.Request(
    f"{BASE}/api/interviews/{interview_id3}/decision/override",
    data=json.dumps({"newOutcome": "PASS", "reason": "anonymous"}).encode(),
    method="POST",
    headers={"Content-Type": "application/json"},
)
try:
    with anon.open(anon_req, timeout=30) as resp:
        anon_status = resp.status
except urllib.error.HTTPError as e:
    anon_status = e.code
except Exception:
    anon_status = 0
anon_ok = anon_status in (401, 403)
print(f"{'PASS' if anon_ok else 'FAIL'} {anon_status} POST   Override Decision (anonymous must be denied)")
results.append(("Override Decision (anonymous must be denied)", "POST",
                "/decision/override", anon_status, anon_ok))

# --- negative: a DIFFERENT tenant must not be able to override org 1's decision.
# This is the check the permission guard + org scoping actually add: a signed-in
# user of another organization is a valid session, but not a valid actor here.
cross_jar = http.cookiejar.CookieJar()
cross_opener = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(cross_jar))
cross_email = f"outsider-{RUN_TAG}@intervue.test"

def cross_call(name, method, path, body=None, expect=(200, 201)):
    req = urllib.request.Request(
        f"{BASE}{path}",
        data=json.dumps(body).encode() if body is not None else None,
        method=method,
    )
    req.add_header("Content-Type", "application/json")
    if path.startswith("/api/auth"):
        req.add_header("Origin", "http://localhost:3001")
    try:
        with cross_opener.open(req, timeout=60) as resp:
            st, payload = resp.status, json.loads(resp.read().decode() or "{}")
    except urllib.error.HTTPError as e:
        st = e.code
        try:
            payload = json.loads(e.read().decode() or "{}")
        except Exception:
            payload = {}
    ok = st in expect
    print(f"{'PASS' if ok else 'FAIL'} {st} {method:6} {name}")
    results.append((name, method, path, st, ok))
    return payload

cross_call("Outsider sign up", "POST", "/api/auth/sign-up/email",
           body={"email": cross_email, "password": "OutsiderSecure!2026", "name": "Outsider"},
           expect=(200, 201))
cross_call("Outsider sign in", "POST", "/api/auth/sign-in/email",
           body={"email": cross_email, "password": "OutsiderSecure!2026"}, expect=(200,))
outsider_org = data_of(cross_call("Outsider creates own org", "POST",
                                  "/api/auth/organization/create",
                                  body={"name": "Outsider Org",
                                        "slug": f"outsider-org-{RUN_TAG}"}))
cross_call("Outsider activates own org", "POST", "/api/auth/organization/set-active",
           body={"organizationId": outsider_org.get("id")}, expect=(200, 201))

# The outsider knows interview_id3 but it belongs to org 1 -> must be 404.
cross_call("Outsider override is denied (cross-org)", "POST",
           f"/api/interviews/{interview_id3}/decision/override",
           body={"newOutcome": "PASS", "reason": "not my decision"}, expect=(404, 403))

# ------------------------------------------------------- voice (ai-service)
# The speech routes live on the ai-service. Interview B is IN_PROGRESS and
# token2 is its invite token, the credential these routes require.

AI_BASE = os.environ.get("INTERVUE_AI_URL", "http://localhost:3100").rstrip("/")


def wav_tone(ms=500, rate=16000):
    """A short 16-bit mono WAV: enough for the transcribe route to accept."""
    import math
    import struct
    n = rate * ms // 1000
    pcm = b"".join(struct.pack("<h", int(8000 * math.sin(2 * math.pi * 440 * i / rate))) for i in range(n))
    return (b"RIFF" + struct.pack("<I", 36 + len(pcm)) + b"WAVEfmt " +
            struct.pack("<IHHIIHH", 16, 1, 1, rate, rate * 2, 2, 16) + b"data" + struct.pack("<I", len(pcm)) + pcm)


def ai_call(name, path, body, content_type, token=None, expect=(200,)):
    req = urllib.request.Request(f"{AI_BASE}{path}", data=body, method="POST")
    req.add_header("Content-Type", content_type)
    if token is not None:
        req.add_header("X-Interview-Token", token)
    try:
        with urllib.request.urlopen(req, timeout=60) as resp:
            st, ctype, raw = resp.status, resp.headers.get("Content-Type", ""), resp.read()
    except urllib.error.HTTPError as e:
        st, ctype, raw = e.code, e.headers.get("Content-Type", ""), e.read()
    except Exception as e:  # noqa: BLE001 - the service may be down
        st, ctype, raw = 0, "", str(e).encode()
    ok = st in expect
    results.append((name, "POST", path, st, ok))
    print(f"{'PASS' if ok else 'FAIL'} {st} POST   {name}")
    return st, ctype, raw


def multipart(field, filename, data, mime):
    boundary = f"----intervue{RUN_TAG}"
    body = (f"--{boundary}\r\nContent-Disposition: form-data; name=\"{field}\"; filename=\"{filename}\"\r\n"
            f"Content-Type: {mime}\r\n\r\n").encode() + data + f"\r\n--{boundary}--\r\n".encode()
    return body, f"multipart/form-data; boundary={boundary}"


call("Voice consent (token route)", "POST", f"/api/interviews/access/{token2}/voice-consent", expect=(200, 201))

st, ctype, raw = ai_call("Speak a question (audio back)", f"/interviews/{interview_id2}/speak",
                         json.dumps({"text": "Tell me about a system you designed."}).encode(),
                         "application/json", token=token2)
if st == 200 and not ctype.startswith("audio/"):
    results[-1] = (results[-1][0], "POST", results[-1][2], st, False)
    print(f"     -> expected audio, got {ctype}")

wav_body, wav_type = multipart("audio", "answer.wav", wav_tone(), "audio/wav")
st, _, raw = ai_call("Transcribe a recording", f"/interviews/{interview_id2}/transcribe",
                     wav_body, wav_type, token=token2)
if st == 200:
    print(f"     transcript: {json.loads(raw).get('transcript', {}).get('text', '')[:60]}")
ai_call("Transcribe without a token is refused", f"/interviews/{interview_id2}/transcribe",
        wav_body, wav_type, token=None, expect=(401,))
txt_body, txt_type = multipart("audio", "notes.txt", b"not audio", "text/plain")
ai_call("Transcribe a non-audio file is refused", f"/interviews/{interview_id2}/transcribe",
        txt_body, txt_type, token=token2, expect=(415,))

# ------------------------------------------------------------------- report

passed = sum(1 for r in results if r[4])
failed = len(results) - passed
print("\n================ RUN REPORT ================")
print(f"total: {len(results)}  passed: {passed}  failed: {failed}")
for name, method, path, status, ok in results:
    if not ok:
        print(f"  FAIL {status} {method} {name}")
print("============================================")
