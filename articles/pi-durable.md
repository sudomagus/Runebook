Most agents live inside a process. Close the laptop, deploy a new version or run out of memory, and the agent is gone, with everything it was doing. [Pi Durable](https://github.com/earendil-works/pi/tree/main/packages/durable), an open-source TypeScript library by Earendil, turns that around: the agent is a file, and a process is only something that works on it for a while.

Once you see it that way, every brick has an obvious place. A Slack agent and a software factory turn out to be the same machine with different wiring, and this article builds both.

## The process comes and goes, the agent stays

Follow one request over two days. Ann asks a Slack agent to roll a service back, and the agent isn’t allowed to do that alone. Read from top to bottom: the left bar is the process, the right bar is the agent.

<figure class="rb-fig" aria-label="A timeline over two days. Three short processes come and go, with a night and a crash between them. The agent next to them is one unbroken bar from the question to the answer.">
<style>
.life { display: grid; grid-template-columns: 56px 56px minmax(0, 1fr); column-gap: var(--space-12); max-width: 520px; }
.head { padding-bottom: var(--space-8); color: var(--aui-muted); font-size: 12px; text-align: center; }
.proc { border-radius: var(--aui-radius); background: var(--aui-info-soft); border: 1px solid var(--aui-info); color: var(--aui-info); font-weight: 500; display: grid; place-items: center; }
.crash { border-bottom: 4px solid var(--aui-danger); border-bottom-left-radius: 0; border-bottom-right-radius: 0; }
.agent { grid-column: 2; grid-row: 2 / 8; border-radius: var(--aui-radius); background: var(--aui-success-soft); border: 1px solid var(--aui-success); color: var(--aui-success); font-weight: 500; display: grid; place-items: center; transform-origin: top; animation: grow 4.2s linear both; }
.agent span { writing-mode: vertical-rl; }
.say { grid-column: 3; padding: var(--space-12) 0; color: var(--aui-ink); animation: show 0.4s var(--aui-ease) both; }
.say b { display: block; color: var(--aui-muted); font-size: 12px; font-weight: 400; }
.night { padding-block: 32px; }
.pop { animation: show 0.4s var(--aui-ease) both; }
@keyframes grow { from { clip-path: inset(0 0 100% 0); } to { clip-path: inset(0); } }
@keyframes show { from { opacity: 0; } }
</style>
<div class="life">
<div class="head">Process</div><div class="head">Agent</div><div></div>
<div class="proc pop" style="grid-column: 1; grid-row: 2 / 4;">1</div>
<div class="proc crash pop" style="grid-column: 1; grid-row: 5 / 7; animation-delay: 2.1s;">2</div>
<div class="proc pop" style="grid-column: 1; grid-row: 7; animation-delay: 3.5s;">3</div>
<div class="agent"><span>one SQLite file</span></div>
<div class="say" style="grid-row: 2;"><b>Mon 16:40</b>Ann asks for a rollback.</div>
<div class="say" style="grid-row: 3; animation-delay: 0.7s;"><b>Mon 16:41</b>The agent posts a question with two buttons. It has nothing left to do, so the process may end.</div>
<div class="say night" style="grid-row: 4; animation-delay: 1.4s;"><b>Night</b>Nothing runs. The question waits in the file.</div>
<div class="say" style="grid-row: 5; animation-delay: 2.1s;"><b>Tue 09:05</b>Ann clicks Allow. A new process opens the file and the rollback runs.</div>
<div class="say" style="grid-row: 6; animation-delay: 2.8s;"><b>Tue 09:06</b>It crashes while the model writes its answer.</div>
<div class="say" style="grid-row: 7; animation-delay: 3.5s;"><b>Tue 09:07</b>A third process asks the model again. Ann gets her answer, and the rollback ran once.</div>
</div>
</figure>

The right bar never breaks. Three processes worked on one agent, and none of them knew about the others. Everything that matters was in storage: the messages, the step in progress, and the question still waiting for a click.

In code, that is one file to open and one call to continue:

```ts title="agent.ts" mark="3,8"
const storage = await openNodeSqliteStorage("./agent.sqlite");
const harness = await Harness.open(storage, { models, registry, env }, context);
harness.resume(); // finish whatever the last process left open

const chat = await harness.root(context, { agent: { model } });
await chat.submit(
  { type: "input", content: "Fix the flaky login test",
    requestId: "job-42" }, // sent twice, it still counts once
  context,
);
```

The **harness** is the open file plus the machinery that works on it. A **conversation** is one transcript inside it, and a harness can hold as many as you like. The `requestId` protects the way in: a client that isn’t sure its message arrived can send it again without asking twice.

## Every step is saved before the next one starts

Inside the harness, all work is cut into **tasks**. A model call is a task, each tool call is a task, and so is any step you add yourself. A task saves a checkpoint at the end of each phase, so a crash only costs the step it lands on. What happens to that step depends on what it was:

<figure class="rb-fig" aria-label="Five kinds of work meet the same crash. A finished step is read from the file, a model request is sent again, a tool marked safe runs again, any other tool does not run again, and a sleeping step stays asleep.">
<style>
.cut { display: grid; grid-template-columns: minmax(0, 1fr) 2px minmax(0, 1fr); row-gap: var(--space-8); max-width: 560px; }
.top { padding: 0 var(--space-12) var(--space-4); color: var(--aui-muted); font-size: 12px; }
.line { grid-column: 2; grid-row: 1 / 7; background: var(--aui-danger); transform-origin: top; animation: fall 0.5s 0.5s var(--aui-ease) both; }
@keyframes fall { from { transform: scaleY(0); } }
.was { grid-column: 1; padding: var(--space-8) var(--space-12); border: 1px solid var(--aui-border-strong); border-right: 0; border-radius: var(--aui-radius) 0 0 var(--aui-radius); color: var(--aui-ink); font-weight: 500; }
.done { margin-right: var(--space-24); border-right: 1px solid var(--aui-border-strong); border-radius: var(--aui-radius); }
.rest { border-style: dashed; }
.then { grid-column: 3; padding: var(--space-8) var(--space-12); border-radius: 0 var(--aui-radius) var(--aui-radius) 0; background: var(--aui-subtle); color: var(--aui-ink); animation: after 0.6s var(--aui-ease) both; }
.again { background: var(--aui-info-soft); }
.never { background: var(--aui-danger-soft); }
@keyframes after { from { opacity: 0; transform: translateX(-8px); } }
</style>
<div class="cut">
<div class="top" style="grid-column: 1; grid-row: 1;">When the process dies</div>
<div class="line"></div>
<div class="top" style="grid-column: 3; grid-row: 1;">What the next one does</div>
<div class="was done" style="grid-row: 2;">A finished step</div><div class="then" style="grid-row: 2; animation-delay: 1s;">Reads the result from the file</div>
<div class="was" style="grid-row: 3;">A model request</div><div class="then again" style="grid-row: 3; animation-delay: 1.2s;">Sends it again</div>
<div class="was" style="grid-row: 4;">A tool marked safe</div><div class="then again" style="grid-row: 4; animation-delay: 1.4s;">Runs it again</div>
<div class="was" style="grid-row: 5;">Any other tool</div><div class="then never" style="grid-row: 5; animation-delay: 1.6s;">Doesn’t run it. The model is told it was interrupted</div>
<div class="was rest" style="grid-row: 6;">A sleeping step</div><div class="then" style="grid-row: 6; animation-delay: 1.8s;">Lets it sleep</div>
</div>
</figure>

The third and fourth lines are the one decision you make for every tool. Reading a file twice is harmless, so mark that tool `replay: "safe"`. Sending an email twice isn’t, so leave the mark off, and the model decides what to do about the interruption.

One gap stays open in any system like this: a crash after the email left and before “sent” was saved. When that matters, save an idempotency key with `api.memo()` before the call and hand it to the other service, or look first whether the work is already done.

## Three things can wake an agent

An agent at rest is only data, so something has to come in from outside. There are three ways in, and when you design a system, this is the first thing to draw.

<figure class="rb-fig" aria-label="New work, an answer and a date each lead into one box, the storage, which holds conversations, tasks and your own state. Two ways lead out: a live view for screens, and a task that delivers to other services.">
<style>
.map { display: grid; grid-template-columns: repeat(6, minmax(0, 1fr)); column-gap: var(--space-8); max-width: 560px; text-align: center; }
.door { grid-column: span 2; padding: var(--space-12) var(--space-4); border: 1px solid var(--aui-border-strong); border-radius: var(--aui-radius); color: var(--aui-ink); animation: drop 0.5s var(--aui-ease) both; }
.door b, .out b { display: block; font-weight: 500; }
.door code, .out code { display: block; font-family: var(--font-mono); font-size: 11px; color: var(--aui-muted); }
.pipe { grid-column: span 2; justify-self: center; position: relative; width: 1px; height: 32px; background: var(--aui-ink); transform-origin: top; animation: pour 0.4s linear both; }
.pipe::after { content: ""; position: absolute; left: -3px; bottom: 0; width: 7px; height: 7px; border: solid var(--aui-ink); border-width: 0 1px 1px 0; transform: rotate(45deg); }
.wide { grid-column: span 3; }
.store { grid-column: 1 / -1; display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: var(--space-8); padding: var(--space-12); border: 1px solid var(--aui-success); border-radius: var(--aui-radius-lg); background: var(--aui-success-soft); }
.store p { grid-column: 1 / -1; margin: 0; color: var(--aui-success); font-weight: 500; }
.store span { padding: var(--space-8) var(--space-4); border-radius: var(--aui-radius); background: var(--aui-surface); color: var(--aui-ink); }
.out { grid-column: span 3; padding: var(--space-12) var(--space-4); border: 1px solid var(--aui-border-strong); border-radius: var(--aui-radius); color: var(--aui-ink); animation: drop 0.5s 1.6s var(--aui-ease) both; }
@keyframes drop { from { opacity: 0; transform: translateY(-8px); } }
@keyframes pour { from { transform: scaleY(0); } }
</style>
<div class="map">
<div class="door"><b>New work</b><code>submit()</code></div>
<div class="door" style="animation-delay: 0.2s;"><b>An answer</b><code>signal()</code></div>
<div class="door" style="animation-delay: 0.4s;"><b>A date</b><code>sleepUntil()</code></div>
<div class="pipe" style="animation-delay: 0.7s;"></div><div class="pipe" style="animation-delay: 0.7s;"></div><div class="pipe" style="animation-delay: 0.7s;"></div>
<div class="store"><p>Storage</p><span>Conversa&shy;tions</span><span>Tasks</span><span>Your own state</span></div>
<div class="pipe wide" style="animation-delay: 1.3s;"></div><div class="pipe wide" style="animation-delay: 1.3s;"></div>
<div class="out"><b>Any screen</b><code>watch()</code></div>
<div class="out"><b>Slack, GitHub, mail</b><code>a task</code></div>
</div>
</figure>

**New work** is a message for a conversation, or a task you create yourself when the steps are yours. **A date** is an alarm that a task sets for itself: a reminder, a retry, every morning at seven. **An answer** is the one people miss. A task goes to sleep on a named key, and whatever comes from outside, a click or a CI webhook, is delivered to that key with `harness.signal()`. If two people click, the first one counts and the second gets `duplicate`.

There are two ways out. A screen calls `watch()`: it gets the current state, then every change, so a second browser or a late visitor sees the same thing. Everything else, such as posting to Slack, is a task, because then a crash can’t lose the delivery.

Messages don’t wait politely until the agent is free. When one arrives in the middle of a run, you choose where it lands:

<figure class="rb-fig" aria-label="The same message arrives during a tool call in two lanes. As a steer it is placed right after the tool, before the next model call. As a follow-up it is placed after the answer and starts a new run.">
<style>
.lanes { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); gap: var(--space-4); max-width: 600px; font-size: 12px; text-align: center; }
.name { grid-column: 1 / -1; text-align: left; color: var(--aui-ink); font-size: 13px; }
.name b { font-weight: 500; }
.pin { grid-column: 2; color: var(--aui-warning); font-size: 11px; line-height: 14px; white-space: nowrap; justify-self: center; }
.step { padding: var(--space-8) 0; border-radius: var(--aui-radius-sm); background: var(--aui-subtle); color: var(--aui-ink); }
.end { background: var(--aui-success-soft); }
.msg { padding: var(--space-8) 0; border: 1px solid var(--aui-warning); border-radius: var(--aui-radius-sm); background: var(--aui-warning-soft); color: var(--aui-warning); font-weight: 500; }
.one { animation: hop-one 1.4s 0.6s var(--aui-ease) both; }
.two { animation: hop-two 1.4s 0.6s var(--aui-ease) both; }
.gap { grid-column: 1 / -1; height: var(--space-12); }
@keyframes hop-one { from { transform: translate(-100%, -130%); } 40% { transform: translate(-100%, -130%); } }
@keyframes hop-two { from { transform: translate(-320%, -130%); } 40% { transform: translate(-320%, -130%); } }
</style>
<div class="lanes">
<div class="name"><b>Steer</b>: joins the work in progress</div>
<div class="pin">sent here ↓</div>
<div class="step" style="grid-column: 1;">Model</div><div class="step">Tool</div><div class="msg one">Ann</div><div class="step">Model</div><div class="step end">Answer</div>
<div class="gap"></div>
<div class="name"><b>Follow-up</b>: waits, then starts a run of its own</div>
<div class="pin">sent here ↓</div>
<div class="step" style="grid-column: 1;">Model</div><div class="step">Tool</div><div class="step">Model</div><div class="step end">Answer</div><div class="msg two">Ann</div><div class="step">Model</div><div class="step end">Answer</div>
</div>
</figure>

