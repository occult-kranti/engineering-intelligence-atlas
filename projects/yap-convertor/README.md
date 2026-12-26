# Yap Convertor and Donna

Use Yap Convertor to turn a rough description into a clear intent, a plain
prompt, a technical prompt and five terms. Donna keeps the overall goal. The
[manager template](../../skills/yap-convertor/references/office-managers.json)
lists the five recipient IDs shared with the office interface.

| Recipient | ID | Contribution |
| --- | --- | --- |
| Donna | `Donna` | Coordinate the goal, people and dependencies |
| Yap Convertor | `om-yap` | Preserve the brief and translate the vocabulary |
| Design & Art | `om-art` | Specify visual direction, materials and asset checks |
| Code & UI/UX | `om-code` | Plan implementation and accessible interactions |
| Research & Evidence | `om-research` | Verify references and tool capabilities |
| Operations & QA | `om-ops` | Check acceptance criteria and report blockers |

## Two ways to run it

Open [Translator.html](Translator.html) in a browser. The dictionary and examples work without a key. For a local web origin, run `python3 -m http.server 8000 --bind 127.0.0.1` from this folder and open [Translator](http://127.0.0.1:8000/Translator.html). Voice input depends on browser speech support and microphone permission. The browser may send speech to its speech service.

For a private experiment, use **Settings** to select OpenAI, Claude or Grok, check the exact model, enter a key and apply it for the current tab. Direct browser API requests depend on provider access and browser policies. Keep `API_KEY` empty in shared files. `PROVIDER`, `MODEL`, `SYSTEM_PROMPT` and the vocabulary are editable near the top of the HTML. Use the [Daftar office](../daftar-office/README.md) connection vault for hosted model chat.

The public source uses example hosts. To enable a separate hosted translator, configure the exact matching HTTPS origins in this file, `web/yap.js` and `web/app.js` under the office project. The built-in version uses a same-origin session draft and requires no separate translator deployment. Review a draft before sending. If browser pop-up or login rules interrupt a cross-site handoff, copy the draft into the manager chat.

## Preview a handoff locally

From the repository root with Node 24, pipe a JSON draft to the offline utility.

```sh
node scripts/yap-convertor.mjs <<'JSON'
{"id":"om-yap","text":"50 different rickshaws on the same wet road at sunset. No plastic. Keep paint editable.","targetTool":"Blender","style":"Both","creativity":"Fill Blanks For Me"}
JSON
```

The utility preserves the draft, selects the requested manager and lists the
sections to request. It accepts up to 8,000 characters as in the handoff UI.
Keep private data out of saved command history. To avoid a shell history entry
for the draft, redirect standard input from a private JSON file instead.

The utility only prepares a review packet. The Translator app or an authorized
Donna model job produces the actual translation. A workspace hint cannot bind
the packet to a department. Native scope and permission checks still apply.

## Use the native workflow

The [Donna prompt](../../company/prompts/donna.md) handles brief conversion
directly. For a specialist, use the existing assignment controls to select
`skills/yap-convertor/SKILL.md` in the first two reviewed skill positions. Keep
other assignments and existing staff intact. The generated bundle includes the
verified body. The resource catalog reuses six existing public reference records.
Readiness of an installed office requires an actual sync and worker receipt.

## Verify changes

```sh
node --test scripts/yap-convertor.test.mjs
node scripts/resource-router.mjs --skill yap-convertor --limit 3
python3 scripts/sync-skills.py --check
```

After editing the source skill or its references, use
`python3 scripts/sync-skills.py --write` and review generated changes. Keep the
manager IDs synchronized with the office and Translator recipient menus.
