# UCP governor — activation kit

This kit adds a paste-ready conversation policy and a local Python handshake controller to the existing UCP Repeat Bridge packet format. It does not install an AI model or automatically wire the Android app to an AI provider. It includes an offline JSON-to-English reply translator, inline file delivery, and explicit saved-reply replay.

## Paste into an AI interface

Open AI_SYSTEM_GOVERNOR.txt and paste its entire contents into the interface's system-instructions field, if available. Otherwise paste it as an initial instruction: its authority will then be that of a user message and the platform may handle it differently.

The AI preset activates immediately when pasted as instructions. No HELLO is required for conversational activation. Its startup response is a result JSON envelope with status ready and the English message that AI is ready; it also states that app connection is unverified. Unrelated conversation retains normal behavior. Say "UCP off" to deactivate the conversation preset or "UCP on" to reactivate it.

## Reply translator: start here

Run `python reply_app.py` to open the offline desktop translator. It requires Python with Tkinter; no pip packages, AI service, API key or internet connection are needed for reply import and replay. Windows generally includes Tkinter with the official Python installer; Linux may need its separate Tk package.

1. Paste AI_SYSTEM_GOVERNOR.txt into this AI conversation only.
2. Enter the exact task and context/input version in the translator; click Copy AI task.
3. Paste that task frame into the AI. Copy its JSON reply into the translator, or import the reply JSON file.
4. Click Translate reply to read its message and structured data in English.
5. Explicitly save a successful completed reply. Deliver files separately when wanted.
6. Replay with the exact task and context. The app labels the saved result, makes zero model calls, and shows a comparison against the recorded supplied baseline if its counts exist.

Use Compare baseline to compare another reply for the same task/model using supplied counts. Different or unknown model IDs leave token savings unknown. The CLI supports `--baseline other-reply.json`.

The sample-reply.json is synthetic demonstration data, not measured AI usage. CLI example:

    python reply_app.py --home ./reply-data --input sample-reply.json --task "Sample report" --context "v1" --save --deliver
    python reply_app.py --home ./reply-data --task "Sample report" --context "v1" --replay

The sample baseline has 1000 input + 100 output tokens (800 cached input is already included in the 1000). Its saved replay uses zero model calls, so the hypothetical repeat comparison displays 1100 avoided tokens. This is a supplied-count demonstration; neither API usage nor energy is measured. Unknown usage stays unknown. Changed context does not replay the old result.

Replies use exactly protocol, type, request_id, status, message, data, assets, usage. A successful reply needs the task's UUID request_id. Noncompleted ready/error replies can use null. Assets contain name, media_type, encoding (utf-8 or base64), content and sha256. A real supplied hash is checked; null is accepted when the AI has no hashing tool. A local hash alone cannot verify an author's identity or establish an untampered external source. Files are not automatically executed or opened. Limits: 32 KiB/file, eight files, 48 KiB combined, 64 KiB JSON envelope. Larger assets need separate file transfer. Missing files/URLs are not fetched or fabricated.

The governor's session RESULT includes a nested reply envelope so the translator can retain its existing receipt mechanism. ACK validation covers the controller's original result, not external AI replies. The reply translator is import/export with explicit human actions, not automatic Claude synchronization, encryption, a model client or an autonomous action agent.

## App sessions and offline transport

Conversational activation does not connect an AI interface to the standalone app. A real app exchange still needs the controller's nonce negotiation and validated packets. For explicit immediate local-process activation, run:

    python governor.py --home ./my-data --dictionary dictionary.json --activate

The controller emits an active frame with its session nonce, then accepts JSON-lines frames using that nonce. This option is scoped to this process; it is not authentication or a cloud integration. Each conversation must have its own Governor instance. A structured deactivate frame clears transient session state and requires a new handshake. Durable request records remain.

For an air gap, transfer packet QR/images or removable files, then transfer a separate result/receipt back. The standalone receiver supports local packet validation and execution. This kit does not add automatic AI-interface synchronization or encrypted QR envelopes. A cloud AI conversation cannot itself be air-gapped. QR encoding and hashes do not hide commands; no routers participate in purely optical transfer. Encrypted network transport and end-to-end payload encryption serve different confidentiality boundaries. Do not advertise hidden-command QR transport until encryption and key management are implemented and verified.