“Use pnpm, not npm” is a steer, because it’s worthless after the answer. “Also update the changelog” is a follow-up. Follow-up is the default, and `whenBusy: "steer"` changes it per message.

## Tools are choices, hooks are rules

You give an agent its abilities with **extensions**: named bundles of tools, prompt sections, hooks and tasks. The difference between two of those matters most. A tool is something the model may use. A hook runs whether the model likes it or not, at a fixed place in the run:

<figure class="rb-fig" aria-label="A run from message to end. Before the loop, sections build the prompt. Inside the loop, the model is called and tools run, with beforeTool, afterTool and afterTools around the tools. After the loop, onYield decides if the answer stands, then afterRun delivers it.">
<style>
.rail { box-sizing: border-box; max-width: 576px; padding: 0 var(--space-8); }
.stop { padding: var(--space-8) var(--space-12); border: 1px solid var(--aui-border-strong); border-radius: var(--aui-radius); background: var(--aui-subtle); color: var(--aui-ink); font-weight: 500; }
.hook { display: grid; grid-template-columns: 104px minmax(0, 1fr); gap: var(--space-12); margin-left: var(--space-16); padding: var(--space-8) 0 var(--space-8) var(--space-16); border-left: 1px solid var(--aui-border-strong); color: var(--aui-ink); }
.hook code { font-family: var(--font-mono); font-size: 12px; color: var(--aui-info); }
.key { border-left: 3px solid var(--aui-info); padding-left: 14px; }
.loop { margin: 0 calc(var(--space-8) * -1); padding: var(--space-8); border: 1px dashed var(--aui-border-strong); border-radius: var(--aui-radius-lg); }
.loop > p { margin: 0 0 var(--space-8); color: var(--aui-muted); font-size: 12px; }
.seq > *, .loop > * { animation: step 0.4s var(--aui-ease) both; }
@keyframes step { from { opacity: 0; transform: translateY(-6px); } }
</style>
<div class="rail seq">
<div class="stop">A message is placed</div>
<div class="hook" style="animation-delay: 0.2s;"><code>sections</code><span>Build the prompt: role, house rules, current plan</span></div>
<div class="loop" style="animation-delay: 0.4s;">
<p>Repeats until the model asks for no more tools</p>
<div class="stop" style="animation-delay: 0.5s;">The model is called</div>
<div class="hook key" style="animation-delay: 0.8s;"><code>beforeTool</code><span>Ask a person, block the call, correct its arguments</span></div>
<div class="stop" style="animation-delay: 1.1s;">The tool runs</div>
<div class="hook" style="animation-delay: 1.4s;"><code>afterTool</code><span>Shorten the result, remove a secret from it</span></div>
<div class="hook" style="animation-delay: 1.6s;"><code>afterTools</code><span>Stop after this round</span></div>
</div>
<div class="hook key" style="animation-delay: 1.9s;"><code>onYield</code><span>Have the answer reviewed, and send the agent back if it isn’t good enough</span></div>
<div class="stop" style="animation-delay: 2.2s;">The answer stands</div>
<div class="hook key" style="animation-delay: 2.5s;"><code>afterRun</code><span>Run the tests, post the answer to Slack</span></div>
<div class="stop" style="animation-delay: 2.8s;">The run is over</div>
</div>
</figure>

