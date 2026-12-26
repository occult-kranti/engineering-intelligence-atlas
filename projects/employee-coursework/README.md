# Employees Zero to PhD

Daftar’s self-study catalog connects actual job definitions to exercises, reference materials and independent review. The first edition covers **297 learning pathways**. The name describes the range of questions, from a first exercise to a research proposal. It awards no degree and makes no judgment about an employee’s qualifications.

**[Open the 146-page handbook](Employees-Zero-to-PhD.pdf)** · [Read the backend plan](BACKEND.md) · [Inspect the catalog](catalog.json) · [Review the reference schema](proposal.sql)

For a quick start, download the PDF and choose a school on page 2, a worked lesson on page 105 or a role on page 130. The offline reader supports search by tool, book, discipline and assignment. Its saved lists use local browser storage. The export includes worked examples and source links.

## Learning map

```mermaid
flowchart TD
  A["Public role or skill"] --> B["Suggested pathway"]
  C["Tool or subject search"] --> B
  B --> D["Explain a principle"]
  D --> E["Make a small artifact"]
  E --> F{"Can a peer reproduce it?"}
  F -->|Revise| D
  F -->|Yes| G["Compare rival explanations"]
  G --> H["Defend a bounded claim"]
  H --> I{"What did the evidence support?"}
  I -->|Uncertain| E
  I -->|Supported| J["Document limits and next question"]
```

Each school contains three departments. Each department contains three groups and each group contains three pathways. A pathway includes three specific subtopics, foundational instruction, application, a research question, an example and a review criterion. The 891 subtopic entries include shared methods. The 24 studio lessons expand selected pathways with full worked reasoning, a lab, a common mistake and an oral defense.

| School | Pages | Suggested synthesis project |
| --- | --- | --- |
| Visual and fine arts | 6–14 | Document one street corner in drawing, print and photography. Explain what each medium leaves out. |
| Design and communication | 15–23 | Create an accessible event announcement in Canva and Figma and test it at three widths. |
| Spatial and interactive production | 24–32 | Model a modular exhibit in CAD, light it in Blender and compare two navigation layouts. |
| Mathematical sciences | 33–41 | Compare a numerical approximation to an exact answer. Find a regime where the approximation fails. |
| Physical sciences | 42–50 | Fit a damped motion model to public observations and analyze the residual pattern. |
| Earth, environment and engineering | 51–59 | Map a catchment and test whether changing spatial resolution changes the conclusion. |
| Computing and software | 60–68 | Trace a versioned work item from a mobile view to a service and rehearse a rollback. |
| Data and intelligent systems | 69–77 | Evaluate a searchable evidence index against a hand-reviewed set of questions. |
| Organizations and media | 78–86 | Produce a campaign plan, cost assumptions, publication workflow and correction policy. |
| Natural sciences and inquiry | 87–95 | Compare two public collections and distinguish duplicate records from genuine repeated observations. |
| Applied systems and stewardship | 96–104 | Design an approval process, a reliability budget and an appeal route for course recommendations. |

## A program for Donna’s five managers

These are suggested programs for a team to review. Selecting one leaves ownership and live assignments unchanged.

| Office manager | Primary → supporting → challenge | Handoff and test |
| --- | --- | --- |
| Yap Convertor | 90.3 Technical publishing → 69.3 Context management → 72.3 Claim verification | Hand off an intent statement and two prompts. Mark inferred defaults. An independent reader checks each constraint against the original brief. |
| Design and Art | 14.2 Design system components → 14.1 Responsive interface layout → 15.3 Visual accessibility | Supply component states and typography rules. Another designer must rebuild the long-label case without hand-adjusting instances. |
| Code and UI/UX | 14.3 Interactive prototyping → 15.1 Keyboard navigation → 61.2 Regression localization | Supply a narrow-screen reproduction, smallest change and proof that the original keyboard path still works. |
| Research and Evidence | 72.3 Claim verification → 89.3 Evidence synthesis → 70.2 Experiment design | Give the team a source table, an alternative explanation and a condition that would reverse the recommendation. |
| Operations and QA | 69.1 Task decomposition → 61.1 Branch integration → 63.3 Rollback planning | Separate dependencies from parallel work. Name the owner, independent reviewer, accepted revision and recovery step. |

### Worked cross-office brief