Use thread-specific instructions, not account-wide custom instructions. The prompt asks for no global memory changes but cannot enforce a platform's memory settings. Hard output caps and actual usage reporting require a provider adapter; this kit has no provider API client.

## Working deterministic controller

Run the offline demo:

    python governor.py --home ./demo-data --demo

This imports the supplied dictionary, performs HELLO → READY → ACCEPT → ACTIVE, validates and executes a real exported app packet, emits RESULT, verifies ACK, and retries the same request without reexecuting it. No AI/model call or runtime network request is made.

Run the JSON-lines controller for integration:

    python governor.py --home ./my-data --dictionary dictionary.json

Keep that process open. Send one JSON object per line; it responds with one JSON object per line. Frames use ucp-governor/1. Actual app command packets remain ucp-repeat/1 and are nested inside existing execution requests.

- hello: protocol, type, optional client nonce. Otherwise controller generates a nonce.
- accept: protocol, type, nonce copied from READY.
- execute: protocol, type, nonce, request. request is the full app execution_request with request_id, packet, mode and confirmed.
- ack: protocol, type, nonce, request_id, result_digest copied from RESULT.
- cost: protocol, type, nonce, usage, rates.

Nonce negotiation is not sender authentication. This process communicates only over its local stdin/stdout; do not expose it as an unauthenticated network service. Use the original authenticated HTTPS receiver for LAN transport. An ACK confirms receipt, not correctness. A pending execution after a crash is not automatically repeated.

AI prompt commands produce a validated expanded prompt but do not invoke a model. To integrate with an AI API, your host must forward only that validated prompt as the authorized task, keep source text in a separate data boundary, configure the output cap, collect provider usage, and return the result. This adapter is provider-specific and is not implemented in this kit. Pasting the governor into a chat interface does not connect the Python process to that interface.

## Token accounting

Use provider-reported counts. Cached input is part of total input.

    uncached_input = input_tokens - cached_input_tokens
    cost = (uncached_input * input_rate
            + cached_input_tokens * cached_input_rate
            + billable_output_tokens * output_rate) / 1_000_000

Rates must be supplied as decimal strings per million tokens and use the same currency. Counts/rates absent → unknown, never a fabricated estimate. Billable output must follow the provider's definition; do not add reasoning tokens twice if already included. This does not estimate dollar savings against an unmeasured baseline.

Example only, not actual provider prices:

    usage = {"input_tokens":1000,"cached_input_tokens":800,"billable_output_tokens":100}
    rates = {"input_per_million":"2","cached_input_per_million":"0.5","output_per_million":"8","currency":"USD"}

Result: USD 0.0016 from supplied counts. Local actions and saved results bypass model invocation entirely. Shorter IDs can reduce repeated input only when the receiving host actually has the full matching dictionary; otherwise the definition must also travel.

## Google Play and offline verification

Store distribution does not itself establish offline behavior. The existing debug APK can be tested immediately on Android, or distributed through Play internal app sharing with an authorized uploader. Production release needs your upload-key signature, Console access and completed listing/declarations. No Play upload or store link has been created.

Install the APK, then enable airplane mode and disable Wi-Fi. Test teaching a phrase, generating a QR, scanning a saved image/live printed QR, running a local action and returning a saved result. All those local paths should work without network. Optional LAN receiver calls and external online AI services need connectivity. The Python offline workflow has automated coverage; the Android physical-device check remains necessary.

Official signing and internal sharing documentation:
https://support.google.com/googleplay/android-developer/answer/9842756
https://support.google.com/googleplay/android-developer/answer/9844679

## Tests

    python -m unittest discover -s . -p 'test_*.py' -v

Dependencies in requirements.txt are only needed if you additionally use QR encoding/decoding from the supplied core. The handshake, validation, local action execution and demo use the Python standard library.