The three with a thick line carry most systems: `beforeTool` is for permission, `onYield` for quality and `afterRun` for delivery. Look at where the last two sit. During `onYield`, whoever asked is still waiting, so they never receive an answer your reviewer refused. At `afterRun`, they already have it.

Hooks can also wait. `beforeTool` may return a sleep, and the other two may return tasks, so an approval can take a day without a process standing by. And extensions can be replaced while the agent runs: work in progress finishes with the old code, and the next step uses the new one.

## Stop follows the owner

Each conversation has its own model, tools, instructions and working folder. It can be new, or a **fork** that continues from any point of another one. So a subagent is nothing special: it’s a conversation that belongs to a tool call. Ownership is drawn here as boxes inside boxes, and it decides what the Stop button reaches.

<figure class="rb-fig" aria-label="Inside the main chat sits a run, which contains a subagent call, which contains the researcher's conversation, which contains a bash call. Pressing Stop ends them from the inside out. A background ticket beside the run keeps working.">
<style>
.nest { max-width: 520px; }
.box { padding: var(--space-8) var(--space-12) var(--space-12); border: 1px solid var(--aui-border-strong); border-radius: var(--aui-radius-lg); color: var(--aui-ink); }
.box .box { margin-top: var(--space-8); }
.row { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 0 var(--space-12); }
.row b { font-weight: 500; }
.row span { color: var(--aui-danger); font-size: 12px; }
.halt { border-color: var(--aui-danger); animation: halt 0.5s linear both; }
.halt > .row { animation-delay: inherit; }
.halt > .row span { animation: tell 0.3s linear both; animation-delay: inherit; }
.alive { border-color: var(--aui-success); background: var(--aui-success-soft); }
.alive .row span { color: var(--aui-success); }
@keyframes halt { from { border-color: var(--aui-border-strong); } }
@keyframes tell { from { opacity: 0; } }
</style>
<div class="nest box"><div class="row"><b>Main chat</b></div>
<div class="box halt" style="animation-delay: 3s;"><div class="row"><b>Run: answering Ann</b><span>stopped 4th</span></div>
<div class="box halt" style="animation-delay: 2.2s;"><div class="row"><b>Tool call: subagent</b><span>stopped 3rd</span></div>
<div class="box halt" style="animation-delay: 1.4s;"><div class="row"><b>Conversation: researcher</b><span>stopped 2nd</span></div>
<div class="box halt" style="animation-delay: 0.6s;"><div class="row"><b>Tool call: bash</b><span>stopped 1st</span></div></div>
</div></div></div>
<div class="box alive"><div class="row"><b>Background task: ticket 7</b><span>still working</span></div></div>
</div>
</figure>