**Original request** — “Make the office handoff easier on my phone. Keep all the context, but stop repeating everything.”

**V1** — Show one current handoff with the decision, next owner and next action. Keep earlier revisions available on demand. Let the recipient review the offer before they accept it.

**V2** — Use a scoped task identity and explicit revision. Link approved background rather than copying notes. On a 320 px viewport, show the decision, current owner, proposed recipient and next action in reading order. Preserve keyboard focus when details close. Reject a stale acceptance, retain the original owner and offer to reload. Verify a repeated identical request returns one receipt. Use approved examples and exclude personal notes from the shared packet.

**Parallel work** — After the intake review, Design can test long text while Code checks revision handling and Research measures ambiguity. Operations integrates only the accepted versions. A reviewer tries a renamed office, two offers for the same task and a withdrawn note. The output is a review packet, with no automatic staff changes.

## From a first question to research

| Stage | Study activity | Evidence for moving on |
| --- | --- | --- |
| Orientation | Pick a job output and one constraint. Read a relevant course section and a chapter from the first book. | Define the problem without a tool name and identify prior knowledge gaps. |
| Guided work | Reproduce a lesson and change one input. | Explain the before and after result and name a likely error. |
| Independent work | Use the second reading to critique a design. Compare two methods under the same constraints. | A peer can reconstruct the work from instructions and versioned inputs. |
| Research proposal | Search for prior work, test originality with a domain specialist, choose a baseline and preregister an evaluation where appropriate. | A reviewer can state what result would weaken the claim. |
| Defense | Present counterexamples, limitations and evidence for alternative explanations. | Revise in response to critique. Keep an inspectable record of unresolved issues. |

This sequence is a study plan. A doctoral contribution needs sustained original research and qualified supervision. Study duration varies by field. A software tutorial alone establishes neither research competence nor professional authority.

## Sources and boundaries

The [public Daftar snapshot](https://github.com/occult-kranti/engineering-intelligence-atlas/tree/f1fff78411fce102adcf06bad1e6b65ef9b02ad2) supplies 109 job charters, 23 library roles, 22 skills, four templates, 13 office entries, 48 department entries, 89 employee definitions and five manager roles. Each of the 313 suggested routes includes its public source file and rationale. Repeated assignments, demo positions and templates do not represent a census of live staff.

The reading lists contain 198 book references. Sources were selected for topic fit, recognizable authorship, practical use and accessible primary documentation. Some reading material is commercial. Some links provide syllabi, a selected chapter or an archived lesson. Each group includes a GitHub repository and a guide. For printmaking and identity work, Inkscape is the vector editor and SVGO illustrates optimizing exported SVG. Tools and repositories need version, suitability and licensing checks before real use. The reading lists do not imply a cover-to-cover review of every edition or an installation of each package.

Method references include [QAA doctoral degree characteristics](https://www.qaa.ac.uk/the-quality-code/characteristics-statements/characteristics-statement-doctoral-degrees), [SFIA skills and responsibility](https://sfia-online.org/en/about-sfia/how-sfia-works) and [The Turing Way on reproducibility](https://book.the-turing-way.org/reproducible-research/reproducible-research/). These organizations have not accredited the material.

## Build, verify and maintain

Run these commands from this directory. Use Python 3.11 or newer and SQLite with JSON support. For the print build, install DejaVu Sans and Serif and set `DEJAVU_DIR` if the fonts are outside the default Linux directory.

```sh
python3 build.py --check
python3 -B test_schema.py -v
python3 -m pip install reportlab playwright
python3 build.py dist
python3 -m playwright install chromium
python3 -B test_browser.py --offline dist/Employees-Zero-to-PhD.html
python3 -m http.server 8000 --bind 127.0.0.1
```

Open [the local reader](http://127.0.0.1:8000/) or use the generated standalone HTML. Set `CHROMIUM` to select an existing executable. The tests exercise local data and a temporary browser profile. They make no employee assignments. The schema is a proposal outside the live migration directory.

Maintain `catalog.json` as the single editable source. Keep identifiers stable across renames. Shared references live once per group. Routes point to field IDs. A publication change should include the regenerated handbook, field and link checks, a reviewer and a clear revision note. The print layout checks this edition’s counts and page numbers explicitly. Revise those checks when changing the edition’s structure. Keep learner records, private artifacts and credentials out of Git.