Stop, which is `abort()` in code, works from the inside out, so each level can clean up before the one around it ends. `background: true` is the wall: work behind it outlives the run that started it. Put a quick search inside the run, and an hour of building behind the wall.

## The parts you can swap

The machine above stays the same wherever it runs. These are the sockets around it.

| Socket | What fits |
|---|---|
| Storage | SQLite, JSONL files, IndexedDB in a browser, a Cloudflare Durable Object, or your own database with the included test suite |
| Model | The providers of `pi-ai`, chosen per conversation |
| Where tools run | This machine, another one over SSH with `pi-env`, or a container you connect through `env` |
| Host | A server that stays up, or one that sleeps and is woken by an alarm you set from `onWake` |
| Many tools | `tool_search` loads tools when they’re needed, and **code mode** lets the model write one script that calls them, so only the script’s output fills the context |
| MCP servers | `pi-mcp` is a client, and you wrap its tools in an extension |

Long conversations need no brick of their own. Before the context is full, older messages are summarized, and the originals stay in storage.

## System 1: an agent in Slack

Now the wiring. A mention comes in as new work and a button as an answer. The reply goes out as a task. Each Slack thread gets its own conversation, so two threads never block each other.

```ts title="slack-in.ts" mark="12-13"
async function onMention(event) {
  const thread = `${event.channel}/${event.thread_ts ?? event.ts}`;
  // Finds this thread's conversation, or creates it. A few lines
  // with a document of your own: { thread → conversation id }.
  const chat = await conversationFor(thread);

  await chat.submit(
    {
      type: "input",
      content: `${event.user}: ${event.text}`,
      // Slack sends an event again when you answer late.
      requestId: event.event_id,
      whenBusy: "steer",
    },
    context,
  );
}

const onButton = ({ taskId, key }, allow) =>
  harness.signal(taskId, Approval, key, { allow }, context);
```

Slack wants a reply [within three seconds](https://docs.slack.dev/apis/events-api/) and otherwise sends the event again, up to three times. `submit()` returns as soon as the message is stored, so you can answer at once, and the `requestId` makes the repeats harmless.

The permission is a `beforeTool` hook. It runs again each time the call wakes, so it reads like a list of cases: answered, too late, or not asked yet.

```ts title="approvals.ts" mark="5,15"
beforeTool: async (call, api, ctx) => {
  if (call.name !== "rollback") return;

  const answer = await api.readSignal(Approval, "ok", ctx);
  if (answer?.kind === "value")
    return answer.value.allow ? undefined : { block: "A person said no" };
  if (answer) return { block: "Nobody answered within a day" };

  // The first deadline is kept, whatever wakes us later.
  const until = await api.memo("app.until", api.now() + DAY, ctx);
  if (!(await api.memo("app.asked", ctx))) {
    await slack.askApproval(call, { taskId: api.taskId, key: "ok" });
    await api.memo("app.asked", true, ctx);
  }
  return { sleep: { signals: [Approval.key("ok")], until } };
},
```

The button carries the task’s id and the key. That is the whole link between a click on Tuesday and a tool call from Monday. For the way out, an `afterRun` hook returns a small task that posts the answer in the thread.

## System 2: a software factory

A factory isn’t a smarter agent. It’s a task of your own that hires several agents and moves a ticket between them. The order of the steps is ordinary code, so no model can talk its way past the tests.

```ts title="factory.ts" mark="10,23"
const BuildTicket = defineTask({
  name: "factory.ticket",
  version: 1,
  initial: () => ({ phase: "hire" }),
  phases: {
    hire,   // one commit: planner, builder and reviewer, owned by this task
    plan,   // ask the planner, then sleep until a person says yes
    build: async (task, run, ctx) => {
      const { crew, round, order } = task.state.checkpoint;
      await ask(run, crew.builder, order, `build-${round}`, ctx);
      await run.commit(() => ({
        status: "running",
        checkpoint: { phase: "check", crew, round },
      }), ctx);
    },
    check: async (task, run, ctx) => {
      const { crew, round } = task.state.checkpoint;
      const tests = await runTests(task.input.id); // no model here
      if (!tests.ok && round === 3) return stop(run, "Still red", ctx);
      await run.commit(() => ({
        status: "running",
        checkpoint: tests.ok
          ? { phase: "review", crew, round }
          : { phase: "build", crew, round: round + 1, order: tests.output },
      }), ctx);
    },
    review, // OK: sleep until a person says ship. NO: build again
    ship,   // open the pull request
  },
  abort,
});
```

`ask()` submits to one of the agents and waits for its answer. Its request id is `build-1`, then `build-2`. After a crash the phase starts over, submits the same id, and finds the work already in progress instead of ordering it twice.

Here is a real run, with the library’s scripted test model in place of a paid one, and the process killed in the middle of a file write. This is the trace, with time going down:

<figure class="rb-fig" aria-label="Trace of a ticket through seven stations and four processes. Process 1 plans. A person approves. Process 2 starts to build and is killed. Process 3 finishes the build, the tests fail, it builds again, the tests pass and the review is fine. A person approves. Process 4 opens the pull request.">
<style>
.trace { display: grid; grid-template-columns: 44px repeat(7, minmax(0, 1fr)); grid-template-rows: 32px repeat(10, 32px); max-width: 560px; font-size: 12px; }
.col { text-align: center; color: var(--aui-ink); font-weight: 500; }
.lane { border-left: 1px solid var(--aui-border); justify-self: center; width: 1px; grid-row: 2 / 12; }
.p { grid-column: 1; margin: 2px var(--space-12) 2px 0; border: 1px solid var(--aui-info); border-radius: var(--aui-radius-sm); background: var(--aui-info-soft); color: var(--aui-info); font-weight: 500; display: grid; place-items: center; animation: begin 0.3s linear both; }
@keyframes begin { from { opacity: 0; } }
.kill { border-bottom: 4px solid var(--aui-danger); }
.run { grid-column: 2 / 9; grid-row: 2 / 12; display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); grid-template-rows: repeat(10, 32px); position: relative; animation: unroll 5s linear both; }
.run svg { position: absolute; inset: 0; width: 100%; height: 100%; }
.run polyline { fill: none; stroke: var(--aui-ink); stroke-width: 1.5; vector-effect: non-scaling-stroke; }
.dot { place-self: center; position: relative; width: 14px; height: 14px; border-radius: 50%; background: var(--aui-blue); }
.human { background: var(--aui-amber); }
.code { background: var(--aui-teal); border-radius: 2px; }
.bad { background: var(--aui-red); }
.dot span { position: absolute; left: 20px; top: -6px; white-space: nowrap; color: var(--aui-ink); font-size: 11px; line-height: 14px; }
.legend { display: flex; flex-wrap: wrap; gap: var(--space-4) var(--space-16); max-width: 560px; margin-top: var(--space-12); color: var(--aui-ink); font-size: 12px; }
.legend i { display: inline-block; width: 10px; height: 10px; margin-right: var(--space-6); border-radius: 50%; background: var(--aui-blue); }
.legend .h { background: var(--aui-amber); }
.legend .c { background: var(--aui-teal); border-radius: 2px; }
.legend .r { background: var(--aui-red); }
@keyframes unroll { from { clip-path: inset(0 0 100% 0); } to { clip-path: inset(0); } }
</style>
<div class="trace">
<div class="col" style="font-weight: 400; font-size: 11px; text-align: left;">Process</div><div class="col">Plan</div><div class="col">You</div><div class="col">Build</div><div class="col">Test</div><div class="col">Review</div><div class="col">You</div><div class="col">PR</div>
<div class="p" style="grid-row: 2;">1</div><div class="p kill" style="grid-row: 4; animation-delay: 1s;">2</div><div class="p" style="grid-row: 5 / 10; animation-delay: 1.5s;">3</div><div class="p" style="grid-row: 11; animation-delay: 4.5s;">4</div>
<div class="lane" style="grid-column: 2;"></div><div class="lane" style="grid-column: 3;"></div><div class="lane" style="grid-column: 4;"></div><div class="lane" style="grid-column: 5;"></div><div class="lane" style="grid-column: 6;"></div><div class="lane" style="grid-column: 7;"></div><div class="lane" style="grid-column: 8;"></div>
<div class="run">
<svg viewBox="0 0 7 10" preserveAspectRatio="none" aria-hidden="true"><polyline points="0.5,0.5 1.5,1.5 2.5,2.5 2.5,3.5 3.5,4.5 2.5,5.5 3.5,6.5 4.5,7.5 5.5,8.5 6.5,9.5"/></svg>
<div class="dot" style="grid-area: 1 / 1;"></div>
<div class="dot human" style="grid-area: 2 / 2;"><span>yes</span></div>
<div class="dot bad" style="grid-area: 3 / 3;"><span>killed</span></div>
<div class="dot" style="grid-area: 4 / 3;"></div>
<div class="dot code bad" style="grid-area: 5 / 4;"><span>fails</span></div>
<div class="dot" style="grid-area: 6 / 3;"></div>
<div class="dot code" style="grid-area: 7 / 4;"><span>passes</span></div>
<div class="dot" style="grid-area: 8 / 5;"><span>ok</span></div>
<div class="dot human" style="grid-area: 9 / 6;"><span>yes</span></div>
<div class="dot code" style="grid-area: 10 / 7;"></div>
</div>
</div>
<div class="legend"><span><i></i>A model works</span><span><i class="h"></i>A person decides</span><span><i class="c"></i>Plain code</span><span><i class="r"></i>Something went wrong</span></div>
</figure>

Process 3 never planned. It read the plan from the file and told the builder its write had been interrupted. The tests found the missing change and sent the ticket back once. In both rows where a person decides, the process column is empty: a ticket can wait a whole weekend for you without holding one.

Each role is a few lines of settings. Give the reviewer another model, only a read tool and the same folder. To run ten tickets at once, start ten of these tasks, each in its own git worktree.

## More systems, the same three questions

What wakes it, who does the work, where does the result go? Answer those and you have the design. The first four exist and their code is public. The last three are ideas.

| System | Wakes on | Inside | Result goes to |
|---|---|---|---|
| [PR reviewer](https://github.com/bubbleptr/dureview) | A comment on GitHub | One task: prepare, review, post | Inline comments and a check |
| [News agent](https://github.com/disler/pi-durable-news-agent) | A clock | A cheap judge, then research subagents | A page of ranked cards |
| [Telegram assistant](https://github.com/smixs/pi-durable-telegram) | Messages, reminders | One conversation per topic | The chat |
| [Shared web chat](https://github.com/earendil-works/pi-durable-cloudflare) | Any browser | One Durable Object per session | Every open browser |
| On-call helper | An alert | Reads freely, asks before a restart | The incident channel |
| Support desk | A new email | Writes a draft, `onYield` checks it | A person, to send |
| Large migration | A list of files | One child task per file | One pull request each |

The clock needs the least code. This task asks the same question every morning, forever:

```ts title="morning.ts" mark="3"
phases: {
  wait: (_task, run, ctx) =>
    run.sleepUntil(next7am(run.now()), { phase: "ask" }, ctx),
  ask: async (_task, run, ctx) => {
    const chat = (await run.conversation(run.conversationId, ctx))!;
    await run.commit(async (tx) => {
      await chat.admit(tx, { type: "input", content: "What matters today?" });
      return { status: "running", checkpoint: { phase: "wait" } };
    }, ctx);
  },
},
```

The question and the next checkpoint are saved together, so a crash can’t ask twice or skip a day. If the machine was off for five days, it asks once when it’s back, not five times.

## What it leaves to you

- **Stability:** the package is marked experimental and its API changes without notice. Pin the version. Everything here ran on 1.12.0.
- **Scale:** one process writes a storage at a time. Grow by giving each team or customer its own storage.
- **Identity:** nothing checks who sends a message or a signal. Verify Slack’s signature, and whether the person who clicked Allow may allow it.
- **Safety:** with `NodeExecutionEnv`, `bash` has the same rights as your server. Use a container or another machine for code you don’t trust.
- **Spending:** `maxTurns` limits one run. Loops you build yourself, like the three rounds above, need their own limit.
- **Alarms:** once you pass `onWake`, the harness sets no timers, and a forgotten alarm means a retry that never comes. On a normal server, leave it out.

## Which brick for which need

| You want | Use |
|---|---|
| To survive a restart | SQLite storage and `resume()` |
| The same message to count once | `requestId` |
| A person to approve something | `beforeTool` with a signal |
| To wait for CI or a slow job | A tool that returns a sleep |
| Something at a given time | `sleepUntil()` in a task |
| A second opinion on answers | `onYield` with a review task |
| Tests or delivery after the answer | `afterRun` with a task |
| A fixed order of steps | Your own task with phases |
| A subagent | A conversation owned by a tool call |
| To remember your own facts | `defineDoc()`, saved together with messages |
| A live screen for several people | `watch()` |
| To try another path | `fork()` |
| To know the cost | `harness.usage()` |

Start with the first line. Open a SQLite file, send a message, kill the process while the model answers, and start it again. Then add one tool and one `beforeTool` gate, and only after that a task of your own. The package has [49 small examples](https://github.com/earendil-works/pi/tree/main/packages/durable/test/examples), and numbers 12, 39, 44 and 32 follow that path.
